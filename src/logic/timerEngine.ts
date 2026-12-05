import {
  ActiveTimeWindow,
  PresetValidationResult,
  ResetBehavior,
  TimerPhase,
  TimerPreset,
  TimerRuntimeState,
} from '../types/timer';

/**
 * Formats seconds into MM:SS or HH:MM:SS cleanly with zero padding.
 */
export function formatDuration(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const seconds = safeSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Parses an "HH:mm" string into minutes since midnight (0..1439).
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Checks whether a given Date falls inside the preset's configured time window.
 * Supports overnight ranges (e.g. 22:00 - 06:00).
 */
export function isWithinTimeWindow(window: ActiveTimeWindow, now: Date): boolean {
  const startMin = parseTimeToMinutes(window.startTime);
  const endMin = parseTimeToMinutes(window.endTime);
  if (startMin === null || endMin === null) return true;
  if (startMin === endMin) return true;

  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g. 22:00 to 06:00)
  return currentMin >= startMin || currentMin < endMin;
}

export function createInitialRuntimeState(preset: TimerPreset): TimerRuntimeState {
  return {
    presetId: preset.id,
    phase: 'WORK',
    status: 'IDLE',
    currentCycle: 1,
    completedCycles: 0,
    remainingSec: preset.workDurationSec,
    totalPhaseSec: preset.workDurationSec,
    pendingNextPhase: null,
    pendingNextCycle: null,
    activeAlert: null,
  };
}

export function startTimer(
  state: TimerRuntimeState,
  preset: TimerPreset,
  now: Date = new Date()
): TimerRuntimeState {
  if (
    preset.cycleLimitMode === 'TIME_WINDOW' &&
    !isWithinTimeWindow(preset.activeTimeWindow, now)
  ) {
    return {
      ...state,
      status: 'OUTSIDE_WINDOW',
      activeAlert: null,
    };
  }

  if (state.status === 'COMPLETED' || state.status === 'OUTSIDE_WINDOW') {
    return {
      ...createInitialRuntimeState(preset),
      status: 'RUNNING',
    };
  }

  if (state.status === 'WAITING_CONFIRM') {
    return confirmNextPhase(state, preset, now);
  }

  return {
    ...state,
    status: 'RUNNING',
    activeAlert: null,
  };
}

export function pauseTimer(state: TimerRuntimeState): TimerRuntimeState {
  if (state.status !== 'RUNNING') return state;
  return {
    ...state,
    status: 'PAUSED',
  };
}

export function resetTimer(
  state: TimerRuntimeState,
  preset: TimerPreset,
  overrideBehavior?: ResetBehavior
): TimerRuntimeState {
  const behavior = overrideBehavior ?? preset.resetBehavior;

  if (behavior === 'RESET_ENTIRE_CYCLE') {
    return createInitialRuntimeState(preset);
  }

  // RESET_CURRENT_PHASE: keeps cycle number and current phase, restores full duration and pauses/idles
  const phaseDuration =
    state.phase === 'WORK' ? preset.workDurationSec : preset.restDurationSec;

  return {
    ...state,
    status: 'PAUSED',
    remainingSec: phaseDuration,
    totalPhaseSec: phaseDuration,
    pendingNextPhase: null,
    pendingNextCycle: null,
    activeAlert: null,
  };
}

/**
 * Transitions the state when the current phase finishes (remainingSec reaches 0).
 */
