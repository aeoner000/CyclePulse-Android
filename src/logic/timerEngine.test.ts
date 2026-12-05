import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeCurrentPhase,
  confirmNextPhase,
  createInitialRuntimeState,
  formatDuration,
  isWithinTimeWindow,
  pauseTimer,
  resetTimer,
  startTimer,
  tickTimer,
  validatePreset,
} from './timerEngine';
import { TimerPreset } from '../types/timer';

function makePreset(overrides: Partial<TimerPreset> = {}): TimerPreset {
  return {
    id: 'test-preset',
    name: '測試預設集',
    description: '單元測試用',
    workDurationSec: 10,
    restDurationSec: 5,
    workTransitionMode: 'AUTO_NEXT',
    restTransitionMode: 'AUTO_NEXT',
    cycleLimitMode: 'FIXED_COUNT',
    maxCycles: 2,
    activeTimeWindow: { startTime: '09:00', endTime: '18:00' },
    resetBehavior: 'RESET_CURRENT_PHASE',
    workEndAlert: {
      soundEnabled: true,
      soundType: 'BELL',
      ringDurationSec: 3,
      vibrationEnabled: true,
      vibrationCount: 2,
      wakeScreenEnabled: true,
    },
    restEndAlert: {
      soundEnabled: true,
      soundType: 'CHIME',
      ringDurationSec: 2,
      vibrationEnabled: false,
      vibrationCount: 1,
      wakeScreenEnabled: true,
    },
    ...overrides,
  };
}

test('formatDuration renders MM:SS and HH:MM:SS correctly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(1500), '25:00');
  assert.equal(formatDuration(3661), '01:01:01');
});

test('auto transition advances from WORK to REST and completes after maxCycles', () => {
  const preset = makePreset({
    workDurationSec: 3,
    restDurationSec: 2,
    maxCycles: 2,
    workTransitionMode: 'AUTO_NEXT',
    restTransitionMode: 'AUTO_NEXT',
  });

  let state = createInitialRuntimeState(preset);
  state = startTimer(state, preset);
  assert.equal(state.status, 'RUNNING');
  assert.equal(state.phase, 'WORK');

  // Tick 3 seconds -> finishes WORK, auto-switches to REST
  state = tickTimer(state, preset, 1);
  state = tickTimer(state, preset, 1);
  state = tickTimer(state, preset, 1);
  assert.equal(state.phase, 'REST');
  assert.equal(state.remainingSec, 2);
  assert.equal(state.currentCycle, 1);
  assert.equal(state.status, 'RUNNING');
  assert.equal(state.activeAlert?.finishedPhase, 'WORK');
  assert.equal(state.activeAlert?.requiresConfirmation, false);

  // Tick 2 seconds -> finishes REST cycle 1, auto-switches to WORK cycle 2
  state = tickTimer(state, preset, 2);
  assert.equal(state.phase, 'WORK');
  assert.equal(state.currentCycle, 2);
  assert.equal(state.completedCycles, 1);
  assert.equal(state.status, 'RUNNING');

  // Cycle 2 WORK -> REST
  state = tickTimer(state, preset, 3);
  assert.equal(state.phase, 'REST');
  assert.equal(state.currentCycle, 2);

  // Cycle 2 REST finishes -> COMPLETED
  state = tickTimer(state, preset, 2);
  assert.equal(state.status, 'COMPLETED');
  assert.equal(state.completedCycles, 2);
});

test('WAIT_CONFIRM mode pauses at alert overlay until user confirms next phase', () => {
  const preset = makePreset({
    workDurationSec: 5,
    restDurationSec: 4,
    workTransitionMode: 'WAIT_CONFIRM',
    restTransitionMode: 'AUTO_NEXT',
  });

  let state = startTimer(createInitialRuntimeState(preset), preset);
  state = completeCurrentPhase(state, preset, { isScreenLocked: true, alertSequenceId: 42 });

  assert.equal(state.status, 'WAITING_CONFIRM');
  assert.equal(state.pendingNextPhase, 'REST');
  assert.equal(state.activeAlert?.requiresConfirmation, true);
  assert.equal(state.activeAlert?.wokeFromLockScreen, true);

  // Ticking while WAITING_CONFIRM does nothing
  const unchanged = tickTimer(state, preset, 1);
  assert.equal(unchanged.status, 'WAITING_CONFIRM');

  // Confirming starts REST phase
  state = confirmNextPhase(state, preset);
  assert.equal(state.status, 'RUNNING');
  assert.equal(state.phase, 'REST');
  assert.equal(state.remainingSec, 4);
  assert.equal(state.activeAlert, null);
});

test('resetTimer respects RESET_CURRENT_PHASE vs RESET_ENTIRE_CYCLE', () => {
  const preset = makePreset({
    workDurationSec: 10,
    restDurationSec: 5,
    resetBehavior: 'RESET_CURRENT_PHASE',
  });

  let state = startTimer(createInitialRuntimeState(preset), preset);
  // Move into cycle 1 REST and tick down 2 seconds
  state = completeCurrentPhase(state, preset);
  state = tickTimer(state, preset, 2);
  assert.equal(state.phase, 'REST');
  assert.equal(state.remainingSec, 3);

  // Reset current phase keeps REST and restores 5s
  const resetPhase = resetTimer(state, preset);
  assert.equal(resetPhase.phase, 'REST');
  assert.equal(resetPhase.remainingSec, 5);
  assert.equal(resetPhase.status, 'PAUSED');

  // Reset entire cycle goes back to WORK cycle 1 IDLE
  const resetAll = resetTimer(state, preset, 'RESET_ENTIRE_CYCLE');
  assert.equal(resetAll.phase, 'WORK');
  assert.equal(resetAll.currentCycle, 1);
  assert.equal(resetAll.remainingSec, 10);
  assert.equal(resetAll.status, 'IDLE');
});

test('active time window enforces both daytime and overnight ranges', () => {
  const dayWindow = { startTime: '09:00', endTime: '18:00' };
  assert.equal(isWithinTimeWindow(dayWindow, new Date('2026-06-01T10:30:00')), true);
  assert.equal(isWithinTimeWindow(dayWindow, new Date('2026-06-01T19:00:00')), false);

  const overnightWindow = { startTime: '22:00', endTime: '06:00' };
  assert.equal(isWithinTimeWindow(overnightWindow, new Date('2026-06-01T23:15:00')), true);
  assert.equal(isWithinTimeWindow(overnightWindow, new Date('2026-06-01T02:00:00')), true);
  assert.equal(isWithinTimeWindow(overnightWindow, new Date('2026-06-01T12:00:00')), false);

  const preset = makePreset({
    cycleLimitMode: 'TIME_WINDOW',
    activeTimeWindow: dayWindow,
  });
  const blocked = startTimer(
    createInitialRuntimeState(preset),
    preset,
    new Date('2026-06-01T20:00:00')
  );
  assert.equal(blocked.status, 'OUTSIDE_WINDOW');
});

test('pauseTimer pauses only when running', () => {
  const preset = makePreset();
  const idle = createInitialRuntimeState(preset);
  assert.equal(pauseTimer(idle).status, 'IDLE');

  const running = startTimer(idle, preset);
  assert.equal(pauseTimer(running).status, 'PAUSED');
});

test('validatePreset rejects empty names and invalid durations', () => {
  const invalid = makePreset({
    name: '   ',
    workDurationSec: 1,
    maxCycles: 0,
  });
  const result = validatePreset(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.workDurationSec);
  assert.ok(result.errors.maxCycles);

  const valid = validatePreset(makePreset());
  assert.equal(valid.valid, true);
});
