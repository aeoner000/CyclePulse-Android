package com.cyclepulse.timer.ui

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
                text = "目前作用中預設集：${preset.name}",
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
                    title = "工作時長（${formatSec(preset.workDurationSec)}）",
                    totalSeconds = preset.workDurationSec,
                    onTotalSecondsChange = { total ->
                        viewModel.updateActivePreset(preset.copy(workDurationSec = total))
                    }
                )
                HorizontalDivider()
                DurationStepperRow(
                    title = "休息時長（${formatSec(preset.restDurationSec)}）",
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

                    Text("響鈴時長：${currentAlert.ringDurationSec} 秒", fontSize = 13.sp)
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
                    Text("震動次數：${currentAlert.vibrationCount} 次", fontSize = 13.sp)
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
        "${halfHours / 2} 小時"
    } else {
        "${halfHours / 2}.5 小時"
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
            valueText = "$remMinutes 分",
            canDecrement = safeTotal > 3,
            canIncrement = safeTotal + 60 <= 24 * 3600,
            onDecrement = { onTotalSecondsChange((safeTotal - 60).coerceAtLeast(3)) },
            onIncrement = { onTotalSecondsChange((safeTotal + 60).coerceAtMost(24 * 3600)) }
        )
        CompactStepperRow(
            label = "秒數",
            valueText = "$remSeconds 秒",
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
        valueText = "$value $unit",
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
                    contentDescription = "減少 $label",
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
                    contentDescription = "增加 $label",
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