export function completeCurrentPhase(
  state: TimerRuntimeState,
  preset: TimerPreset,
  options: {
    now?: Date;
    isScreenLocked?: boolean;
    alertSequenceId?: number;
  } = {}
): TimerRuntimeState {
  const now = options.now ?? new Date();
  const isScreenLocked = options.isScreenLocked ?? false;
  const alertId = options.alertSequenceId ?? Date.now();

  const finishedPhase: TimerPhase = state.phase;
  const alertConfig =
    finishedPhase === 'WORK' ? preset.workEndAlert : preset.restEndAlert;
  const transitionMode =
    finishedPhase === 'WORK'
      ? preset.workTransitionMode
      : preset.restTransitionMode;

  let nextPhase: TimerPhase;
  let nextCycle = state.currentCycle;
  let completedCycles = state.completedCycles;

  if (finishedPhase === 'WORK') {
    nextPhase = 'REST';
  } else {
    completedCycles = state.completedCycles + 1;
    nextPhase = 'WORK';
    nextCycle = state.currentCycle + 1;
  }

  // Check if fixed cycle limit has been reached after finishing REST
  if (
    finishedPhase === 'REST' &&
    preset.cycleLimitMode === 'FIXED_COUNT' &&
    completedCycles >= preset.maxCycles
  ) {
    return {
      ...state,
      status: 'COMPLETED',
      completedCycles,
      remainingSec: 0,
      pendingNextPhase: null,
      pendingNextCycle: null,
      activeAlert: {
        id: alertId,
        finishedPhase,
        nextPhase: 'WORK',
        nextCycle: state.currentCycle,
        alertConfig,
        requiresConfirmation: false,
        wokeFromLockScreen: isScreenLocked && alertConfig.wakeScreenEnabled,
        triggeredAtMs: now.getTime(),
      },
    };
  }

  // Check if time window expired before starting next phase
  if (
    preset.cycleLimitMode === 'TIME_WINDOW' &&
    !isWithinTimeWindow(preset.activeTimeWindow, now)
  ) {
    return {
      ...state,
      status: 'OUTSIDE_WINDOW',
      completedCycles,
      remainingSec: 0,
      pendingNextPhase: null,
      pendingNextCycle: null,
      activeAlert: {
        id: alertId,
        finishedPhase,
        nextPhase,
        nextCycle,
        alertConfig,
        requiresConfirmation: false,
        wokeFromLockScreen: isScreenLocked && alertConfig.wakeScreenEnabled,
        triggeredAtMs: now.getTime(),
      },
    };
  }

  const nextDuration =
    nextPhase === 'WORK' ? preset.workDurationSec : preset.restDurationSec;

  if (transitionMode === 'WAIT_CONFIRM') {
    return {
      ...state,
      status: 'WAITING_CONFIRM',
      completedCycles,
      remainingSec: 0,
      pendingNextPhase: nextPhase,
      pendingNextCycle: nextCycle,
      activeAlert: {
        id: alertId,
        finishedPhase,
        nextPhase,
        nextCycle,
        alertConfig,
        requiresConfirmation: true,
        wokeFromLockScreen: isScreenLocked && alertConfig.wakeScreenEnabled,
        triggeredAtMs: now.getTime(),
      },
    };
  }

  // AUTO_NEXT: advance immediately and keep running, while still surfacing the alert banner/overlay
  return {
    ...state,
    phase: nextPhase,
    status: 'RUNNING',
    currentCycle: nextCycle,
    completedCycles,
    remainingSec: nextDuration,
    totalPhaseSec: nextDuration,
    pendingNextPhase: null,
    pendingNextCycle: null,
    activeAlert: {
      id: alertId,
      finishedPhase,
      nextPhase,
      nextCycle,
      alertConfig,
      requiresConfirmation: false,
      wokeFromLockScreen: isScreenLocked && alertConfig.wakeScreenEnabled,
      triggeredAtMs: now.getTime(),
    },
  };
}

/**
 * Advances timer by elapsedSeconds (typically 1s tick).
 */
