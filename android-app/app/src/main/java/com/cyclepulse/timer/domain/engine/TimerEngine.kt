package com.cyclepulse.timer.domain.engine

import com.cyclepulse.timer.domain.model.*
import java.time.LocalTime

sealed interface TimerEffect {
    data class ScheduleExactAlarm(val triggerAtElapsedMs: Long, val phase: TimerPhase) : TimerEffect
    data object CancelExactAlarm : TimerEffect
    data class TriggerPhaseEndAlert(
        val finishedPhase: TimerPhase,
        val nextPhase: TimerPhase?,
        val nextCycle: Int,
        val alertConfig: PhaseAlertConfig,
        val requiresConfirmation: Boolean,
        val isAllCompleted: Boolean
    ) : TimerEffect
    data object StopAlertPlayback : TimerEffect
}

data class EngineStepResult(
    val state: TimerRuntimeState,
    val effects: List<TimerEffect> = emptyList()
)

class TimerEngine {

    fun start(
        state: TimerRuntimeState,
        nowElapsedMs: Long,
        localTime: LocalTime = LocalTime.now()
    ): EngineStepResult {
        val preset = state.preset
        if (preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW &&
            !preset.activeTimeWindow.containsMinutesOfDay(localTime.hour * 60 + localTime.minute)
        ) {
            return EngineStepResult(
                state = state.copy(status = TimerStatus.OUTSIDE_WINDOW, targetElapsedRealtimeMs = null),
                effects = listOf(TimerEffect.CancelExactAlarm)
            )
        }

        if (state.status == TimerStatus.WAITING_CONFIRM) {
            return confirmNextPhase(state, nowElapsedMs, localTime)
        }

        val baseState = if (state.status == TimerStatus.COMPLETED || state.status == TimerStatus.OUTSIDE_WINDOW) {
            TimerRuntimeState(preset = preset)
        } else {
            state
        }

        val targetMs = nowElapsedMs + baseState.remainingMs.coerceAtLeast(1000L)
        return EngineStepResult(
            state = baseState.copy(
                status = TimerStatus.RUNNING,
                targetElapsedRealtimeMs = targetMs
            ),
            effects = listOf(
                TimerEffect.StopAlertPlayback,
                TimerEffect.ScheduleExactAlarm(targetMs, baseState.phase)
            )
        )
    }

    fun pause(state: TimerRuntimeState, nowElapsedMs: Long): EngineStepResult {
        if (state.status != TimerStatus.RUNNING) return EngineStepResult(state)
        val remaining = ((state.targetElapsedRealtimeMs ?: nowElapsedMs) - nowElapsedMs).coerceAtLeast(0L)
        return EngineStepResult(
            state = state.copy(
                status = TimerStatus.PAUSED,
                remainingMs = remaining,
                targetElapsedRealtimeMs = null
            ),
            effects = listOf(TimerEffect.CancelExactAlarm)
        )
    }

    fun reset(
        state: TimerRuntimeState,
        overrideBehavior: ResetBehavior? = null
    ): EngineStepResult {
        val behavior = overrideBehavior ?: state.preset.resetBehavior
        val nextState = when (behavior) {
            ResetBehavior.RESET_ENTIRE_CYCLE -> TimerRuntimeState(preset = state.preset)
            ResetBehavior.RESET_CURRENT_PHASE -> {
                val fullMs = phaseDurationMs(state.preset, state.phase)
                state.copy(
                    status = TimerStatus.PAUSED,
                    remainingMs = fullMs,
                    totalPhaseMs = fullMs,
                    targetElapsedRealtimeMs = null,
                    pendingNextPhase = null,
                    pendingNextCycle = null
                )
            }
        }
        return EngineStepResult(
            state = nextState,
            effects = listOf(TimerEffect.CancelExactAlarm, TimerEffect.StopAlertPlayback)
        )
    }

    fun syncTick(
        state: TimerRuntimeState,
        nowElapsedMs: Long,
        localTime: LocalTime = LocalTime.now()
    ): EngineStepResult {
        if (state.status != TimerStatus.RUNNING) return EngineStepResult(state)

        val preset = state.preset
        if (preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW &&
            !preset.activeTimeWindow.containsMinutesOfDay(localTime.hour * 60 + localTime.minute)
        ) {
            return EngineStepResult(
                state = state.copy(status = TimerStatus.OUTSIDE_WINDOW, targetElapsedRealtimeMs = null),
                effects = listOf(TimerEffect.CancelExactAlarm)
            )
        }

        val target = state.targetElapsedRealtimeMs ?: return EngineStepResult(state)
        val remaining = target - nowElapsedMs
        if (remaining > 0L) {
            return EngineStepResult(state = state.copy(remainingMs = remaining))
        }
        return onPhaseFinished(state, nowElapsedMs, localTime)
    }

