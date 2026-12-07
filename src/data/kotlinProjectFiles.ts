export interface KotlinSourceFile {
  id: string;
  stepNumber: number;
  category: '核心計時與背景服務' | '提醒與鎖屏喚醒' | '資料與狀態管理' | 'Jetpack Compose 介面' | '專案組態與 Manifest';
  fileName: string;
  relativePath: string;
  language: 'kotlin' | 'xml' | 'gradle';
  summary: string;
  keyHighlights: string[];
  code: string;
}

export const KOTLIN_PROJECT_FILES: KotlinSourceFile[] = [
  {
    id: 'timer-models',
    stepNumber: 1,
    category: '核心計時與背景服務',
    fileName: 'TimerModels.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/domain/model/TimerModels.kt',
    language: 'kotlin',
    summary: '定義工作／休息階段、自動或手動切換規則、循環上限／時段、重置行為、獨立提醒設定與多組預設集資料結構。',
    keyHighlights: [
      '不可變 data class + kotlinx.serialization 支援，直接寫入 DataStore JSON',
      'WorkEnd 與 RestEnd 各自持有獨立 PhaseAlertConfig（音效、時長、震動次數、亮屏）',
      '使用 elapsedRealtime 目標時間戳 targetElapsedMs 防止系統校時或休眠漂移',
    ],
    code: `package com.cyclepulse.timer.domain.model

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
`,
  },
  {
    id: 'timer-engine',
    stepNumber: 2,
    category: '核心計時與背景服務',
    fileName: 'TimerEngine.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/domain/engine/TimerEngine.kt',
    language: 'kotlin',
    summary: '純 Kotlin 狀態機計時核心：改以 SystemClock.elapsedRealtime() 計算剩餘毫秒，確保手機休眠或 CPU 降頻時絕不產生累計誤差。',
    keyHighlights: [
      '不依賴 delay(1000) 累計減法，所有倒數皆由 (targetElapsedRealtimeMs - nowElapsedMs) 得出',
      '完整實作自動切換、手動確認、循環上限、無限循環、跨日生效時段、單階段／整輪重置',
      '純函式轉移可直接進行 JUnit 單元測試，與 Android Framework 零耦合',
    ],
    code: `package com.cyclepulse.timer.domain.engine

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
`,
  },
  {
    id: 'exact-alarm-scheduler',
    stepNumber: 3,
    category: '核心計時與背景服務',
    fileName: 'ExactAlarmScheduler.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/service/ExactAlarmScheduler.kt',
    language: 'kotlin',
    summary: '封裝 AlarmManager.setExactAndAllowWhileIdle() 與 BroadcastReceiver，解決 Android Doze 模式下背景協程休眠導致延遲的問題。',
    keyHighlights: [
      '使用 ELAPSED_REALTIME_WAKEUP：即時段跨越日光節約或系統校時依然精準',
      'Android 12+ 自動檢查 canScheduleExactAlarms()，無權限時優雅降級不閃退',
      '階段時間到時由 Receiver 立即喚醒 TimerForegroundService 執行轉場與亮屏',
    ],
    code: `package com.cyclepulse.timer.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.cyclepulse.timer.domain.model.TimerPhase

class ExactAlarmScheduler(private val context: Context) {

    private val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun schedulePhaseEnd(triggerAtElapsedMs: Long, phase: TimerPhase) {
        val pendingIntent = buildPendingIntent(phase)
        val canUseExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            alarmManager.canScheduleExactAlarms()
        } else {
            true
        }

        if (canUseExact) {
            alarmManager.setExactAndAllowWhileIdle(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                triggerAtElapsedMs,
                pendingIntent
            )
        } else {
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                triggerAtElapsedMs,
                pendingIntent
            )
        }
    }

    fun cancel() {
        alarmManager.cancel(buildPendingIntent(TimerPhase.WORK))
    }

    private fun buildPendingIntent(phase: TimerPhase): PendingIntent {
        val intent = Intent(context, PhaseEndAlarmReceiver::class.java).apply {
            action = ACTION_PHASE_END_ALARM
            putExtra(EXTRA_PHASE, phase.name)
        }
        return PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_PHASE_END,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    companion object {
        const val ACTION_PHASE_END_ALARM = "com.cyclepulse.timer.ACTION_PHASE_END_ALARM"
        const val EXTRA_PHASE = "extra_phase"
        private const val REQUEST_CODE_PHASE_END = 1001
    }
}

class PhaseEndAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ExactAlarmScheduler.ACTION_PHASE_END_ALARM) return
        val serviceIntent = Intent(context, TimerForegroundService::class.java).apply {
            action = TimerForegroundService.ACTION_ALARM_TRIGGERED
            putExtra(TimerForegroundService.EXTRA_FOREGROUND_START, true)
        }
        ContextCompat.startForegroundService(context, serviceIntent)
    }
}
`,
  },
  {
    id: 'foreground-service',
    stepNumber: 4,
    category: '核心計時與背景服務',
    fileName: 'TimerForegroundService.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/service/TimerForegroundService.kt',
    language: 'kotlin',
    summary: '長駐前景計時服務：整合 TimerEngine、ExactAlarmScheduler、常駐倒數通知欄按鈕（暫停／繼續／重置）與 Full-Screen Intent 喚醒。',
    keyHighlights: [
      'Android 14+ 符合 foregroundServiceType="specialUse" 規範',
      '前景常駐通知內建「暫停／繼續」與「重置」快速操作 Action，免開 App 即可控制',
      '單一真相來源 StateFlow 由 Service 持有，Activity 重建或螢幕旋轉不丟失計時',
    ],
    code: `package com.cyclepulse.timer.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import com.cyclepulse.timer.MainActivity
import com.cyclepulse.timer.R
import com.cyclepulse.timer.alert.AlertManager
import com.cyclepulse.timer.alert.LockScreenAlertActivity
import com.cyclepulse.timer.domain.engine.TimerEffect
import com.cyclepulse.timer.domain.engine.TimerEngine
import com.cyclepulse.timer.domain.model.ResetBehavior
import com.cyclepulse.timer.domain.model.TimerPhase
import com.cyclepulse.timer.domain.model.TimerPreset
import com.cyclepulse.timer.domain.model.TimerRuntimeState
import com.cyclepulse.timer.domain.model.TimerStatus
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

object TimerServiceStore {
    val defaultPreset = TimerPreset(id = "default-pomodoro", name = "經典番茄鐘")
    private val _state = MutableStateFlow(TimerRuntimeState(preset = defaultPreset))
    val state: StateFlow<TimerRuntimeState> = _state.asStateFlow()

    internal fun update(newState: TimerRuntimeState) {
        _state.value = newState
    }
}

class TimerForegroundService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val engine = TimerEngine()
    private lateinit var alarmScheduler: ExactAlarmScheduler
    private lateinit var alertManager: AlertManager
    private lateinit var notificationManager: NotificationManager
    private var tickerJob: Job? = null

    override fun onCreate() {
        super.onCreate()
        alarmScheduler = ExactAlarmScheduler(this)
        alertManager = AlertManager(this)
        notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        createNotificationChannels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val startedAsForeground = intent?.getBooleanExtra(EXTRA_FOREGROUND_START, false) ?: false

        when (intent?.action) {
            ACTION_START -> applyStep { engine.start(it, SystemClock.elapsedRealtime()) }
            ACTION_PAUSE -> applyStep { engine.pause(it, SystemClock.elapsedRealtime()) }
            ACTION_RESET -> {
                val overrideName = intent.getStringExtra(EXTRA_RESET_BEHAVIOR)
                val behavior = overrideName?.let { runCatching { ResetBehavior.valueOf(it) }.getOrNull() }
                applyStep { engine.reset(it, behavior) }
            }
            ACTION_CONFIRM_NEXT -> applyStep { engine.confirmNextPhase(it, SystemClock.elapsedRealtime()) }
            ACTION_ALARM_TRIGGERED -> applyStep { engine.onPhaseFinished(it, SystemClock.elapsedRealtime()) }
            ACTION_STOP_ALERT -> alertManager.stopAll()
            ACTION_SYNC_NOTIFICATION -> Unit
            ACTION_STOP_SERVICE -> {
                alertManager.stopAll()
                alarmScheduler.cancel()
                applyStep { engine.reset(it, ResetBehavior.RESET_ENTIRE_CYCLE) }
                if (startedAsForeground) {
                    promoteToForeground(buildOngoingNotification(TimerServiceStore.state.value))
                }
                stopTickerAndDetach()
                return START_NOT_STICKY
            }
        }

        val current = TimerServiceStore.state.value
        val showBanner = current.status == TimerStatus.RUNNING && current.preset.showOngoingNotification

        if (showBanner) {
            promoteToForeground(buildOngoingNotification(current))
            ensureTickerRunning()
        } else {
            if (startedAsForeground) {
                promoteToForeground(buildOngoingNotification(current))
            }
            if (current.status == TimerStatus.RUNNING) {
                // 使用者關閉常駐通知：移除通知列顯示，保留精準鬧鐘與倒數同步
                stopForeground(STOP_FOREGROUND_REMOVE)
                notificationManager.cancel(NOTIFICATION_ID_ONGOING)
                ensureTickerRunning()
            } else {
                // 暫停、待命、等待確認或完成時，立即撤除背景通知並結束常駐服務
                stopTickerAndDetach()
            }
        }
        return START_NOT_STICKY
    }

    private fun promoteToForeground(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID_ONGOING,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID_ONGOING, notification)
        }
    }

    private fun stopTickerAndDetach() {
        tickerJob?.cancel()
        tickerJob = null
        notificationManager.cancel(NOTIFICATION_ID_ONGOING)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun ensureTickerRunning() {
        if (tickerJob?.isActive == true) return
        tickerJob = serviceScope.launch {
            while (isActive) {
                delay(500L)
                val current = TimerServiceStore.state.value
                if (current.status != TimerStatus.RUNNING) {
                    stopTickerAndDetach()
                    break
                }
                applyStep { engine.syncTick(it, SystemClock.elapsedRealtime()) }
                val updated = TimerServiceStore.state.value
                if (updated.status != TimerStatus.RUNNING) {
                    stopTickerAndDetach()
                    break
                }
                if (updated.preset.showOngoingNotification) {
                    notificationManager.notify(
                        NOTIFICATION_ID_ONGOING,
                        buildOngoingNotification(updated)
                    )
                }
            }
        }
    }

    private fun applyStep(block: (TimerRuntimeState) -> com.cyclepulse.timer.domain.engine.EngineStepResult) {
        val result = block(TimerServiceStore.state.value)
        TimerServiceStore.update(result.state)
        result.effects.forEach { handleEffect(it) }
    }

    private fun handleEffect(effect: TimerEffect) {
        when (effect) {
            is TimerEffect.ScheduleExactAlarm ->
                alarmScheduler.schedulePhaseEnd(effect.triggerAtElapsedMs, effect.phase)
            TimerEffect.CancelExactAlarm ->
                alarmScheduler.cancel()
            TimerEffect.StopAlertPlayback -> {
                alertManager.stopAll()
                notificationManager.cancel(NOTIFICATION_ID_PHASE_ALERT)
            }
            is TimerEffect.TriggerPhaseEndAlert -> {
                alertManager.playPhaseAlert(effect.alertConfig)
                if (effect.alertConfig.wakeScreenEnabled) {
                    alertManager.acquireBriefWakeLock(durationMs = 10_000L)
                }
                showHighPriorityPhaseAlert(effect)
            }
        }
    }

    private fun showHighPriorityPhaseAlert(effect: TimerEffect.TriggerPhaseEndAlert) {
        val fullScreenIntent = Intent(this, LockScreenAlertActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(LockScreenAlertActivity.EXTRA_FINISHED_PHASE, effect.finishedPhase.name)
            putExtra(LockScreenAlertActivity.EXTRA_NEXT_PHASE, effect.nextPhase?.name)
            putExtra(LockScreenAlertActivity.EXTRA_REQUIRES_CONFIRM, effect.requiresConfirmation)
            putExtra(LockScreenAlertActivity.EXTRA_ALL_COMPLETED, effect.isAllCompleted)
        }
        val fullScreenPending = PendingIntent.getActivity(
            this,
            2001,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = if (effect.finishedPhase == TimerPhase.WORK) "工作階段結束" else "休息階段結束"
        val body = when {
            effect.isAllCompleted -> "所有循環已完成，辛苦了！"
            effect.requiresConfirmation -> "請點擊確認以開始下一階段"
            else -> "已自動切換至下一階段"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID_ALERT)
            .setSmallIcon(R.drawable.ic_timer_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

        if (effect.alertConfig.wakeScreenEnabled) {
            builder.setFullScreenIntent(fullScreenPending, true)
        } else {
            builder.setContentIntent(fullScreenPending)
        }

        notificationManager.notify(NOTIFICATION_ID_PHASE_ALERT, builder.build())
    }

    private fun buildOngoingNotification(state: TimerRuntimeState): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        val phaseLabel = if (state.phase == TimerPhase.WORK) "工作中" else "休息中"
        val totalSec = (state.remainingMs / 1000L).coerceAtLeast(0L)
        val formatted = "%02d:%02d".format(totalSec / 60, totalSec % 60)

        val toggleAction = if (state.status == TimerStatus.RUNNING) {
            NotificationCompat.Action(0, "暫停", servicePendingIntent(ACTION_PAUSE, 11))
        } else {
            NotificationCompat.Action(0, "繼續", servicePendingIntent(ACTION_START, 12))
        }
        val resetAction = NotificationCompat.Action(0, "重置", servicePendingIntent(ACTION_RESET, 13))
        val closeAction = NotificationCompat.Action(0, "關閉", servicePendingIntent(ACTION_STOP_SERVICE, 14))

        return NotificationCompat.Builder(this, CHANNEL_ID_ONGOING)
            .setSmallIcon(R.drawable.ic_timer_notification)
            .setContentTitle("\${state.preset.name} · $phaseLabel (第 \${state.currentCycle} 輪)")
            .setContentText("剩餘時間 $formatted · 滑掉或點「關閉」可結束背景")
            .setContentIntent(openAppIntent)
            .setDeleteIntent(servicePendingIntent(ACTION_STOP_SERVICE, 15))
            .setOngoing(false)
            .setOnlyAlertOnce(true)
            .addAction(toggleAction)
            .addAction(resetAction)
            .addAction(closeAction)
            .build()
    }

    private fun servicePendingIntent(action: String, code: Int): PendingIntent {
        val intent = Intent(this, TimerForegroundService::class.java).setAction(action)
        return PendingIntent.getService(
            this, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createNotificationChannels() {
        val ongoing = NotificationChannel(
            CHANNEL_ID_ONGOING,
            "循環計時進行中",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            setShowBadge(false)
        }
        val alert = NotificationChannel(
            CHANNEL_ID_ALERT,
            "階段結束高優先提醒",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
            enableVibration(false) // 由 AlertManager 精準控制震動次數
            setSound(null, null)   // 由 AlertManager 精準控制音效種類與響鈴時長
        }
        notificationManager.createNotificationChannel(ongoing)
        notificationManager.createNotificationChannel(alert)
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (TimerServiceStore.state.value.status != TimerStatus.RUNNING) {
            stopTickerAndDetach()
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        tickerJob?.cancel()
        serviceScope.cancel()
        alertManager.stopAll()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "com.cyclepulse.timer.START"
        const val ACTION_PAUSE = "com.cyclepulse.timer.PAUSE"
        const val ACTION_RESET = "com.cyclepulse.timer.RESET"
        const val ACTION_CONFIRM_NEXT = "com.cyclepulse.timer.CONFIRM_NEXT"
        const val ACTION_ALARM_TRIGGERED = "com.cyclepulse.timer.ALARM_TRIGGERED"
        const val ACTION_STOP_ALERT = "com.cyclepulse.timer.STOP_ALERT"
        const val ACTION_SYNC_NOTIFICATION = "com.cyclepulse.timer.SYNC_NOTIFICATION"
        const val ACTION_STOP_SERVICE = "com.cyclepulse.timer.STOP_SERVICE"
        const val EXTRA_RESET_BEHAVIOR = "extra_reset_behavior"
        const val EXTRA_FOREGROUND_START = "extra_foreground_start"

        private const val CHANNEL_ID_ONGOING = "cyclepulse_ongoing"
        private const val CHANNEL_ID_ALERT = "cyclepulse_phase_alert"
        private const val NOTIFICATION_ID_ONGOING = 101
        private const val NOTIFICATION_ID_PHASE_ALERT = 102
    }
}
`,
  },
  {
    id: 'alert-and-lockscreen',
    stepNumber: 5,
    category: '提醒與鎖屏喚醒',
    fileName: 'AlertManager & LockScreenAlertActivity.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/alert/LockScreenAlertActivity.kt',
    language: 'kotlin',
    summary: '負責獨立提示音種類／響鈴時長控制、指定次數震動波形，以及鎖屏狀態下點亮螢幕並覆蓋顯示提醒確認頁。',
    keyHighlights: [
      'MediaPlayer 使用 USAGE_ALARM 音訊屬性，並透過 Handler/Coroutine 精準於 ringDurationSec 秒後停止',
      'VibrationEffect.createWaveform 動態產生「震動次數 N 次」的精確陣列',
      'API 27+ 使用 setShowWhenLocked(true) + setTurnScreenOn(true) + PowerManager WakeLock 安全亮屏',
    ],
    code: `package com.cyclepulse.timer.alert

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.*
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cyclepulse.timer.R
import com.cyclepulse.timer.domain.model.AlertSoundType
import com.cyclepulse.timer.domain.model.PhaseAlertConfig
import com.cyclepulse.timer.domain.model.TimerPhase
import com.cyclepulse.timer.service.TimerForegroundService

class AlertManager(private val context: Context) {

    private var mediaPlayer: MediaPlayer? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var stopSoundRunnable: Runnable? = null
    private var wakeLock: PowerManager.WakeLock? = null

    fun playPhaseAlert(config: PhaseAlertConfig) {
        stopAll()
        if (config.soundEnabled) {
            playSoundForDuration(config.soundType, config.ringDurationSec)
        }
        if (config.vibrationEnabled && config.vibrationCount > 0) {
            triggerVibrationCount(config.vibrationCount)
        }
    }

    private fun playSoundForDuration(soundType: AlertSoundType, durationSec: Int) {
        val rawRes = when (soundType) {
            AlertSoundType.BELL -> R.raw.alert_bell
            AlertSoundType.PULSE -> R.raw.alert_pulse
            AlertSoundType.CHIME -> R.raw.alert_chime
            AlertSoundType.BEEP -> R.raw.alert_beep
        }

        mediaPlayer = MediaPlayer().apply {
            setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            val afd = context.resources.openRawResourceFd(rawRes)
            setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
            afd.close()
            isLooping = true
            prepare()
            start()
        }

        stopSoundRunnable = Runnable { stopSound() }.also {
            mainHandler.postDelayed(it, durationSec.coerceIn(1, 30) * 1000L)
        }
    }

    private fun triggerVibrationCount(count: Int) {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        // Pattern: [delay0, vibrate280ms, pause200ms, ...] repeated count times
        val timings = LongArray(count * 2 + 1)
        timings[0] = 0L
        for (i in 0 until count) {
            timings[i * 2 + 1] = 280L
            timings[i * 2 + 2] = 200L
        }
        vibrator.vibrate(VibrationEffect.createWaveform(timings, -1))
    }

    @Suppress("DEPRECATION")
    fun acquireBriefWakeLock(durationMs: Long) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        if (!pm.isInteractive) {
            wakeLock?.takeIf { it.isHeld }?.release()
            wakeLock = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "CyclePulse::PhaseAlertWakeLock"
            ).apply {
                acquire(durationMs)
            }
        }
    }

    fun stopSound() {
        stopSoundRunnable?.let { mainHandler.removeCallbacks(it) }
        stopSoundRunnable = null
        mediaPlayer?.run {
            runCatching { if (isPlaying) stop() }
            release()
        }
        mediaPlayer = null
    }

    fun stopAll() {
        stopSound()
        wakeLock?.takeIf { it.isHeld }?.release()
        wakeLock = null
    }
}

class LockScreenAlertActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableShowOnLockScreen()

        val finishedPhase = intent.getStringExtra(EXTRA_FINISHED_PHASE) ?: TimerPhase.WORK.name
        val nextPhase = intent.getStringExtra(EXTRA_NEXT_PHASE)
        val requiresConfirm = intent.getBooleanExtra(EXTRA_REQUIRES_CONFIRM, true)
        val isAllCompleted = intent.getBooleanExtra(EXTRA_ALL_COMPLETED, false)

        setContent {
            LockScreenAlertContent(
                finishedPhase = finishedPhase,
                nextPhase = nextPhase,
                requiresConfirm = requiresConfirm,
                isAllCompleted = isAllCompleted,
                onConfirmNext = {
                    startService(
                        Intent(this, TimerForegroundService::class.java)
                            .setAction(TimerForegroundService.ACTION_CONFIRM_NEXT)
                    )
                    finish()
                },
                onDismiss = {
                    startService(
                        Intent(this, TimerForegroundService::class.java)
                            .setAction(TimerForegroundService.ACTION_STOP_ALERT)
                    )
                    finish()
                }
            )
        }
    }

    private fun enableShowOnLockScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val keyguardManager = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            keyguardManager.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }
    }

    companion object {
        const val EXTRA_FINISHED_PHASE = "extra_finished_phase"
        const val EXTRA_NEXT_PHASE = "extra_next_phase"
        const val EXTRA_REQUIRES_CONFIRM = "extra_requires_confirm"
        const val EXTRA_ALL_COMPLETED = "extra_all_completed"
    }
}

@Composable
private fun LockScreenAlertContent(
    finishedPhase: String,
    nextPhase: String?,
    requiresConfirm: Boolean,
    isAllCompleted: Boolean,
    onConfirmNext: () -> Unit,
    onDismiss: () -> Unit
) {
    val isWorkFinished = finishedPhase == TimerPhase.WORK.name
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = if (isWorkFinished) "工作階段已完成" else "休息階段已完成",
            color = Color.White,
            fontSize = 30.sp,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = when {
                isAllCompleted -> "本次所有循環皆已完成"
                requiresConfirm -> "等待您的手動確認以開始下一階段"
                else -> "系統已自動進入下一階段"
            },
            color = Color(0xFFCBD5E1),
            fontSize = 16.sp
        )
        Spacer(Modifier.height(40.dp))
        if (requiresConfirm && nextPhase != null) {
            Button(
                onClick = onConfirmNext,
                modifier = Modifier.fillMaxWidth().height(56.dp)
            ) {
                Text(if (nextPhase == TimerPhase.REST.name) "開始休息階段" else "開始下一輪工作")
            }
            Spacer(Modifier.height(12.dp))
        }
        OutlinedButton(
            onClick = onDismiss,
            modifier = Modifier.fillMaxWidth().height(52.dp)
        ) {
            Text("關閉提醒並靜音", color = Color.White)
        }
    }
}
`,
  },
  {
    id: 'repository-viewmodel',
    stepNumber: 6,
    category: '資料與狀態管理',
    fileName: 'PresetRepository & TimerViewModel.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/data/PresetRepository.kt',
    language: 'kotlin',
    summary: '使用 Jetpack DataStore 持久化多組計時預設集（支援新增、編輯、刪除與一鍵切換），並透過 ViewModel 橋接 Compose UI 與前景服務。',
    keyHighlights: [
      'DataStore + kotlinx.serialization 零 SQL 樣板碼，讀寫具原子性且支援 Coroutine Flow',
      '一鍵切換預設集時自動重置背景服務狀態，避免殘留上一組規則',
      '保留預設集防呆（至少維持 1 組可用預設集）',
    ],
    code: `package com.cyclepulse.timer.data

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.cyclepulse.timer.alert.AlertManager
import com.cyclepulse.timer.domain.model.*
import com.cyclepulse.timer.service.TimerForegroundService
import com.cyclepulse.timer.service.TimerServiceStore
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.presetDataStore by preferencesDataStore(name = "cyclepulse_presets")

class PresetRepository(private val context: Context) {

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val keyPresets = stringPreferencesKey("presets_json")
    private val keyActiveId = stringPreferencesKey("active_preset_id")

    val presetsFlow: Flow<List<TimerPreset>> = context.presetDataStore.data.map { prefs ->
        val raw = prefs[keyPresets]
        if (raw.isNullOrBlank()) defaultPresets()
        else runCatching { json.decodeFromString<List<TimerPreset>>(raw) }.getOrDefault(defaultPresets())
    }

    val activePresetIdFlow: Flow<String> = context.presetDataStore.data.map { prefs ->
        prefs[keyActiveId] ?: defaultPresets().first().id
    }

    suspend fun upsertPreset(preset: TimerPreset) {
        context.presetDataStore.edit { prefs ->
            val current = prefs[keyPresets]?.let {
                runCatching { json.decodeFromString<List<TimerPreset>>(it) }.getOrNull()
            } ?: defaultPresets()
            val updated = if (current.any { it.id == preset.id }) {
                current.map { if (it.id == preset.id) preset else it }
            } else {
                current + preset
            }
            prefs[keyPresets] = json.encodeToString(updated)
            prefs[keyActiveId] = preset.id
        }
    }

    suspend fun deletePreset(id: String) {
        context.presetDataStore.edit { prefs ->
            val current = prefs[keyPresets]?.let {
                runCatching { json.decodeFromString<List<TimerPreset>>(it) }.getOrNull()
            } ?: defaultPresets()
            if (current.size <= 1) return@edit
            val remaining = current.filterNot { it.id == id }
            prefs[keyPresets] = json.encodeToString(remaining)
            if (prefs[keyActiveId] == id) {
                prefs[keyActiveId] = remaining.first().id
            }
        }
    }

    suspend fun selectPreset(id: String) {
        context.presetDataStore.edit { prefs -> prefs[keyActiveId] = id }
    }

    private fun defaultPresets(): List<TimerPreset> = listOf(
        TimerPreset(
            id = "pomodoro",
            name = "經典番茄鐘",
            workDurationSec = 25 * 60,
            restDurationSec = 5 * 60,
            workTransitionMode = TransitionMode.WAIT_CONFIRM,
            restTransitionMode = TransitionMode.WAIT_CONFIRM,
            cycleLimitMode = CycleLimitMode.FIXED_COUNT,
            maxCycles = 4
        ),
        TimerPreset(
            id = "hiit",
            name = "高強度間歇 HIIT",
            workDurationSec = 45,
            restDurationSec = 15,
            workTransitionMode = TransitionMode.AUTO_NEXT,
            restTransitionMode = TransitionMode.AUTO_NEXT,
            cycleLimitMode = CycleLimitMode.FIXED_COUNT,
            maxCycles = 8,
            resetBehavior = ResetBehavior.RESET_ENTIRE_CYCLE,
            workEndAlert = PhaseAlertConfig(soundType = AlertSoundType.PULSE, ringDurationSec = 2, vibrationCount = 2),
            restEndAlert = PhaseAlertConfig(soundType = AlertSoundType.BEEP, ringDurationSec = 2, vibrationCount = 1)
        ),
        TimerPreset(
            id = "deep-work",
            name = "深度專注長節奏",
            workDurationSec = 50 * 60,
            restDurationSec = 10 * 60,
            workTransitionMode = TransitionMode.WAIT_CONFIRM,
            restTransitionMode = TransitionMode.AUTO_NEXT,
            cycleLimitMode = CycleLimitMode.TIME_WINDOW,
            activeTimeWindow = ActiveTimeWindow(startHour = 9, startMinute = 0, endHour = 18, endMinute = 0)
        ),
        TimerPreset(
            id = "quick-test",
            name = "快速測試（5秒／4秒）",
            workDurationSec = 5,
            restDurationSec = 4,
            workTransitionMode = TransitionMode.WAIT_CONFIRM,
            restTransitionMode = TransitionMode.AUTO_NEXT,
            cycleLimitMode = CycleLimitMode.INFINITE
        )
    )
}

class TimerViewModel(
    private val appContext: Context,
    private val repository: PresetRepository
) : ViewModel() {

    private val previewAlertManager = AlertManager(appContext)

    val timerState: StateFlow<TimerRuntimeState> = TimerServiceStore.state
    val presets: StateFlow<List<TimerPreset>> = repository.presetsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        viewModelScope.launch {
            val savedPresets = repository.presetsFlow.first()
            val savedActiveId = repository.activePresetIdFlow.first()
            val active = savedPresets.firstOrNull { it.id == savedActiveId } ?: savedPresets.first()
            if (TimerServiceStore.state.value.status == TimerStatus.IDLE) {
                TimerServiceStore.update(TimerRuntimeState(preset = active))
            }
        }
    }

    fun startOrResume() = dispatchService(TimerForegroundService.ACTION_START)
    fun pause() = dispatchService(TimerForegroundService.ACTION_PAUSE)
    fun confirmNextPhase() = dispatchService(TimerForegroundService.ACTION_CONFIRM_NEXT)

    fun reset(overrideBehavior: ResetBehavior? = null) {
        val intent = Intent(appContext, TimerForegroundService::class.java).apply {
            action = TimerForegroundService.ACTION_RESET
            overrideBehavior?.let { putExtra(TimerForegroundService.EXTRA_RESET_BEHAVIOR, it.name) }
        }
        startTimerService(intent, preferForeground = false)
    }

    fun selectPreset(preset: TimerPreset) {
        viewModelScope.launch {
            repository.selectPreset(preset.id)
            if (TimerServiceStore.state.value.status == TimerStatus.RUNNING) {
                dispatchService(TimerForegroundService.ACTION_PAUSE, preferForeground = false)
            }
            TimerServiceStore.update(TimerRuntimeState(preset = preset))
        }
    }

    fun savePreset(preset: TimerPreset) {
        viewModelScope.launch {
            repository.upsertPreset(preset)
            val current = TimerServiceStore.state.value
            if (current.preset.id == preset.id && current.status != TimerStatus.IDLE) {
                TimerServiceStore.update(current.copy(preset = preset))
            } else {
                TimerServiceStore.update(TimerRuntimeState(preset = preset))
            }
        }
    }

    fun updateActivePreset(updated: TimerPreset) {
        viewModelScope.launch {
            repository.upsertPreset(updated)
            val current = TimerServiceStore.state.value
            val notificationChanged =
                current.preset.showOngoingNotification != updated.showOngoingNotification
            if (current.status == TimerStatus.IDLE) {
                TimerServiceStore.update(TimerRuntimeState(preset = updated))
            } else {
                TimerServiceStore.update(current.copy(preset = updated))
                if (notificationChanged && current.status == TimerStatus.RUNNING) {
                    dispatchService(
                        TimerForegroundService.ACTION_SYNC_NOTIFICATION,
                        preferForeground = updated.showOngoingNotification
                    )
                }
            }
        }
    }

    fun deletePreset(id: String) {
        viewModelScope.launch {
            repository.deletePreset(id)
            val remaining = repository.presetsFlow.first()
            val activeId = repository.activePresetIdFlow.first()
            val nextActive = remaining.firstOrNull { it.id == activeId } ?: remaining.firstOrNull()
            if (nextActive != null && TimerServiceStore.state.value.preset.id == id) {
                TimerServiceStore.update(TimerRuntimeState(preset = nextActive))
            }
        }
    }

    fun previewAlert(config: PhaseAlertConfig) {
        previewAlertManager.playPhaseAlert(config)
    }

    fun previewSound(soundType: AlertSoundType) {
        previewAlertManager.playPhaseAlert(
            PhaseAlertConfig(
                soundEnabled = true,
                soundType = soundType,
                ringDurationSec = 2,
                vibrationEnabled = false,
                vibrationCount = 0,
                wakeScreenEnabled = false
            )
        )
    }

    override fun onCleared() {
        previewAlertManager.stopAll()
        super.onCleared()
    }

    private fun dispatchService(action: String, preferForeground: Boolean? = null) {
        val wantForeground = preferForeground ?: (
            (action == TimerForegroundService.ACTION_START ||
                action == TimerForegroundService.ACTION_CONFIRM_NEXT) &&
                TimerServiceStore.state.value.preset.showOngoingNotification
            )
        val intent = Intent(appContext, TimerForegroundService::class.java).setAction(action)
        startTimerService(intent, preferForeground = wantForeground)
    }

    private fun startTimerService(intent: Intent, preferForeground: Boolean) {
        if (preferForeground) {
            intent.putExtra(TimerForegroundService.EXTRA_FOREGROUND_START, true)
            ContextCompat.startForegroundService(appContext, intent)
        } else {
            runCatching {
                appContext.startService(intent)
            }.onFailure {
                intent.putExtra(TimerForegroundService.EXTRA_FOREGROUND_START, true)
                ContextCompat.startForegroundService(appContext, intent)
            }
        }
    }
}

class TimerViewModelFactory(private val appContext: Context) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        return TimerViewModel(appContext, PresetRepository(appContext)) as T
    }
}
`,
  },
  {
    id: 'timer-compose-ui',
    stepNumber: 7,
    category: 'Jetpack Compose 介面',
    fileName: 'TimerScreen.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/ui/TimerScreen.kt',
    language: 'kotlin',
    summary: 'Jetpack Compose Material 3 主計時畫面：圓形進度環、階段狀態指示、一鍵預設集切換與單手拇指區主操作列。',
    keyHighlights: [
      '嵌入 MainActivity 底部四分頁導覽列，保留安全內距不遮擋任何按鈕',
      'Canvas 繪製抗鋸齒圓形進度環，工作（深靛藍）與休息（翡翠綠）語意分明',
      '主操作按鈕置於螢幕下方拇指可及區域，並支援重置本階段或重置整個循環',
    ],
    code: `package com.cyclepulse.timer.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.cyclepulse.timer.data.TimerViewModel
import com.cyclepulse.timer.domain.model.CycleLimitMode
import com.cyclepulse.timer.domain.model.ResetBehavior
import com.cyclepulse.timer.domain.model.TimerPhase
import com.cyclepulse.timer.domain.model.TimerStatus
import com.cyclepulse.timer.domain.model.TransitionMode

@Composable
fun TimerScreen(
    viewModel: TimerViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.timerState.collectAsStateWithLifecycle()
    val presets by viewModel.presets.collectAsStateWithLifecycle()

    val accentColor = if (state.phase == TimerPhase.WORK) Color(0xFF2563EB) else Color(0xFF059669)
    val progress = if (state.totalPhaseMs > 0L) {
        (state.remainingMs.toFloat() / state.totalPhaseMs.toFloat()).coerceIn(0f, 1f)
    } else 0f

    val sec = (state.remainingMs / 1000L).coerceAtLeast(0L)
    val formattedTime = formatSec(sec.toInt())

    val statusText = when (state.status) {
        TimerStatus.IDLE -> "待命就緒"
        TimerStatus.RUNNING -> if (state.phase == TimerPhase.WORK) "前景服務計時中" else "休息倒數進行中"
        TimerStatus.PAUSED -> "已暫停"
        TimerStatus.WAITING_CONFIRM -> "等待手動確認下一階段"
        TimerStatus.COMPLETED -> "全部循環已完成"
        TimerStatus.OUTSIDE_WINDOW -> "目前不在生效時段內"
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Text(
                text = state.preset.name,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(10.dp))
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                items(presets, key = { it.id }) { preset ->
                    FilterChip(
                        selected = preset.id == state.preset.id,
                        onClick = { viewModel.selectPreset(preset) },
                        label = { Text(preset.name) }
                    )
                }
            }
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.size(248.dp)) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawArc(
                        color = Color(0xFFE2E8F0),
                        startAngle = -90f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round)
                    )
                    drawArc(
                        color = accentColor,
                        startAngle = -90f,
                        sweepAngle = 360f * progress,
                        useCenter = false,
                        style = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round)
                    )
                }

                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = if (state.phase == TimerPhase.WORK) "工作階段" else "休息階段",
                        color = accentColor,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = formattedTime,
                        fontSize = 50.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    val cycleLabel = when (state.preset.cycleLimitMode) {
                        CycleLimitMode.FIXED_COUNT -> "第 \${state.currentCycle} / \${state.preset.maxCycles} 循環"
                        CycleLimitMode.INFINITE -> "第 \${state.currentCycle} 循環 · 無限"
                        CycleLimitMode.TIME_WINDOW -> {
                            val w = state.preset.activeTimeWindow
                            "第 \${state.currentCycle} 循環 · %02d:%02d–%02d:%02d".format(
                                w.startHour, w.startMinute, w.endHour, w.endMinute
                            )
                        }
                    }
                    Text(text = cycleLabel, color = Color(0xFF64748B), fontSize = 13.sp)
                }
            }

            Spacer(Modifier.height(14.dp))
            Text(text = statusText, fontWeight = FontWeight.Medium, fontSize = 14.sp)
            Spacer(Modifier.height(4.dp))
            val transitionSummary = if (state.preset.workTransitionMode == TransitionMode.WAIT_CONFIRM) "手動確認" else "自動切換"
            Text(
                text = "工作 \${formatSec(state.preset.workDurationSec)} · 休息 \${formatSec(state.preset.restDurationSec)} · \$transitionSummary",
                color = Color(0xFF64748B),
                fontSize = 12.sp
            )
        }

        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = { viewModel.reset() },
                    modifier = Modifier.weight(1.15f).height(52.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp)
                ) {
                    Text(
                        text = if (state.preset.resetBehavior == ResetBehavior.RESET_CURRENT_PHASE) "重置階段"
                        else "重置整輪",
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium
                    )
                }

                Button(
                    onClick = {
                        when (state.status) {
                            TimerStatus.RUNNING -> viewModel.pause()
                            TimerStatus.WAITING_CONFIRM -> viewModel.confirmNextPhase()
                            else -> viewModel.startOrResume()
                        }
                    },
                    modifier = Modifier.weight(1.85f).height(52.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = accentColor)
                ) {
                    val label = when (state.status) {
                        TimerStatus.RUNNING -> "暫停計時"
                        TimerStatus.WAITING_CONFIRM -> "確認進入下一階段"
                        TimerStatus.PAUSED -> "繼續計時"
                        else -> "開始循環計時"
                    }
                    Text(
                        text = label,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                horizontalArrangement = Arrangement.Center
            ) {
                TextButton(
                    onClick = {
                        val alt = if (state.preset.resetBehavior == ResetBehavior.RESET_CURRENT_PHASE) {
                            ResetBehavior.RESET_ENTIRE_CYCLE
                        } else {
                            ResetBehavior.RESET_CURRENT_PHASE
                        }
                        viewModel.reset(alt)
                    }
                ) {
                    Text(
                        text = if (state.preset.resetBehavior == ResetBehavior.RESET_CURRENT_PHASE) {
                            "或點此重置整個循環"
                        } else {
                            "或點此僅重置目前階段"
                        },
                        fontSize = 12.sp
                    )
                }
            }
        }
    }
}

internal fun formatSec(totalSec: Int): String {
    val safe = totalSec.coerceAtLeast(0)
    val h = safe / 3600
    val m = (safe % 3600) / 60
    val s = safe % 60
    return if (h > 0) "%02d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}
`,
  },
  {
    id: 'presets-screen',
    stepNumber: 8,
    category: 'Jetpack Compose 介面',
    fileName: 'PresetsScreen.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/ui/PresetsScreen.kt',
    language: 'kotlin',
    summary: '多組預設集管理畫面：支援一鍵切換、新增預設集、編輯現有預設集與刪除保護，資料自動寫入 Jetpack DataStore。',
    keyHighlights: [
      '內建 PresetEditorDialog 可自訂名稱、工作／休息分秒、切換模式、循環上限與重置行為',
      '點擊任意預設集立即套用並切換至主計時分頁',
      '刪除防呆：至少保留一組預設集避免空白狀態',
    ],
    code: `package com.cyclepulse.timer.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.cyclepulse.timer.data.TimerViewModel
import com.cyclepulse.timer.domain.model.*
import java.util.UUID

@Composable
fun PresetsScreen(
    viewModel: TimerViewModel,
    onPresetSelected: () -> Unit,
    modifier: Modifier = Modifier
) {
    val presets by viewModel.presets.collectAsStateWithLifecycle()
    val activeState by viewModel.timerState.collectAsStateWithLifecycle()
    var editingTarget by remember { mutableStateOf<TimerPreset?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("計時預設集", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(
                    "共 \${presets.size} 組 · 點擊卡片即可一鍵切換",
                    color = Color(0xFF64748B),
                    fontSize = 12.sp
                )
            }
            FilledTonalButton(onClick = { showCreateDialog = true }) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text("新增")
            }
        }

        Spacer(Modifier.height(12.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 16.dp)
        ) {
            items(presets, key = { it.id }) { preset ->
                val isActive = preset.id == activeState.preset.id
                ElevatedCard(
                    onClick = {
                        viewModel.selectPreset(preset)
                        onPresetSelected()
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.elevatedCardColors(
                        containerColor = if (isActive) Color(0xFFEFF6FF) else MaterialTheme.colorScheme.surface
                    )
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(preset.name, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                if (isActive) {
                                    Spacer(Modifier.width(8.dp))
                                    Text("使用中", color = Color(0xFF1D4ED8), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                            Spacer(Modifier.height(4.dp))
                            val cycleText = when (preset.cycleLimitMode) {
                                CycleLimitMode.FIXED_COUNT -> "\${preset.maxCycles} 循環"
                                CycleLimitMode.INFINITE -> "無限循環"
                                CycleLimitMode.TIME_WINDOW -> "%02d:%02d–%02d:%02d".format(
                                    preset.activeTimeWindow.startHour,
                                    preset.activeTimeWindow.startMinute,
                                    preset.activeTimeWindow.endHour,
                                    preset.activeTimeWindow.endMinute
                                )
                            }
                            Text(
                                text = "工作 \${formatSec(preset.workDurationSec)} · 休息 \${formatSec(preset.restDurationSec)} · \$cycleText",
                                color = Color(0xFF475569),
                                fontSize = 12.sp
                            )
                        }

                        Row {
                            IconButton(onClick = { editingTarget = preset }) {
                                Icon(Icons.Filled.Edit, contentDescription = "編輯預設集")
                            }
                            IconButton(
                                onClick = { viewModel.deletePreset(preset.id) },
                                enabled = presets.size > 1
                            ) {
                                Icon(Icons.Filled.Delete, contentDescription = "刪除預設集")
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        PresetEditorDialog(
            initial = TimerPreset(
                id = UUID.randomUUID().toString(),
                name = "",
                workDurationSec = 25 * 60,
                restDurationSec = 5 * 60
            ),
            isNew = true,
            onDismiss = { showCreateDialog = false },
            onSave = {
                viewModel.savePreset(it)
                showCreateDialog = false
            }
        )
    }

    editingTarget?.let { target ->
        PresetEditorDialog(
            initial = target,
            isNew = false,
            onDismiss = { editingTarget = null },
            onSave = {
                viewModel.savePreset(it)
                editingTarget = null
            }
        )
    }
}

@Composable
private fun PresetEditorDialog(
    initial: TimerPreset,
    isNew: Boolean,
    onDismiss: () -> Unit,
    onSave: (TimerPreset) -> Unit
) {
    var name by remember(initial) { mutableStateOf(initial.name) }
    var workDurationSec by remember(initial) { mutableIntStateOf(initial.workDurationSec) }
    var restDurationSec by remember(initial) { mutableIntStateOf(initial.restDurationSec) }
    var cycleMode by remember(initial) { mutableStateOf(initial.cycleLimitMode) }
    var maxCycles by remember(initial) { mutableIntStateOf(initial.maxCycles) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (isNew) "新增計時預設集" else "編輯計時預設集", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it; errorMsg = null },
                    label = { Text("預設集名稱") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                DurationStepperRow(
                    title = "工作時長（\${formatSec(workDurationSec)}）",
                    totalSeconds = workDurationSec,
                    onTotalSecondsChange = { workDurationSec = it }
                )

                DurationStepperRow(
                    title = "休息時長（\${formatSec(restDurationSec)}）",
                    totalSeconds = restDurationSec,
                    onTotalSecondsChange = { restDurationSec = it }
                )

                Text("循環模式", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(
                        selected = cycleMode == CycleLimitMode.FIXED_COUNT,
                        onClick = { cycleMode = CycleLimitMode.FIXED_COUNT },
                        label = { Text("固定次數", fontSize = 12.sp) }
                    )
                    FilterChip(
                        selected = cycleMode == CycleLimitMode.INFINITE,
                        onClick = { cycleMode = CycleLimitMode.INFINITE },
                        label = { Text("無限", fontSize = 12.sp) }
                    )
                    FilterChip(
                        selected = cycleMode == CycleLimitMode.TIME_WINDOW,
                        onClick = { cycleMode = CycleLimitMode.TIME_WINDOW },
                        label = { Text("時段", fontSize = 12.sp) }
                    )
                }

                if (cycleMode == CycleLimitMode.FIXED_COUNT) {
                    IntStepperRow(
                        label = "循環上限",
                        value = maxCycles,
                        min = 1,
                        max = 99,
                        unit = "次",
                        onChange = { maxCycles = it }
                    )
                }

                errorMsg?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val trimmed = name.trim()
                    when {
                        trimmed.isEmpty() -> errorMsg = "請輸入預設集名稱"
                        workDurationSec < 3 -> errorMsg = "工作時長至少須 3 秒"
                        restDurationSec < 3 -> errorMsg = "休息時長至少須 3 秒"
                        else -> onSave(
                            initial.copy(
                                name = trimmed,
                                workDurationSec = workDurationSec,
                                restDurationSec = restDurationSec,
                                cycleLimitMode = cycleMode,
                                maxCycles = maxCycles
                            )
                        )
                    }
                }
            ) {
                Text("儲存")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("取消") }
        }
    )
}
`,
  },
  {
    id: 'rules-alerts-screen',
    stepNumber: 9,
    category: 'Jetpack Compose 介面',
    fileName: 'RulesAndAlertsScreen.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/ui/RulesAndAlertsScreen.kt',
    language: 'kotlin',
    summary: '完整的規則與獨立提醒設定頁：支援調整工作／休息時長、切換模式、循環上限／生效時段、重置行為，以及工作結束／休息結束各自獨立的音效、響鈴秒數、震動次數與鎖屏亮屏設定。',
    keyHighlights: [
      '所有設定即時寫入 DataStore 並同步至目前預設集，無需手動存檔',
      '工作結束與休息結束分頁各自設定提示音、響鈴時長（1–15 秒）、震動次數（1–10 次）與亮屏開關',
      '點擊音效種類或「立即試播提醒效果」可直接於實機試聽音效與震動波形',
    ],
    code: `package com.cyclepulse.timer.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.cyclepulse.timer.data.TimerViewModel
import com.cyclepulse.timer.domain.model.*
import kotlin.math.roundToInt

@Composable
fun RulesAndAlertsScreen(
    viewModel: TimerViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.timerState.collectAsStateWithLifecycle()
    val preset = state.preset
    var alertTarget by remember { mutableStateOf(TimerPhase.WORK) }
    val currentAlert = if (alertTarget == TimerPhase.WORK) preset.workEndAlert else preset.restEndAlert

    fun updateAlert(transform: (PhaseAlertConfig) -> PhaseAlertConfig) {
        val updated = if (alertTarget == TimerPhase.WORK) {
            preset.copy(workEndAlert = transform(preset.workEndAlert))
        } else {
            preset.copy(restEndAlert = transform(preset.restEndAlert))
        }
        viewModel.updateActivePreset(updated)
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column {
            Text("規則與提醒設定", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text(
                text = "目前作用中預設集：\${preset.name}",
                color = Color(0xFF2563EB),
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium
            )
        }

        // 01. Work & Rest Durations
        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("01. 工作與休息時長", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                DurationStepperRow(
                    title = "工作時長（\${formatSec(preset.workDurationSec)}）",
                    totalSeconds = preset.workDurationSec,
                    onTotalSecondsChange = { total ->
                        viewModel.updateActivePreset(preset.copy(workDurationSec = total))
                    }
                )
                HorizontalDivider()
                DurationStepperRow(
                    title = "休息時長（\${formatSec(preset.restDurationSec)}）",
                    totalSeconds = preset.restDurationSec,
                    onTotalSecondsChange = { total ->
                        viewModel.updateActivePreset(preset.copy(restDurationSec = total))
                    }
                )
            }
        }

        // 02. Transition Mode
        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("02. 階段結束切換模式", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                TransitionModeRow(
                    label = "工作結束時",
                    mode = preset.workTransitionMode,
                    onChange = { viewModel.updateActivePreset(preset.copy(workTransitionMode = it)) }
                )
                TransitionModeRow(
                    label = "休息結束時",
                    mode = preset.restTransitionMode,
                    onChange = { viewModel.updateActivePreset(preset.copy(restTransitionMode = it)) }
                )
            }
        }

        // 03. Cycle Limit & Active Window + Reset Behavior
        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("03. 循環上限、生效時段與重置行為", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = preset.cycleLimitMode == CycleLimitMode.FIXED_COUNT,
                        onClick = { viewModel.updateActivePreset(preset.copy(cycleLimitMode = CycleLimitMode.FIXED_COUNT)) },
                        label = { Text("固定次數") }
                    )
                    FilterChip(
                        selected = preset.cycleLimitMode == CycleLimitMode.INFINITE,
                        onClick = { viewModel.updateActivePreset(preset.copy(cycleLimitMode = CycleLimitMode.INFINITE)) },
                        label = { Text("無限循環") }
                    )
                    FilterChip(
                        selected = preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW,
                        onClick = { viewModel.updateActivePreset(preset.copy(cycleLimitMode = CycleLimitMode.TIME_WINDOW)) },
                        label = { Text("生效時段") }
                    )
                }

                if (preset.cycleLimitMode == CycleLimitMode.FIXED_COUNT) {
                    IntStepperRow(
                        label = "循環次數上限",
                        value = preset.maxCycles,
                        min = 1,
                        max = 99,
                        unit = "輪",
                        onChange = { viewModel.updateActivePreset(preset.copy(maxCycles = it)) }
                    )
                }

                if (preset.cycleLimitMode == CycleLimitMode.TIME_WINDOW) {
                    val w = preset.activeTimeWindow
                    val startHalf = (w.startHour * 2 + if (w.startMinute >= 30) 1 else 0).coerceIn(0, 47)
                    val endHalf = (w.endHour * 2 + if (w.endMinute >= 30) 1 else 0).coerceIn(0, 47)

                    CompactStepperRow(
                        label = "開始時間",
                        valueText = "%02d:%02d".format(startHalf / 2, (startHalf % 2) * 30),
                        canDecrement = startHalf > 0,
                        canIncrement = startHalf < 47,
                        onDecrement = {
                            val next = (startHalf - 1).coerceAtLeast(0)
                            viewModel.updateActivePreset(
                                preset.copy(
                                    activeTimeWindow = w.copy(
                                        startHour = next / 2,
                                        startMinute = (next % 2) * 30
                                    )
                                )
                            )
                        },
                        onIncrement = {
                            val next = (startHalf + 1).coerceAtMost(47)
                            viewModel.updateActivePreset(
                                preset.copy(
                                    activeTimeWindow = w.copy(
                                        startHour = next / 2,
                                        startMinute = (next % 2) * 30
                                    )
                                )
                            )
                        }
                    )
                    CompactStepperRow(
                        label = "結束時間",
                        valueText = "%02d:%02d".format(endHalf / 2, (endHalf % 2) * 30),
                        canDecrement = endHalf > 0,
                        canIncrement = endHalf < 47,
                        onDecrement = {
                            val next = (endHalf - 1).coerceAtLeast(0)
                            viewModel.updateActivePreset(
                                preset.copy(
                                    activeTimeWindow = w.copy(
                                        endHour = next / 2,
                                        endMinute = (next % 2) * 30
                                    )
                                )
                            )
                        },
                        onIncrement = {
                            val next = (endHalf + 1).coerceAtMost(47)
                            viewModel.updateActivePreset(
                                preset.copy(
                                    activeTimeWindow = w.copy(
                                        endHour = next / 2,
                                        endMinute = (next % 2) * 30
                                    )
                                )
                            )
                        }
                    )
                }

                HorizontalDivider()
                Text("重置按鈕預設行為", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = preset.resetBehavior == ResetBehavior.RESET_CURRENT_PHASE,
                        onClick = { viewModel.updateActivePreset(preset.copy(resetBehavior = ResetBehavior.RESET_CURRENT_PHASE)) },
                        label = { Text("重置目前階段") }
                    )
                    FilterChip(
                        selected = preset.resetBehavior == ResetBehavior.RESET_ENTIRE_CYCLE,
                        onClick = { viewModel.updateActivePreset(preset.copy(resetBehavior = ResetBehavior.RESET_ENTIRE_CYCLE)) },
                        label = { Text("重置整個循環") }
                    )
                }

                HorizontalDivider()
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text("通知列顯示背景倒數", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Text(
                            "關閉後不常駐於手機通知列，仍會以精準鬧鐘喚醒提醒；開啟時暫停或滑掉／點「關閉」即可清除背景通知。",
                            color = Color(0xFF64748B),
                            fontSize = 12.sp
                        )
                    }
                    Switch(
                        checked = preset.showOngoingNotification,
                        onCheckedChange = { checked ->
                            viewModel.updateActivePreset(preset.copy(showOngoingNotification = checked))
                        }
                    )
                }
            }
        }

        // 04. Independent Work-End / Rest-End Alert Settings
        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("04. 獨立提醒設定（工作結束 / 休息結束分開）", fontWeight = FontWeight.Bold, fontSize = 15.sp)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = alertTarget == TimerPhase.WORK,
                        onClick = { alertTarget = TimerPhase.WORK },
                        label = { Text("工作結束提醒") }
                    )
                    FilterChip(
                        selected = alertTarget == TimerPhase.REST,
                        onClick = { alertTarget = TimerPhase.REST },
                        label = { Text("休息結束提醒") }
                    )
                }

                // Sound Toggle + Type + Ring Duration
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("啟用提示音", fontWeight = FontWeight.Medium)
                    Switch(
                        checked = currentAlert.soundEnabled,
                        onCheckedChange = { checked -> updateAlert { it.copy(soundEnabled = checked) } }
                    )
                }

                if (currentAlert.soundEnabled) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val soundLabels = listOf(
                            AlertSoundType.BELL to "鐘聲",
                            AlertSoundType.PULSE to "脈衝",
                            AlertSoundType.CHIME to "和弦",
                            AlertSoundType.BEEP to "提示"
                        )
                        soundLabels.forEach { (type, label) ->
                            FilterChip(
                                selected = currentAlert.soundType == type,
                                onClick = {
                                    updateAlert { it.copy(soundType = type) }
                                    viewModel.previewSound(type)
                                },
                                label = { Text(label, fontSize = 12.sp) }
                            )
                        }
                    }

                    Text("響鈴時長：\${currentAlert.ringDurationSec} 秒", fontSize = 13.sp)
                    Slider(
                        value = currentAlert.ringDurationSec.toFloat(),
                        onValueChange = { v -> updateAlert { it.copy(ringDurationSec = v.roundToInt().coerceIn(1, 15)) } },
                        valueRange = 1f..15f,
                        steps = 13
                    )
                }

                HorizontalDivider()

                // Vibration Toggle + Count
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("啟用震動提醒", fontWeight = FontWeight.Medium)
                    Switch(
                        checked = currentAlert.vibrationEnabled,
                        onCheckedChange = { checked -> updateAlert { it.copy(vibrationEnabled = checked) } }
                    )
                }

                if (currentAlert.vibrationEnabled) {
                    Text("震動次數：\${currentAlert.vibrationCount} 次", fontSize = 13.sp)
                    Slider(
                        value = currentAlert.vibrationCount.toFloat(),
                        onValueChange = { v -> updateAlert { it.copy(vibrationCount = v.roundToInt().coerceIn(1, 10)) } },
                        valueRange = 1f..10f,
                        steps = 8
                    )
                }

                HorizontalDivider()

                // Wake Screen Toggle
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("鎖屏狀態亮屏顯示", fontWeight = FontWeight.Medium)
                        Text(
                            "螢幕關閉時喚醒亮屏並彈出全螢幕提醒頁",
                            color = Color(0xFF64748B),
                            fontSize = 12.sp
                        )
                    }
                    Switch(
                        checked = currentAlert.wakeScreenEnabled,
                        onCheckedChange = { checked -> updateAlert { it.copy(wakeScreenEnabled = checked) } }
                    )
                }

                OutlinedButton(
                    onClick = { viewModel.previewAlert(currentAlert) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("立即試播目前提醒效果")
                }
            }
        }

        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun TransitionModeRow(
    label: String,
    mode: TransitionMode,
    onChange: (TransitionMode) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = mode == TransitionMode.WAIT_CONFIRM,
                onClick = { onChange(TransitionMode.WAIT_CONFIRM) },
                label = { Text("手動確認切換", fontSize = 12.sp) }
            )
            FilterChip(
                selected = mode == TransitionMode.AUTO_NEXT,
                onClick = { onChange(TransitionMode.AUTO_NEXT) },
                label = { Text("自動切換下階段", fontSize = 12.sp) }
            )
        }
    }
}

@Composable
internal fun DurationStepperRow(
    title: String,
    totalSeconds: Int,
    onTotalSecondsChange: (Int) -> Unit
) {
    val safeTotal = totalSeconds.coerceIn(3, 24 * 3600)
    val halfHours = safeTotal / 1800
    val remMinutes = (safeTotal % 1800) / 60
    val remSeconds = safeTotal % 60
    val halfHourText = if (halfHours % 2 == 0) {
        "\${halfHours / 2} 小時"
    } else {
        "\${halfHours / 2}.5 小時"
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        CompactStepperRow(
            label = "小時（0.5h）",
            valueText = halfHourText,
            canDecrement = halfHours > 0,
            canIncrement = safeTotal + 1800 <= 24 * 3600,
            onDecrement = { onTotalSecondsChange((safeTotal - 1800).coerceAtLeast(3)) },
            onIncrement = { onTotalSecondsChange((safeTotal + 1800).coerceAtMost(24 * 3600)) }
        )
        CompactStepperRow(
            label = "分鐘",
            valueText = "\$remMinutes 分",
            canDecrement = safeTotal > 3,
            canIncrement = safeTotal + 60 <= 24 * 3600,
            onDecrement = { onTotalSecondsChange((safeTotal - 60).coerceAtLeast(3)) },
            onIncrement = { onTotalSecondsChange((safeTotal + 60).coerceAtMost(24 * 3600)) }
        )
        CompactStepperRow(
            label = "秒數",
            valueText = "\$remSeconds 秒",
            canDecrement = safeTotal > 3,
            canIncrement = safeTotal + 1 <= 24 * 3600,
            onDecrement = { onTotalSecondsChange((safeTotal - 1).coerceAtLeast(3)) },
            onIncrement = { onTotalSecondsChange((safeTotal + 1).coerceAtMost(24 * 3600)) }
        )
    }
}

@Composable
internal fun IntStepperRow(
    label: String,
    value: Int,
    min: Int,
    max: Int,
    unit: String,
    onChange: (Int) -> Unit
) {
    CompactStepperRow(
        label = label,
        valueText = "\$value \$unit",
        canDecrement = value > min,
        canIncrement = value < max,
        onDecrement = { onChange((value - 1).coerceAtLeast(min)) },
        onIncrement = { onChange((value + 1).coerceAtMost(max)) }
    )
}

@Composable
internal fun CompactStepperRow(
    label: String,
    valueText: String,
    canDecrement: Boolean,
    canIncrement: Boolean,
    onDecrement: () -> Unit,
    onIncrement: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            fontSize = 13.sp,
            color = Color(0xFF475569),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).padding(end = 8.dp)
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedIconButton(
                onClick = onDecrement,
                enabled = canDecrement,
                modifier = Modifier.size(38.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Remove,
                    contentDescription = "減少 \$label",
                    modifier = Modifier.size(18.dp)
                )
            }

            Text(
                text = valueText,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                textAlign = TextAlign.Center,
                maxLines = 1,
                softWrap = false,
                modifier = Modifier.widthIn(min = 78.dp)
            )

            OutlinedIconButton(
                onClick = onIncrement,
                enabled = canIncrement,
                modifier = Modifier.size(38.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Add,
                    contentDescription = "增加 \$label",
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
`,
  },
  {
    id: 'permission-guide-screen',
    stepNumber: 10,
    category: 'Jetpack Compose 介面',
    fileName: 'PermissionGuideScreen.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/ui/PermissionGuideScreen.kt',
    language: 'kotlin',
    summary: '系統權限檢查與引導頁：於 onResume 即時偵測 4 項關鍵背景與鎖屏權限狀態，並一鍵安全跳轉對應的 Android 系統設定畫面。',
    keyHighlights: [
      '涵蓋通知權限、精準鬧鐘、鎖屏全螢幕顯示（Android 14+）、電池最佳化排除',
      '利用 LifecycleEventEffect(ON_RESUME) 在使用者從系統設定返回時自動刷新狀態',
      '所有 Intent 跳轉皆加上 runCatching 與應用程式資訊頁降級，避免各品牌 ROM 閃退',
    ],
    code: `package com.cyclepulse.timer.ui

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect

data class PermissionStatusItem(
    val title: String,
    val description: String,
    val granted: Boolean,
    val onRequest: () -> Unit
)

@Composable
fun PermissionGuideScreen(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var items by remember { mutableStateOf(inspectPermissions(context)) }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        items = inspectPermissions(context)
    }

    val grantedCount = items.count { it.granted }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Text("系統權限檢查與引導", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(4.dp))
        Text(
            text = "已開啟 \$grantedCount / \${items.size} · 確認背景計時與鎖屏喚醒權限完整就緒",
            color = if (grantedCount == items.size) Color(0xFF059669) else Color(0xFFD97706),
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium
        )
        Spacer(Modifier.height(12.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            contentPadding = PaddingValues(bottom = 16.dp)
        ) {
            items(items) { item ->
                ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(item.title, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Text(item.description, style = MaterialTheme.typography.bodySmall, color = Color(0xFF475569))
                        Spacer(Modifier.height(12.dp))
                        if (item.granted) {
                            Text("已開啟", color = Color(0xFF059669), fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        } else {
                            Button(onClick = item.onRequest) { Text("前往系統設定開啟") }
                        }
                    }
                }
            }
        }
    }
}

private fun safeLaunchSettings(context: Context, intent: Intent) {
    runCatching { context.startActivity(intent) }.onFailure {
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:\${context.packageName}")
        }
        runCatching { context.startActivity(fallback) }
    }
}

private fun inspectPermissions(context: Context): List<PermissionStatusItem> {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    val notifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    } else true

    val exactAlarmGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        alarmManager.canScheduleExactAlarms()
    } else true

    val fullScreenGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        notificationManager.canUseFullScreenIntent()
    } else true

    val batteryIgnored = powerManager.isIgnoringBatteryOptimizations(context.packageName)

    return listOf(
        PermissionStatusItem(
            title = "1. 通知權限 (POST_NOTIFICATIONS)",
            description = "顯示 Foreground Service 常駐計時與階段結束提醒。",
            granted = notifGranted,
            onRequest = {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                }
                safeLaunchSettings(context, intent)
            }
        ),
        PermissionStatusItem(
            title = "2. 精準鬧鐘 (SCHEDULE_EXACT_ALARM)",
            description = "確保 Doze 深度待機時仍準點喚醒服務。",
            granted = exactAlarmGranted,
            onRequest = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                        data = Uri.parse("package:\${context.packageName}")
                    }
                    safeLaunchSettings(context, intent)
                }
            }
        ),
        PermissionStatusItem(
            title = "3. 鎖屏全螢幕提醒 (USE_FULL_SCREEN_INTENT)",
            description = "螢幕關閉時自動亮屏並顯示手動確認介面。",
            granted = fullScreenGranted,
            onRequest = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                        data = Uri.parse("package:\${context.packageName}")
                    }
                    safeLaunchSettings(context, intent)
                }
            }
        ),
        PermissionStatusItem(
            title = "4. 排除電池最佳化 (IGNORE_BATTERY_OPTIMIZATIONS)",
            description = "避免手機休眠或廠商省電策略殺掉背景服務。",
            granted = batteryIgnored,
            onRequest = {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:\${context.packageName}")
                }
                safeLaunchSettings(context, intent)
            }
        )
    )
}
`,
  },
  {
    id: 'main-activity',
    stepNumber: 11,
    category: 'Jetpack Compose 介面',
    fileName: 'MainActivity.kt',
    relativePath: 'app/src/main/java/com/cyclepulse/timer/MainActivity.kt',
    language: 'kotlin',
    summary: '應用程式主入口：建立底部四分頁導覽列（計時／預設集／提醒／權限），整合所有畫面與跨旋轉存活的 TimerViewModel。',
    keyHighlights: [
      'Material 3 NavigationBar 固定於螢幕底部，涵蓋計時、預設集、提醒設定與系統權限四大功能',
      '透過 ViewModelProvider + TimerViewModelFactory 確保旋轉螢幕不重建 ViewModel',
      '於預設集點擊套用後自動切回主計時頁，操作流暢直覺',
    ],
    code: `package com.cyclepulse.timer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ViewList
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.ViewModelProvider
import com.cyclepulse.timer.data.TimerViewModel
import com.cyclepulse.timer.data.TimerViewModelFactory
import com.cyclepulse.timer.ui.PermissionGuideScreen
import com.cyclepulse.timer.ui.PresetsScreen
import com.cyclepulse.timer.ui.RulesAndAlertsScreen
import com.cyclepulse.timer.ui.TimerScreen

private enum class AppTab(val label: String) {
    TIMER("計時"),
    PRESETS("預設集"),
    RULES("提醒"),
    PERMISSIONS("權限")
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val viewModel = ViewModelProvider(
            this,
            TimerViewModelFactory(applicationContext)
        )[TimerViewModel::class.java]

        setContent {
            MaterialTheme {
                var selectedTab by remember { mutableStateOf(AppTab.TIMER) }

                Scaffold(
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(
                                selected = selectedTab == AppTab.TIMER,
                                onClick = { selectedTab = AppTab.TIMER },
                                icon = { Icon(Icons.Filled.Timer, contentDescription = "計時") },
                                label = { Text(AppTab.TIMER.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.PRESETS,
                                onClick = { selectedTab = AppTab.PRESETS },
                                icon = { Icon(Icons.Filled.ViewList, contentDescription = "預設集") },
                                label = { Text(AppTab.PRESETS.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.RULES,
                                onClick = { selectedTab = AppTab.RULES },
                                icon = { Icon(Icons.Filled.Tune, contentDescription = "提醒") },
                                label = { Text(AppTab.RULES.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.PERMISSIONS,
                                onClick = { selectedTab = AppTab.PERMISSIONS },
                                icon = { Icon(Icons.Filled.Security, contentDescription = "權限") },
                                label = { Text(AppTab.PERMISSIONS.label) }
                            )
                        }
                    }
                ) { innerPadding ->
                    when (selectedTab) {
                        AppTab.TIMER -> TimerScreen(
                            viewModel = viewModel,
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.PRESETS -> PresetsScreen(
                            viewModel = viewModel,
                            onPresetSelected = { selectedTab = AppTab.TIMER },
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.RULES -> RulesAndAlertsScreen(
                            viewModel = viewModel,
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.PERMISSIONS -> PermissionGuideScreen(
                            modifier = Modifier.padding(innerPadding)
                        )
                    }
                }
            }
        }
    }
}
`,
  },
  {
    id: 'manifest-and-gradle',
    stepNumber: 12,
    category: '專案組態與 Manifest',
    fileName: 'AndroidManifest.xml',
    relativePath: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    summary: '完整宣告 Foreground Service、精準鬧鐘、鎖屏亮屏、震動、WakeLock 與電池最佳化排除權限，並正確註冊 Service 與 LockScreenAlertActivity。',
    keyHighlights: [
      '宣告 FOREGROUND_SERVICE_SPECIAL_USE 與 Android 14 對應 property 說明',
      'LockScreenAlertActivity 設定 showWhenLocked="true" 與 turnScreenOn="true"',
      '可直接搭配 Gradle 8.10.2 / Kotlin 2.1.0 打包 Debug 與 Release APK',
    ],
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- 前景服務與背景精準喚醒 -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />

    <!-- 鎖屏亮屏提醒與震動 -->
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="CyclePulse 循環計時器"
        android:supportsRtl="true"
        android:theme="@style/Theme.CyclePulse">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- 鎖屏狀態下亮屏覆蓋顯示的提醒頁 -->
        <activity
            android:name=".alert.LockScreenAlertActivity"
            android:exported="false"
            android:excludeFromRecents="true"
            android:launchMode="singleInstance"
            android:showWhenLocked="true"
            android:turnScreenOn="true" />

        <service
            android:name=".service.TimerForegroundService"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="User-initiated cyclic work/rest timer requiring exact background countdown" />
        </service>

        <receiver
            android:name=".service.PhaseEndAlarmReceiver"
            android:exported="false" />
    </application>
</manifest>
`,
  },
  {
    id: 'root-build-gradle',
    stepNumber: 13,
    category: '專案組態與 Manifest',
    fileName: 'build.gradle.kts (Root)',
    relativePath: 'build.gradle.kts',
    language: 'gradle',
    summary: '根目錄 Gradle 外掛版本宣告（AGP 8.8.0 + Kotlin 2.1.0 + Compose / Serialization 外掛），與 settings.gradle.kts 及 gradle-wrapper.properties 版本對齊。',
    keyHighlights: [
      '鎖定 Android Gradle Plugin 8.8.0 與 Kotlin 2.1.0 相容版本',
      '搭配 Gradle 8.10.2 與 JDK 17，直接由 Android Studio 同步並建置 app-debug.apk',
      '匯出 ZIP 已同步內附 settings.gradle.kts、gradle.properties、gradle-wrapper.properties 與音效／主題資源檔',
    ],
    code: `plugins {
    id("com.android.application") version "8.8.0" apply false
    id("org.jetbrains.kotlin.android") version "2.1.0" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.0" apply false
    id("org.jetbrains.kotlin.plugin.serialization") version "2.1.0" apply false
}
`,
  },
  {
    id: 'build-gradle',
    stepNumber: 14,
    category: '專案組態與 Manifest',
    fileName: 'app/build.gradle.kts',
    relativePath: 'app/build.gradle.kts',
    language: 'gradle',
    summary: 'App 模組 Gradle 建置設定檔（compileSdk 35 / minSdk 26），包含 Core KTX、Jetpack Compose BOM、Material 3、Material Icons Extended、DataStore 與 Serialization。',
    keyHighlights: [
      'minSdk 26（Android 8.0+）原生支援 NotificationChannel 與 VibrationEffect',
      'targetSdk 35（Android 15）完整相容最新 Foreground Service 與鎖屏權限規範',
      '納入 material-icons-extended 支援底部四分頁導覽列與設定介面圖示',
    ],
    code: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    namespace = "com.cyclepulse.timer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.cyclepulse.timer"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.datastore:datastore-preferences:1.1.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    testImplementation("junit:junit:4.13.2")
}
`,
  },
];


