package com.cyclepulse.timer.data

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
