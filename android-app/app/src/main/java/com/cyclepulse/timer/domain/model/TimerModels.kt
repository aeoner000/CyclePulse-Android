package com.cyclepulse.timer.domain.model

import kotlinx.serialization.Serializable

@Serializable
enum class TimerPhase { WORK, REST }

@Serializable
enum class TimerStatus {
    IDLE,
    RUNNING,
    PAUSED,
    WAITING_CONFIRM,
    COMPLETED,
    OUTSIDE_WINDOW
}

@Serializable
enum class TransitionMode {
    AUTO_NEXT,
    WAIT_CONFIRM
}

@Serializable
enum class CycleLimitMode {
    FIXED_COUNT,
    INFINITE,
    TIME_WINDOW
}

@Serializable
enum class ResetBehavior {
    RESET_CURRENT_PHASE,
    RESET_ENTIRE_CYCLE
}

@Serializable
enum class AlertSoundType {
    BELL,
    PULSE,
    CHIME,
    BEEP
}

@Serializable
data class PhaseAlertConfig(
    val soundEnabled: Boolean = true,
    val soundType: AlertSoundType = AlertSoundType.BELL,
    val ringDurationSec: Int = 4,
    val vibrationEnabled: Boolean = true,
    val vibrationCount: Int = 3,
    val wakeScreenEnabled: Boolean = true
)

@Serializable
data class ActiveTimeWindow(
    val startHour: Int = 9,
    val startMinute: Int = 0,
    val endHour: Int = 18,
    val endMinute: Int = 0
) {
    fun containsMinutesOfDay(minutesOfDay: Int): Boolean {
        val start = startHour * 60 + startMinute
        val end = endHour * 60 + endMinute
        if (start == end) return true
        return if (start < end) {
            minutesOfDay in start until end
        } else {
            minutesOfDay >= start || minutesOfDay < end
        }
    }
}

@Serializable
data class TimerPreset(
    val id: String,
    val name: String,
    val workDurationSec: Int = 25 * 60,
    val restDurationSec: Int = 5 * 60,
    val workTransitionMode: TransitionMode = TransitionMode.WAIT_CONFIRM,
    val restTransitionMode: TransitionMode = TransitionMode.WAIT_CONFIRM,
    val cycleLimitMode: CycleLimitMode = CycleLimitMode.FIXED_COUNT,
    val maxCycles: Int = 4,
    val activeTimeWindow: ActiveTimeWindow = ActiveTimeWindow(),
    val resetBehavior: ResetBehavior = ResetBehavior.RESET_CURRENT_PHASE,
    val showOngoingNotification: Boolean = true,
    val workEndAlert: PhaseAlertConfig = PhaseAlertConfig(soundType = AlertSoundType.BELL),
    val restEndAlert: PhaseAlertConfig = PhaseAlertConfig(soundType = AlertSoundType.CHIME)
)

data class TimerRuntimeState(
    val preset: TimerPreset,
    val phase: TimerPhase = TimerPhase.WORK,
    val status: TimerStatus = TimerStatus.IDLE,
    val currentCycle: Int = 1,
    val completedCycles: Int = 0,
    val remainingMs: Long = preset.workDurationSec * 1000L,
    val totalPhaseMs: Long = preset.workDurationSec * 1000L,
    val targetElapsedRealtimeMs: Long? = null,
    val pendingNextPhase: TimerPhase? = null,
    val pendingNextCycle: Int? = null
)
