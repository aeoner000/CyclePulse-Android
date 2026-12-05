package com.cyclepulse.timer.alert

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
