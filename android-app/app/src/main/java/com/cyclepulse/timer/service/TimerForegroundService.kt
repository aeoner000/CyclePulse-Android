package com.cyclepulse.timer.service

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
            .setContentTitle("${state.preset.name} · $phaseLabel (第 ${state.currentCycle} 輪)")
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
