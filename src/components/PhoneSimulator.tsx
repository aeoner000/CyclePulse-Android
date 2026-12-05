import {
  Bell,
  CheckCircle2,
  ListChecks,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  Vibrate,
} from 'lucide-react';
import {
  AndroidPermissionItem,
  ResetBehavior,
  TimerPreset,
  TimerRuntimeState,
} from '../types/timer';
import { formatDuration } from '../logic/timerEngine';
import { SOUND_TYPE_LABELS } from '../data/seedPresets';

export type PhoneTab = 'timer' | 'presets' | 'alerts' | 'permissions';

interface PhoneSimulatorProps {
  activeTab: PhoneTab;
  onSelectTab: (tab: PhoneTab) => void;
  presets: TimerPreset[];
  activePreset: TimerPreset;
  runtime: TimerRuntimeState;
  permissions: AndroidPermissionItem[];
  isScreenLocked: boolean;
  isVibrating: boolean;
  onStartOrResume: () => void;
  onPause: () => void;
  onReset: (overrideBehavior?: ResetBehavior) => void;
  onConfirmNextPhase: () => void;
  onDismissAlert: () => void;
  onSelectPreset: (presetId: string) => void;
  onTogglePermission: (id: AndroidPermissionItem['id']) => void;
  onUnlockScreen: () => void;
  onOpenNewPresetModal: () => void;
}

