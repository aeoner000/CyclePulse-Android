package com.cyclepulse.timer.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.VolumeUp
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
                    minutes = preset.workDurationSec / 60,
                    seconds = preset.workDurationSec % 60,
                    onMinutesChange = { m ->
                        val total = (m * 60 + (preset.workDurationSec % 60)).coerceAtLeast(3)
                        viewModel.updateActivePreset(preset.copy(workDurationSec = total))
                    },
                    onSecondsChange = { s ->
                        val total = ((preset.workDurationSec / 60) * 60 + s).coerceAtLeast(3)
                        viewModel.updateActivePreset(preset.copy(workDurationSec = total))
                    }
                )
                HorizontalDivider()
                DurationStepperRow(
                    title = "休息時長（${formatSec(preset.restDurationSec)}）",
                    minutes = preset.restDurationSec / 60,
                    seconds = preset.restDurationSec % 60,
                    onMinutesChange = { m ->
                        val total = (m * 60 + (preset.restDurationSec % 60)).coerceAtLeast(3)
                        viewModel.updateActivePreset(preset.copy(restDurationSec = total))
                    },
                    onSecondsChange = { s ->
                        val total = ((preset.restDurationSec / 60) * 60 + s).coerceAtLeast(3)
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
                    IntStepperRow(
                        label = "開始時間（時）",
                        value = w.startHour,
                        min = 0,
                        max = 23,
                        unit = "時",
                        onChange = {
                            viewModel.updateActivePreset(
                                preset.copy(activeTimeWindow = w.copy(startHour = it))
                            )
                        }
                    )
                    IntStepperRow(
                        label = "結束時間（時）",
                        value = w.endHour,
                        min = 0,
                        max = 23,
                        unit = "時",
                        onChange = {
                            viewModel.updateActivePreset(
                                preset.copy(activeTimeWindow = w.copy(endHour = it))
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
    minutes: Int,
    seconds: Int,
    onMinutesChange: (Int) -> Unit,
    onSecondsChange: (Int) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        IntStepperRow(
            label = "分鐘",
            value = minutes,
            min = 0,
            max = 180,
            unit = "分",
            onChange = onMinutesChange
        )
        IntStepperRow(
            label = "秒數",
            value = seconds,
            min = 0,
            max = 59,
            unit = "秒",
            onChange = onSecondsChange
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
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, fontSize = 13.sp, color = Color(0xFF475569))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            OutlinedButton(
                onClick = { onChange((value - 5).coerceAtLeast(min)) },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                modifier = Modifier.height(34.dp)
            ) { Text("-5", fontSize = 12.sp) }

            OutlinedButton(
                onClick = { onChange((value - 1).coerceAtLeast(min)) },
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                modifier = Modifier.height(34.dp)
            ) { Text("-1", fontSize = 12.sp) }

            Text(
                text = "$value $unit",
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                modifier = Modifier.widthIn(min = 48.dp)
            )

            OutlinedButton(
                onClick = { onChange((value + 1).coerceAtMost(max)) },
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                modifier = Modifier.height(34.dp)
            ) { Text("+1", fontSize = 12.sp) }

            OutlinedButton(
                onClick = { onChange((value + 5).coerceAtMost(max)) },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                modifier = Modifier.height(34.dp)
            ) { Text("+5", fontSize = 12.sp) }
        }
    }
}