    fun onPhaseFinished(
        state: TimerRuntimeState,
        nowElapsedMs: Long,
        localTime: LocalTime = LocalTime.now()
    ): EngineStepResult {
        val preset = state.preset
        val finishedPhase = state.phase
        val alertConfig = if (finishedPhase == TimerPhase.WORK) preset.workEndAlert else preset.restEndAlert
        val transitionMode = if (finishedPhase == TimerPhase.WORK) preset.workTransitionMode else preset.restTransitionMode

        val nextPhase = if (finishedPhase == TimerPhase.WORK) TimerPhase.REST else TimerPhase.WORK
        val completedCycles = if (finishedPhase == TimerPhase.REST) state.completedCycles + 1 else state.completedCycles
        val nextCycle = if (finishedPhase == TimerPhase.REST) state.currentCycle + 1 else state.currentCycle

        if (finishedPhase == TimerPhase.REST &&
            preset.cycleLimitMode == CycleLimitMode.FIXED_COUNT &&
            completedCycles >= preset.maxCycles
        ) {
            return EngineStepResult(
                state = state.copy(
                    status = TimerStatus.COMPLETED,
                    completedCycles = completedCycles,
                    remainingMs = 0L,
                    targetElapsedRealtimeMs = null
                ),
                effects = listOf(
                    TimerEffect.CancelExactAlarm,
                    TimerEffect.TriggerPhaseEndAlert(
                        finishedPhase = finishedPhase,
                        nextPhase = null,
                        nextCycle = state.currentCycle,
                        alertConfig = alertConfig,
                        requiresConfirmation = false,
                        isAllCompleted = true
                    )
                )
            )
        }

        if (preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW &&
            !preset.activeTimeWindow.containsMinutesOfDay(localTime.hour * 60 + localTime.minute)
        ) {
            return EngineStepResult(
                state = state.copy(
                    status = TimerStatus.OUTSIDE_WINDOW,
                    completedCycles = completedCycles,
                    remainingMs = 0L,
                    targetElapsedRealtimeMs = null
                ),
                effects = listOf(
                    TimerEffect.CancelExactAlarm,
                    TimerEffect.TriggerPhaseEndAlert(
                        finishedPhase = finishedPhase,
                        nextPhase = null,
                        nextCycle = nextCycle,
                        alertConfig = alertConfig,
                        requiresConfirmation = false,
                        isAllCompleted = false
                    )
                )
            )
        }

        if (transitionMode == TransitionMode.WAIT_CONFIRM) {
            return EngineStepResult(
                state = state.copy(
                    status = TimerStatus.WAITING_CONFIRM,
                    completedCycles = completedCycles,
                    remainingMs = 0L,
                    targetElapsedRealtimeMs = null,
                    pendingNextPhase = nextPhase,
                    pendingNextCycle = nextCycle
                ),
                effects = listOf(
                    TimerEffect.CancelExactAlarm,
                    TimerEffect.TriggerPhaseEndAlert(
                        finishedPhase = finishedPhase,
                        nextPhase = nextPhase,
                        nextCycle = nextCycle,
                        alertConfig = alertConfig,
                        requiresConfirmation = true,
                        isAllCompleted = false
                    )
                )
            )
        }

        val nextDurationMs = phaseDurationMs(preset, nextPhase)
        val nextTargetMs = nowElapsedMs + nextDurationMs
        return EngineStepResult(
            state = state.copy(
                phase = nextPhase,
                status = TimerStatus.RUNNING,
                currentCycle = nextCycle,
                completedCycles = completedCycles,
                remainingMs = nextDurationMs,
                totalPhaseMs = nextDurationMs,
                targetElapsedRealtimeMs = nextTargetMs,
                pendingNextPhase = null,
                pendingNextCycle = null
            ),
            effects = listOf(
                TimerEffect.ScheduleExactAlarm(nextTargetMs, nextPhase),
                TimerEffect.TriggerPhaseEndAlert(
                    finishedPhase = finishedPhase,
                    nextPhase = nextPhase,
                    nextCycle = nextCycle,
                    alertConfig = alertConfig,
                    requiresConfirmation = false,
                    isAllCompleted = false
                )
            )
        )
    }

    fun confirmNextPhase(
        state: TimerRuntimeState,
        nowElapsedMs: Long,
        localTime: LocalTime = LocalTime.now()
    ): EngineStepResult {
        val nextPhase = state.pendingNextPhase ?: return EngineStepResult(state)
        val nextCycle = state.pendingNextCycle ?: state.currentCycle
        val preset = state.preset

        if (preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW &&
            !preset.activeTimeWindow.containsMinutesOfDay(localTime.hour * 60 + localTime.minute)
        ) {
            return EngineStepResult(
                state = state.copy(status = TimerStatus.OUTSIDE_WINDOW, pendingNextPhase = null),
                effects = listOf(TimerEffect.StopAlertPlayback)
            )
        }

        val nextDurationMs = phaseDurationMs(preset, nextPhase)
        val nextTargetMs = nowElapsedMs + nextDurationMs
        return EngineStepResult(
            state = state.copy(
                phase = nextPhase,
                status = TimerStatus.RUNNING,
                currentCycle = nextCycle,
                remainingMs = nextDurationMs,
                totalPhaseMs = nextDurationMs,
                targetElapsedRealtimeMs = nextTargetMs,
                pendingNextPhase = null,
                pendingNextCycle = null
            ),
            effects = listOf(
                TimerEffect.StopAlertPlayback,
                TimerEffect.ScheduleExactAlarm(nextTargetMs, nextPhase)
            )
        )
    }

    private fun phaseDurationMs(preset: TimerPreset, phase: TimerPhase): Long {
        val sec = if (phase == TimerPhase.WORK) preset.workDurationSec else preset.restDurationSec
        return sec.coerceAtLeast(1) * 1000L
    }
}
