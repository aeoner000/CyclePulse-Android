package com.cyclepulse.timer.service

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