export function PhoneSimulator({
  activeTab,
  onSelectTab,
  presets,
  activePreset,
  runtime,
  permissions,
  isScreenLocked,
  isVibrating,
  onStartOrResume,
  onPause,
  onReset,
  onConfirmNextPhase,
  onDismissAlert,
  onSelectPreset,
  onTogglePermission,
  onUnlockScreen,
  onOpenNewPresetModal,
}: PhoneSimulatorProps) {
  const isWork = runtime.phase === 'WORK';
  const progress =
    runtime.totalPhaseSec > 0
      ? Math.max(0, Math.min(1, runtime.remainingSec / runtime.totalPhaseSec))
      : 0;
  const ringRadius = 92;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference * (1 - progress);

  const grantedCount = permissions.filter((p) => p.granted).length;
  const showFullScreenWakeAlert =
    runtime.activeAlert !== null &&
    (runtime.activeAlert.requiresConfirmation || runtime.activeAlert.wokeFromLockScreen);

  const cycleSubtitle =
    activePreset.cycleLimitMode === 'FIXED_COUNT'
      ? `第 ${runtime.currentCycle} / ${activePreset.maxCycles} 循環`
      : activePreset.cycleLimitMode === 'INFINITE'
        ? `第 ${runtime.currentCycle} 循環 · 無限`
        : `第 ${runtime.currentCycle} 循環 · ${activePreset.activeTimeWindow.startTime}–${activePreset.activeTimeWindow.endTime}`;

  const statusText = (() => {
    switch (runtime.status) {
      case 'IDLE':
        return '待命就緒';
      case 'RUNNING':
        return isWork ? '前景服務計時中' : '休息倒數進行中';
      case 'PAUSED':
        return '已暫停';
      case 'WAITING_CONFIRM':
        return '等待手動確認下一階段';
      case 'COMPLETED':
        return '全部循環已完成';
      case 'OUTSIDE_WINDOW':
        return '非生效時段內（已暫停排程）';
    }
  })();

  return (
    <div
      data-testid="android-phone-frame"
      className={`relative mx-auto w-full max-w-[372px] rounded-[40px] bg-slate-950 p-3 shadow-xl border border-slate-800 transition-transform ${
        isVibrating ? 'animate-vibrate' : ''
      }`}
    >
      {/* Phone inner screen */}
      <div className="relative h-[628px] rounded-[30px] bg-[#F8FAFC] overflow-hidden flex flex-col border border-slate-800/60">
        {/* Android Status Bar */}
        <div
          className={`h-8 px-5 flex items-center justify-between text-[11px] font-mono tabular-nums shrink-0 ${
            isScreenLocked && !showFullScreenWakeAlert
              ? 'bg-slate-950 text-slate-400'
              : showFullScreenWakeAlert
                ? 'bg-slate-900 text-slate-300'
                : 'bg-white text-slate-600 border-b border-slate-100'
          }`}
        >
          <span>14:25</span>
          <div className="flex items-center gap-2 text-[10px]">
            <span>{runtime.status === 'RUNNING' ? 'FGS' : 'IDLE'}</span>
            <span>5G</span>
            <span>92%</span>
          </div>
        </div>

        {/* Simulated Lock Screen Standby Mode (Dark Black Screen) */}
        {isScreenLocked && !showFullScreenWakeAlert ? (
          <div
            data-testid="lock-screen-standby"
            className="flex-1 bg-slate-950 text-white flex flex-col items-center justify-between px-6 py-10"
          >
            <div className="text-center">
              <p className="text-xs text-slate-400 tracking-wide">Android 鎖屏休眠模擬中</p>
              <p className="mt-3 font-mono tabular-nums text-5xl font-semibold tracking-tight text-slate-100">
                14:25
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Foreground Service + ExactAlarm 背景運行
              </p>
            </div>

            {/* Ongoing Foreground Notification preview on lock screen */}
            {activePreset.showOngoingNotification !== false && runtime.status === 'RUNNING' ? (
              <div className="w-full rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>CyclePulse 背景倒數通知</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatDuration(runtime.remainingSec)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-100 truncate">
                  {activePreset.name} · {isWork ? '工作階段' : '休息階段'}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">{statusText}</span>
                  <button
                    type="button"
                    onClick={() => onReset('RESET_ENTIRE_CYCLE')}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    關閉通知並結束
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 text-center">
                <p className="text-xs font-medium text-slate-300">
                  {runtime.status === 'RUNNING'
                    ? '已隱藏常駐背景通知'
                    : '非計時中 · 已自動清除背景通知'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  階段結束時仍會由精準鬧鐘喚醒亮屏
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={onUnlockScreen}
              className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>喚醒並解鎖螢幕</span>
            </button>
          </div>
        ) : showFullScreenWakeAlert && runtime.activeAlert ? (
          /* Simulated LockScreenAlertActivity Full-Screen Wake-Up Overlay */
          <div
            data-testid="lock-screen-alert-overlay"
            role="dialog"
            aria-label="階段結束提醒畫面"
            className="flex-1 bg-slate-900 text-white flex flex-col justify-between p-5"
          >
            <div className="pt-2">
              <p className="text-center text-[11px] text-slate-400 truncate">
                {runtime.activeAlert.wokeFromLockScreen
                  ? '鎖屏亮屏喚醒'
                  : '高優先階段提醒'}{' '}
                · {activePreset.name}
              </p>

              <div className="mt-6 text-center">
                <div
                  className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${
                    runtime.activeAlert.finishedPhase === 'WORK'
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                      : 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  <Bell className="w-7 h-7" aria-hidden="true" />
                </div>

                <h2 className="mt-4 font-display text-2xl font-bold text-white">
                  {runtime.activeAlert.finishedPhase === 'WORK'
                    ? '工作階段已完成'
                    : '休息階段已完成'}
                </h2>
                <p className="mt-2 text-xs text-slate-300 leading-relaxed px-2">
                  {runtime.status === 'COMPLETED'
                    ? `已完成全部 ${activePreset.maxCycles} 組循環。`
                    : runtime.activeAlert.requiresConfirmation
                      ? `計時已暫停於提醒頁，等待手動確認後開始「${
                          runtime.activeAlert.nextPhase === 'REST' ? '休息階段' : '下一輪工作'
                        }」。`
                      : `已自動切換至「${
                          runtime.activeAlert.nextPhase === 'REST' ? '休息階段' : '下一輪工作'
                        }」並繼續倒數。`}
                </p>
              </div>

              {/* Active Alert Feedback Details */}
              <div className="mt-6 rounded-2xl bg-slate-800/80 border border-slate-700/80 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    提示音
                  </span>
                  <span className="text-slate-100 font-medium tabular-nums text-right truncate">
                    {runtime.activeAlert.alertConfig.soundEnabled
                      ? `${SOUND_TYPE_LABELS[runtime.activeAlert.alertConfig.soundType].label} · ${runtime.activeAlert.alertConfig.ringDurationSec} 秒`
                      : '已關閉'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                    <Vibrate className="w-3.5 h-3.5" aria-hidden="true" />
                    震動次數
                  </span>
                  <span className="text-slate-100 font-medium tabular-nums text-right">
                    {runtime.activeAlert.alertConfig.vibrationEnabled
                      ? `連續震動 ${runtime.activeAlert.alertConfig.vibrationCount} 次`
                      : '已關閉'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                    <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                    亮屏 API
                  </span>
                  <span className="text-slate-100 font-medium font-mono text-[11px] text-right truncate">
                    {runtime.activeAlert.alertConfig.wakeScreenEnabled
                      ? 'WakeLock + TurnScreenOn'
                      : '僅通知列提示'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2 pb-1">
              {runtime.activeAlert.requiresConfirmation && (
                <button
                  type="button"
                  onClick={onConfirmNextPhase}
                  className={`w-full min-h-[46px] rounded-xl font-semibold text-sm text-white transition-all active:scale-[0.98] cursor-pointer ${
                    runtime.activeAlert.nextPhase === 'REST'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-blue-600 hover:bg-blue-500'
                  }`}
                >
                  {runtime.activeAlert.nextPhase === 'REST'
                    ? '開始休息階段'
                    : '開始下一輪工作'}
                </button>
              )}

              <button
                type="button"
                onClick={onDismissAlert}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
              >
                {runtime.activeAlert.requiresConfirmation
                  ? '先停留在待機畫面'
                  : '關閉提醒並返回計時'}
              </button>
            </div>
          </div>
        ) : (
          /* Normal Active Android App UI */
          <>
            {/* Compact Mobile App Bar */}
            <div className="px-4 h-12 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-sm font-semibold text-slate-900 truncate">
                {activeTab === 'timer' && activePreset.name}
                {activeTab === 'presets' && '計時預設集'}
                {activeTab === 'alerts' && '階段規則與提醒摘要'}
                {activeTab === 'permissions' && '系統權限檢查'}
              </span>
              <span className="text-xs text-slate-500 tabular-nums shrink-0">
                權限 {grantedCount}/{permissions.length}
              </span>
            </div>

            {/* Inline Auto-Advance Alert Toast inside Phone */}
            {runtime.activeAlert && !showFullScreenWakeAlert && (
              <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between gap-2 shrink-0">
                <span className="truncate">
                  {runtime.activeAlert.finishedPhase === 'WORK' ? '工作結束' : '休息結束'} ·
                  已自動進入{runtime.activeAlert.nextPhase === 'REST' ? '休息' : '工作'}
                </span>
                <button
                  type="button"
                  onClick={onDismissAlert}
                  className="text-slate-300 hover:text-white underline shrink-0 cursor-pointer"
                >
                  關閉
                </button>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
              {activeTab === 'timer' && (
                <div className="h-full flex flex-col justify-between">
                  {/* One-click preset switcher inside phone */}
                  <div className="relative">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-6">
                      {presets.map((preset) => {
                        const selected = preset.id === activePreset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onSelectPreset(preset.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              selected
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0 bottom-1 w-8 bg-gradient-to-l from-[#F8FAFC] to-transparent"
                    />
                  </div>

                  {/* Center Progress Ring */}
                  <div className="my-2 flex flex-col items-center">
                    <div className="relative w-[204px] h-[204px] flex items-center justify-center">
                      <svg
                        className="w-full h-full -rotate-90"
                        viewBox="0 0 216 216"
                        aria-hidden="true"
                      >
                        <circle
                          cx="108"
                          cy="108"
                          r={ringRadius}
                          fill="none"
                          stroke="#E2E8F0"
                          strokeWidth="12"
                        />
                        <circle
                          cx="108"
                          cy="108"
                          r={ringRadius}
                          fill="none"
                          stroke={isWork ? '#2563EB' : '#059669'}
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          className="transition-[stroke-dashoffset] duration-300 ease-out"
                        />
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                        <span
                          className={`text-xs font-semibold tracking-wide ${
                            isWork ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                        >
                          {isWork ? '工作階段' : '休息階段'}
                        </span>
                        <span
                          data-testid="timer-countdown-display"
                          className="mt-1 font-mono tabular-nums text-4xl font-bold text-slate-950 tracking-tight"
                        >
                          {formatDuration(runtime.remainingSec)}
                        </span>
                        <span className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                          {cycleSubtitle}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-slate-600 font-medium">{statusText}</p>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      工作 {formatDuration(activePreset.workDurationSec)} · 休息{' '}
                      {formatDuration(activePreset.restDurationSec)} ·{' '}
                      {activePreset.workTransitionMode === 'WAIT_CONFIRM'
                        ? '手動確認'
                        : '自動切換'}
                    </p>
                  </div>

                  {/* Thumb-Zone Action Controls */}
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReset()}
                        aria-label={
                          activePreset.resetBehavior === 'RESET_CURRENT_PHASE'
                            ? '重置目前階段'
                            : '重置整個循環'
                        }
                        className="min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="whitespace-nowrap">
                          {activePreset.resetBehavior === 'RESET_CURRENT_PHASE'
                            ? '重置階段'
                            : '重置整輪'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (runtime.status === 'RUNNING') {
                            onPause();
                          } else if (runtime.status === 'WAITING_CONFIRM') {
                            onConfirmNextPhase();
                          } else {
                            onStartOrResume();
                          }
                        }}
                        className={`flex-1 min-h-[48px] rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                          runtime.status === 'RUNNING'
                            ? 'bg-slate-900 hover:bg-slate-800'
                            : isWork
                              ? 'bg-blue-600 hover:bg-blue-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {runtime.status === 'RUNNING' ? (
                          <>
                            <Pause className="w-4 h-4" aria-hidden="true" />
                            <span>暫停計時</span>
                          </>
                        ) : runtime.status === 'WAITING_CONFIRM' ? (
                          <span>確認進入下一階段</span>
                        ) : runtime.status === 'PAUSED' ? (
                          <>
                            <Play className="w-4 h-4" aria-hidden="true" />
                            <span>繼續計時</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" aria-hidden="true" />
                            <span>開始循環計時</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'presets' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">
                      共 {presets.length} 組預設集 · 點擊即可切換
                    </span>
                    <button
                      type="button"
                      onClick={onOpenNewPresetModal}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      + 新增預設集
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                    {presets.map((preset) => {
                      const active = preset.id === activePreset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            onSelectPreset(preset.id);
                            onSelectTab('timer');
                          }}
                          className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                            active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {preset.name}
                            </span>
                            {active && (
                              <span className="text-[11px] font-semibold text-blue-700 shrink-0">
                                使用中
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500 tabular-nums">
                            工作 {formatDuration(preset.workDurationSec)} · 休息{' '}
                            {formatDuration(preset.restDurationSec)} ·{' '}
                            {preset.cycleLimitMode === 'FIXED_COUNT'
                              ? `${preset.maxCycles} 循環`
                              : preset.cycleLimitMode === 'INFINITE'
                                ? '無限循環'
                                : `${preset.activeTimeWindow.startTime}–${preset.activeTimeWindow.endTime}`}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'alerts' && (
                <div className="space-y-4">
                  <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2">
                    <h3 className="text-xs font-semibold text-blue-700">工作結束提醒</h3>
                    <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                      <p>
                        切換模式：
                        {activePreset.workTransitionMode === 'WAIT_CONFIRM'
                          ? '停在提醒畫面等待手動確認'
                          : '自動切換至休息階段'}
                      </p>
                      <p>
                        提示音：
                        {activePreset.workEndAlert.soundEnabled
                          ? `${SOUND_TYPE_LABELS[activePreset.workEndAlert.soundType].label}（響鈴 ${activePreset.workEndAlert.ringDurationSec} 秒）`
                          : '關閉'}
                      </p>
                      <p>
                        震動：
                        {activePreset.workEndAlert.vibrationEnabled
                          ? `${activePreset.workEndAlert.vibrationCount} 次`
                          : '關閉'}
                      </p>
                      <p>
                        鎖屏亮屏：{activePreset.workEndAlert.wakeScreenEnabled ? '開啟' : '關閉'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2">
                    <h3 className="text-xs font-semibold text-emerald-700">休息結束提醒</h3>
                    <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                      <p>
                        切換模式：
                        {activePreset.restTransitionMode === 'WAIT_CONFIRM'
                          ? '停在提醒畫面等待手動確認'
                          : '自動切換至工作階段'}
                      </p>
                      <p>
                        提示音：
                        {activePreset.restEndAlert.soundEnabled
                          ? `${SOUND_TYPE_LABELS[activePreset.restEndAlert.soundType].label}（響鈴 ${activePreset.restEndAlert.ringDurationSec} 秒）`
                          : '關閉'}
                      </p>
                      <p>
                        震動：
                        {activePreset.restEndAlert.vibrationEnabled
                          ? `${activePreset.restEndAlert.vibrationCount} 次`
                          : '關閉'}
                      </p>
                      <p>
                        鎖屏亮屏：{activePreset.restEndAlert.wakeScreenEnabled ? '開啟' : '關閉'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'permissions' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    確認以下 Android 系統權限已開啟，避免背景計時於鎖屏或省電模式下被中斷。
                  </p>
                  <div className="space-y-2">
                    {permissions.map((perm) => (
                      <div
                        key={perm.id}
                        className="rounded-xl bg-white border border-slate-200 p-3 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900">{perm.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{perm.apiLevel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTogglePermission(perm.id)}
                          aria-label={`${perm.granted ? '模擬撤銷' : '模擬開啟'} ${perm.title}`}
                          className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                            perm.granted
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-600 text-white hover:bg-amber-700'
                          }`}
                        >
                          {perm.granted ? '已開啟' : '前往開啟'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Android Bottom Navigation Bar (4 destinations) */}
            <nav
              aria-label="Android 模擬器底部導覽"
              className="h-15 bg-white border-t border-slate-200 grid grid-cols-4 items-center shrink-0"
            >
              {[
                { id: 'timer' as PhoneTab, label: '計時', Icon: Play },
                { id: 'presets' as PhoneTab, label: '預設集', Icon: ListChecks },
                { id: 'alerts' as PhoneTab, label: '提醒', Icon: SlidersHorizontal },
                { id: 'permissions' as PhoneTab, label: '權限', Icon: ShieldCheck },
              ].map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                      active ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{label}</span>
                    {id === 'permissions' && grantedCount < permissions.length && (
                      <span className="sr-only">尚有未開啟權限</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
