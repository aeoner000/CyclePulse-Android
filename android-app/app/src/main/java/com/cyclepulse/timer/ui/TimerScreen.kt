package com.cyclepulse.timer.ui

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
                        CycleLimitMode.FIXED_COUNT -> "第 ${state.currentCycle} / ${state.preset.maxCycles} 循環"
                        CycleLimitMode.INFINITE -> "第 ${state.currentCycle} 循環 · 無限"
                        CycleLimitMode.TIME_WINDOW -> {
                            val w = state.preset.activeTimeWindow
                            "第 ${state.currentCycle} 循環 · %02d:%02d–%02d:%02d".format(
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
                text = "工作 ${formatSec(state.preset.workDurationSec)} · 休息 ${formatSec(state.preset.restDurationSec)} · $transitionSummary",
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