export function tickTimer(
  state: TimerRuntimeState,
  preset: TimerPreset,
  elapsedSeconds = 1,
  options: {
    now?: Date;
    isScreenLocked?: boolean;
    alertSequenceId?: number;
  } = {}
): TimerRuntimeState {
  if (state.status !== 'RUNNING') return state;

  const now = options.now ?? new Date();
  if (
    preset.cycleLimitMode === 'TIME_WINDOW' &&
    !isWithinTimeWindow(preset.activeTimeWindow, now)
  ) {
    return {
      ...state,
      status: 'OUTSIDE_WINDOW',
    };
  }

  const nextRemaining = state.remainingSec - elapsedSeconds;
  if (nextRemaining > 0) {
    return {
      ...state,
      remainingSec: nextRemaining,
    };
  }

  return completeCurrentPhase(state, preset, options);
}

/**
 * Confirms transition when timer is waiting in WAITING_CONFIRM state.
 */
export function confirmNextPhase(
  state: TimerRuntimeState,
  preset: TimerPreset,
  now: Date = new Date()
): TimerRuntimeState {
  if (state.status !== 'WAITING_CONFIRM' || !state.pendingNextPhase) {
    return { ...state, activeAlert: null };
  }

  if (
    preset.cycleLimitMode === 'TIME_WINDOW' &&
    !isWithinTimeWindow(preset.activeTimeWindow, now)
  ) {
    return {
      ...state,
      status: 'OUTSIDE_WINDOW',
      pendingNextPhase: null,
      pendingNextCycle: null,
      activeAlert: null,
    };
  }

  const nextPhase = state.pendingNextPhase;
  const nextCycle = state.pendingNextCycle ?? state.currentCycle;
  const nextDuration =
    nextPhase === 'WORK' ? preset.workDurationSec : preset.restDurationSec;

  return {
    ...state,
    phase: nextPhase,
    status: 'RUNNING',
    currentCycle: nextCycle,
    remainingSec: nextDuration,
    totalPhaseSec: nextDuration,
    pendingNextPhase: null,
    pendingNextCycle: null,
    activeAlert: null,
  };
}

export function dismissAlertOverlay(state: TimerRuntimeState): TimerRuntimeState {
  return {
    ...state,
    activeAlert: null,
  };
}

/**
 * Validates preset fields before creating or updating a preset.
 */
export function validatePreset(preset: TimerPreset): PresetValidationResult {
  const errors: Record<string, string> = {};

  if (!preset.name.trim()) {
    errors.name = '請輸入預設集名稱';
  } else if (preset.name.trim().length > 28) {
    errors.name = '名稱長度請勿超過 28 個字元';
  }

  if (!Number.isFinite(preset.workDurationSec) || preset.workDurationSec < 3) {
    errors.workDurationSec = '工作時長最少須為 3 秒';
  }

  if (!Number.isFinite(preset.restDurationSec) || preset.restDurationSec < 3) {
    errors.restDurationSec = '休息時長最少須為 3 秒';
  }

  if (
    preset.cycleLimitMode === 'FIXED_COUNT' &&
    (!Number.isInteger(preset.maxCycles) || preset.maxCycles < 1 || preset.maxCycles > 99)
  ) {
    errors.maxCycles = '循環次數須介於 1 到 99 次之間';
  }

  if (preset.cycleLimitMode === 'TIME_WINDOW') {
    const s = parseTimeToMinutes(preset.activeTimeWindow.startTime);
    const e = parseTimeToMinutes(preset.activeTimeWindow.endTime);
    if (s === null || e === null) {
      errors.activeTimeWindow = '請輸入有效的生效時段 (HH:mm)';
    } else if (s === e) {
      errors.activeTimeWindow = '開始與結束時間不可相同';
    }
  }

  if (
    preset.workEndAlert.ringDurationSec < 1 ||
    preset.workEndAlert.ringDurationSec > 30
  ) {
    errors.workRingDuration = '響鈴時長須介於 1 至 30 秒';
  }

  if (
    preset.restEndAlert.ringDurationSec < 1 ||
    preset.restEndAlert.ringDurationSec > 30
  ) {
    errors.restRingDuration = '響鈴時長須介於 1 至 30 秒';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
