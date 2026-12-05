package com.cyclepulse.timer.ui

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
                    "共 ${presets.size} 組 · 點擊卡片即可一鍵切換",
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
                                CycleLimitMode.FIXED_COUNT -> "${preset.maxCycles} 循環"
                                CycleLimitMode.INFINITE -> "無限循環"
                                CycleLimitMode.TIME_WINDOW -> "%02d:%02d–%02d:%02d".format(
                                    preset.activeTimeWindow.startHour,
                                    preset.activeTimeWindow.startMinute,
                                    preset.activeTimeWindow.endHour,
                                    preset.activeTimeWindow.endMinute
                                )
                            }
                            Text(
                                text = "工作 ${formatSec(preset.workDurationSec)} · 休息 ${formatSec(preset.restDurationSec)} · $cycleText",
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
    var workMin by remember(initial) { mutableIntStateOf(initial.workDurationSec / 60) }
    var workSec by remember(initial) { mutableIntStateOf(initial.workDurationSec % 60) }
    var restMin by remember(initial) { mutableIntStateOf(initial.restDurationSec / 60) }
    var restSec by remember(initial) { mutableIntStateOf(initial.restDurationSec % 60) }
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
                    title = "工作時長",
                    minutes = workMin,
                    seconds = workSec,
                    onMinutesChange = { workMin = it },
                    onSecondsChange = { workSec = it }
                )

                DurationStepperRow(
                    title = "休息時長",
                    minutes = restMin,
                    seconds = restSec,
                    onMinutesChange = { restMin = it },
                    onSecondsChange = { restSec = it }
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
                        label = "循環次數上限",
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
                    val totalWork = workMin * 60 + workSec
                    val totalRest = restMin * 60 + restSec
                    when {
                        trimmed.isEmpty() -> errorMsg = "請輸入預設集名稱"
                        totalWork < 3 -> errorMsg = "工作時長至少須 3 秒"
                        totalRest < 3 -> errorMsg = "休息時長至少須 3 秒"
                        else -> onSave(
                            initial.copy(
                                name = trimmed,
                                workDurationSec = totalWork,
                                restDurationSec = totalRest,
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
