export type TimerPhase = 'WORK' | 'REST';

export type TimerStatus =
  | 'IDLE'
  | 'RUNNING'
  | 'PAUSED'
  | 'WAITING_CONFIRM'
  | 'COMPLETED'
  | 'OUTSIDE_WINDOW';

export type TransitionMode = 'AUTO_NEXT' | 'WAIT_CONFIRM';

export type CycleLimitMode = 'FIXED_COUNT' | 'INFINITE' | 'TIME_WINDOW';

export type ResetBehavior = 'RESET_CURRENT_PHASE' | 'RESET_ENTIRE_CYCLE';

export type AlertSoundType = 'BELL' | 'PULSE' | 'CHIME' | 'BEEP';

export interface PhaseAlertConfig {
  soundEnabled: boolean;
  soundType: AlertSoundType;
  ringDurationSec: number; // 1 to 30 seconds
  vibrationEnabled: boolean;
  vibrationCount: number; // 1 to 10 pulses
  wakeScreenEnabled: boolean;
}

export interface ActiveTimeWindow {
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
}

export interface TimerPreset {
  id: string;
  name: string;
  description: string;
  workDurationSec: number;
  restDurationSec: number;
  workTransitionMode: TransitionMode;
  restTransitionMode: TransitionMode;
  cycleLimitMode: CycleLimitMode;
  maxCycles: number; // Used when cycleLimitMode === 'FIXED_COUNT'
  activeTimeWindow: ActiveTimeWindow; // Used when cycleLimitMode === 'TIME_WINDOW'
  resetBehavior: ResetBehavior;
  showOngoingNotification?: boolean;
  workEndAlert: PhaseAlertConfig;
  restEndAlert: PhaseAlertConfig;
}

export interface ActiveAlertEvent {
  id: number;
  finishedPhase: TimerPhase;
  nextPhase: TimerPhase;
  nextCycle: number;
  alertConfig: PhaseAlertConfig;
  requiresConfirmation: boolean;
  wokeFromLockScreen: boolean;
  triggeredAtMs: number;
}

export interface TimerRuntimeState {
  presetId: string;
  phase: TimerPhase;
  status: TimerStatus;
  currentCycle: number;
  completedCycles: number;
  remainingSec: number;
  totalPhaseSec: number;
  pendingNextPhase: TimerPhase | null;
  pendingNextCycle: number | null;
  activeAlert: ActiveAlertEvent | null;
}

export interface AndroidPermissionItem {
  id: 'POST_NOTIFICATIONS' | 'SCHEDULE_EXACT_ALARM' | 'FULL_SCREEN_AND_OVERLAY' | 'BATTERY_OPTIMIZATION';
  title: string;
  androidPermission: string;
  apiLevel: string;
  requiredFor: string;
  settingsIntent: string;
  granted: boolean;
  critical: boolean;
}

export interface PresetValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}
