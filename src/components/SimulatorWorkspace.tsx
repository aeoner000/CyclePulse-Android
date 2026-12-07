import { useState } from 'react';
import {
  Bell,
  FastForward,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import {
  AlertSoundType,
  AndroidPermissionItem,
  CycleLimitMode,
  PhaseAlertConfig,
  ResetBehavior,
  TimerPreset,
  TimerRuntimeState,
  TransitionMode,
} from '../types/timer';
import { formatDuration } from '../logic/timerEngine';
import { previewSoundType } from '../logic/soundEngine';
import { SOUND_TYPE_LABELS } from '../data/seedPresets';
import { PhoneSimulator, PhoneTab } from './PhoneSimulator';

interface SimulatorWorkspaceProps {
  presets: TimerPreset[];
  activePreset: TimerPreset;
  runtime: TimerRuntimeState;
  permissions: AndroidPermissionItem[];
  isScreenLocked: boolean;
  isVibrating: boolean;
  phoneTab: PhoneTab;
  onSelectPhoneTab: (tab: PhoneTab) => void;
  onToggleScreenLock: () => void;
  onSimulatePhaseEnd: () => void;
  onStartOrResume: () => void;
  onPause: () => void;
  onReset: (overrideBehavior?: ResetBehavior) => void;
  onConfirmNextPhase: () => void;
  onDismissAlert: () => void;
  onSelectPreset: (presetId: string) => void;
  onUpdateActivePreset: (updated: TimerPreset) => void;
  onDeletePreset: (presetId: string) => void;
  onOpenNewPresetModal: () => void;
  onOpenEditPresetModal: (preset: TimerPreset) => void;
  onTogglePermission: (id: AndroidPermissionItem['id']) => void;
}

type InspectorPanel = 'rules' | 'alerts' | 'presets';

export function SimulatorWorkspace({
  presets,
  activePreset,
  runtime,
  permissions,
  isScreenLocked,
  isVibrating,
  phoneTab,
  onSelectPhoneTab,
  onToggleScreenLock,
  onSimulatePhaseEnd,
  onStartOrResume,
  onPause,
  onReset,
  onConfirmNextPhase,
  onDismissAlert,
  onSelectPreset,
  onUpdateActivePreset,
  onDeletePreset,
  onOpenNewPresetModal,
  onOpenEditPresetModal,
  onTogglePermission,
}: SimulatorWorkspaceProps) {
  const [panel, setPanel] = useState<InspectorPanel>('rules');
  const [alertTarget, setAlertTarget] = useState<'WORK' | 'REST'>('WORK');

  const currentAlertConfig: PhaseAlertConfig =
    alertTarget === 'WORK' ? activePreset.workEndAlert : activePreset.restEndAlert;

  const updateAlertConfig = (patch: Partial<PhaseAlertConfig>) => {
    if (alertTarget === 'WORK') {
      onUpdateActivePreset({
        ...activePreset,
        workEndAlert: { ...activePreset.workEndAlert, ...patch },
      });
    } else {
      onUpdateActivePreset({
        ...activePreset,
        restEndAlert: { ...activePreset.restEndAlert, ...patch },
      });
    }
  };

  return (
    <section
      aria-label="Android 循環計時器實機互動模擬器"
      className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      {/* Clean Page Header */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Android 循環計時器實機模擬與規則設定
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            即時測試工作／休息自訂規則、自動或手動確認切換、獨立提示音與震動次數，並可一鍵模擬鎖屏狀態下的亮屏提醒流程。
          </p>
        </div>

        {/* Hardware & Lifecycle Simulation Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleScreenLock}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isScreenLocked
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {isScreenLocked ? (
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isScreenLocked ? '解除鎖屏待機' : '模擬鎖屏待機'}</span>
          </button>

          <button
            type="button"
            onClick={onSimulatePhaseEnd}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>模擬階段結束</span>
          </button>

          <button
            type="button"
            onClick={() => onReset('RESET_ENTIRE_CYCLE')}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>重置整個循環</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Split: Phone Simulator (Left) + Engineering Config Workbench (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Android Phone Simulator */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col items-center">
          <PhoneSimulator
            activeTab={phoneTab}
            onSelectTab={onSelectPhoneTab}
            presets={presets}
            activePreset={activePreset}
            runtime={runtime}
            permissions={permissions}
            isScreenLocked={isScreenLocked}
            isVibrating={isVibrating}
            onStartOrResume={onStartOrResume}
            onPause={onPause}
            onReset={onReset}
            onConfirmNextPhase={onConfirmNextPhase}
            onDismissAlert={onDismissAlert}
            onSelectPreset={onSelectPreset}
            onTogglePermission={onTogglePermission}
            onUnlockScreen={onToggleScreenLock}
            onOpenNewPresetModal={onOpenNewPresetModal}
          />
          <p className="mt-3 text-xs text-slate-500 text-center">
            提示：先切換至「快速測試（鎖屏提醒驗證）」並點選「模擬鎖屏待機」後再按「模擬階段結束」，即可觀察休眠亮屏效果。
          </p>
        </div>

        {/* Right: Complete Configuration & Preset Studio */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {/* Segmented Workbench Tabs */}
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="計時規則與預設集面板"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start"
            >
              {[
                { id: 'rules' as InspectorPanel, label: '計時與切換規則' },
                { id: 'alerts' as InspectorPanel, label: '獨立提醒設定' },
                { id: 'presets' as InspectorPanel, label: `多組預設集 (${presets.length})` },
              ].map((tab) => {
                const active = panel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPanel(tab.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs text-slate-500 truncate">
              目前作用中預設集：<strong className="text-slate-900">{activePreset.name}</strong>
            </span>
          </div>

          {/* Panel Body */}
          <div className="p-6">
            {panel === 'rules' && (
              <div className="space-y-6">
                {/* 1. Work & Rest Durations */}
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    01. 工作與休息時長
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    修改後立即同步至左側模擬器；若計時處於待命狀態將直接套用新倒數。
                  </p>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {(
                      [
                        {
                          phase: 'WORK' as const,
                          label: '工作階段時長',
                          colorClass: 'text-blue-700',
                          totalSec: activePreset.workDurationSec,
                        },
                        {
                          phase: 'REST' as const,
                          label: '休息階段時長',
                          colorClass: 'text-emerald-700',
                          totalSec: activePreset.restDurationSec,
                        },
                      ] as const
                    ).map(({ phase, label, colorClass, totalSec }) => {
                      const safeTotal = Math.max(3, Math.min(24 * 3600, totalSec));
                      const halfHours = Math.floor(safeTotal / 1800);
                      const remMin = Math.floor((safeTotal % 1800) / 60);
                      const remSec = safeTotal % 60;
                      const halfHourLabel =
                        halfHours % 2 === 0
                          ? `${halfHours / 2} 小時`
                          : `${Math.floor(halfHours / 2)}.5 小時`;

                      const setTotal = (nextSec: number) => {
                        const clamped = Math.max(3, Math.min(24 * 3600, nextSec));
                        if (phase === 'WORK') {
                          onUpdateActivePreset({ ...activePreset, workDurationSec: clamped });
                        } else {
                          onUpdateActivePreset({ ...activePreset, restDurationSec: clamped });
                        }
                      };

                      const rows = [
                        {
                          rowLabel: '小時（0.5h）',
                          valueText: halfHourLabel,
                          canDec: halfHours > 0,
                          canInc: safeTotal + 1800 <= 24 * 3600,
                          onDec: () => setTotal(safeTotal - 1800),
                          onInc: () => setTotal(safeTotal + 1800),
                        },
                        {
                          rowLabel: '分鐘',
                          valueText: `${remMin} 分`,
                          canDec: safeTotal > 3,
                          canInc: safeTotal + 60 <= 24 * 3600,
                          onDec: () => setTotal(safeTotal - 60),
                          onInc: () => setTotal(safeTotal + 60),
                        },
                        {
                          rowLabel: '秒數',
                          valueText: `${remSec} 秒`,
                          canDec: safeTotal > 3,
                          canInc: safeTotal + 1 <= 24 * 3600,
                          onDec: () => setTotal(safeTotal - 1),
                          onInc: () => setTotal(safeTotal + 1),
                        },
                      ];

                      return (
                        <div key={phase} className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                          <span className={`block text-xs font-semibold ${colorClass}`}>
                            {label}（目前 {formatDuration(safeTotal)}）
                          </span>
                          <div className="space-y-2">
                            {rows.map((r) => (
                              <div
                                key={r.rowLabel}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="text-xs text-slate-600 truncate">{r.rowLabel}</span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={!r.canDec}
                                    onClick={r.onDec}
                                    aria-label={`減少${label}${r.rowLabel}`}
                                    className="w-8 h-8 rounded-full border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-base font-semibold flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    −
                                  </button>
                                  <span className="min-w-[74px] text-center text-sm font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                                    {r.valueText}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={!r.canInc}
                                    onClick={r.onInc}
                                    aria-label={`增加${label}${r.rowLabel}`}
                                    className="w-8 h-8 rounded-full border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-base font-semibold flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <hr className="border-slate-200" />

                {/* 2. Phase Transition Modes */}
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    02. 階段切換模式自訂
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    可分別設定工作結束與休息結束時，自動切換或停在提醒畫面等待手動確認。
                  </p>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="rule-work-transition"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        工作結束時行為
                      </label>
                      <select
                        id="rule-work-transition"
                        value={activePreset.workTransitionMode}
                        onChange={(e) =>
                          onUpdateActivePreset({
                            ...activePreset,
                            workTransitionMode: e.target.value as TransitionMode,
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="WAIT_CONFIRM">停在提醒畫面等待手動確認</option>
                        <option value="AUTO_NEXT">自動切換到休息階段</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="rule-rest-transition"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        休息結束時行為
                      </label>
                      <select
                        id="rule-rest-transition"
                        value={activePreset.restTransitionMode}
                        onChange={(e) =>
                          onUpdateActivePreset({
                            ...activePreset,
                            restTransitionMode: e.target.value as TransitionMode,
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="WAIT_CONFIRM">停在提醒畫面等待手動確認</option>
                        <option value="AUTO_NEXT">自動切換到下一輪工作</option>
                      </select>
                    </div>
                  </div>
                </div>

                <hr className="border-slate-200" />

                {/* 3. Cycle Limits, Time Window & Reset Behavior */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                      03. 循環上限與生效時段
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'FIXED_COUNT', label: '固定次數' },
                          { id: 'INFINITE', label: '無限循環' },
                          { id: 'TIME_WINDOW', label: '自訂時段' },
                        ] as { id: CycleLimitMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateActivePreset({ ...activePreset, cycleLimitMode: opt.id })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            activePreset.cycleLimitMode === opt.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {activePreset.cycleLimitMode === 'FIXED_COUNT' && (
                      <label className="block text-xs text-slate-600">
                        循環次數上限（完成此輪數後自動結束）
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={activePreset.maxCycles}
                          onChange={(e) =>
                            onUpdateActivePreset({
                              ...activePreset,
                              maxCycles: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
                            })
                          }
                          className="mt-1.5 block w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                        />
                      </label>
                    )}

                    {activePreset.cycleLimitMode === 'TIME_WINDOW' && (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="text-xs text-slate-600">
                          開始時間
                          <input
                            type="time"
                            value={activePreset.activeTimeWindow.startTime}
                            onChange={(e) =>
                              onUpdateActivePreset({
                                ...activePreset,
                                activeTimeWindow: {
                                  ...activePreset.activeTimeWindow,
                                  startTime: e.target.value,
                                },
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
                          />
                        </label>
                        <label className="text-xs text-slate-600">
                          結束時間
                          <input
                            type="time"
                            value={activePreset.activeTimeWindow.endTime}
                            onChange={(e) =>
                              onUpdateActivePreset({
                                ...activePreset,
                                activeTimeWindow: {
                                  ...activePreset.activeTimeWindow,
                                  endTime: e.target.value,
                                },
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
                          />
                        </label>
                      </div>
                    )}

                    {activePreset.cycleLimitMode === 'INFINITE' && (
                      <p className="text-xs text-slate-500">
                        無限循環模式將持續交替工作與休息階段，直到使用者手動暫停或重置。
                      </p>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                      04. 重置按鈕行為自訂
                    </h2>
                    <p className="text-xs text-slate-500">
                      決定按下手機介面或通知欄「重置」鈕時的預設範圍。
                    </p>
                    <div className="space-y-2">
                      {(
                        [
                          {
                            id: 'RESET_CURRENT_PHASE',
                            title: '重置目前階段',
                            desc: '保留目前循環次數，僅將當前工作或休息時間歸回初始值。',
                          },
                          {
                            id: 'RESET_ENTIRE_CYCLE',
                            title: '重置整個循環',
                            desc: '回到第 1 循環的工作階段並停止前景計時服務。',
                          },
                        ] as { id: ResetBehavior; title: string; desc: string }[]
                      ).map((item) => {
                        const checked = activePreset.resetBehavior === item.id;
                        return (
                          <label
                            key={item.id}
                            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                              checked
                                ? 'border-blue-600 bg-blue-50/40'
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="reset-behavior-group"
                              checked={checked}
                              onChange={() =>
                                onUpdateActivePreset({ ...activePreset, resetBehavior: item.id })
                              }
                              className="mt-0.5 accent-blue-600"
                            />
                            <div>
                              <span className="block text-xs font-semibold text-slate-900">
                                {item.title}
                              </span>
                              <span className="block mt-0.5 text-xs text-slate-500">
                                {item.desc}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    <label className="mt-3 flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                      <div>
                        <span className="block text-xs font-semibold text-slate-900">
                          通知列顯示背景倒數
                        </span>
                        <span className="block mt-0.5 text-xs text-slate-500">
                          關閉後不常駐於通知列；開啟時暫停或從通知列滑除／點「關閉」即可結束背景。
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={activePreset.showOngoingNotification !== false}
                        onChange={(e) =>
                          onUpdateActivePreset({
                            ...activePreset,
                            showOngoingNotification: e.target.checked,
                          })
                        }
                        className="mt-1 w-4 h-4 accent-blue-600 shrink-0"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {panel === 'alerts' && (
              <div className="space-y-6">
                {/* Target Phase Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      獨立提醒規則（工作結束 / 休息結束分開設定）
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      每個階段結束時皆可獨立指定提示音種類、響鈴秒數、震動次數與鎖屏亮屏行為。
                    </p>
                  </div>

                  <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start shrink-0">
                    <button
                      type="button"
                      onClick={() => setAlertTarget('WORK')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        alertTarget === 'WORK'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      工作結束提醒
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlertTarget('REST')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        alertTarget === 'REST'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      休息結束提醒
                    </button>
                  </div>
                </div>

                {/* Sound Settings */}
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">提示音與響鈴時長</h3>
                      <p className="text-xs text-slate-500">
                        Android 端使用 USAGE_ALARM 音訊串流，確保不受媒體靜音影響。
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentAlertConfig.soundEnabled}
                        onChange={(e) => updateAlertConfig({ soundEnabled: e.target.checked })}
                        className="w-4 h-4 accent-blue-600"
                      />
                      <span>啟用提示音</span>
                    </label>
                  </div>

                  {currentAlertConfig.soundEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-semibold text-slate-700 mb-2">
                          音效種類（點擊試聽）
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {(Object.keys(SOUND_TYPE_LABELS) as AlertSoundType[]).map((soundKey) => {
                            const selected = currentAlertConfig.soundType === soundKey;
                            return (
                              <button
                                key={soundKey}
                                type="button"
                                onClick={() => {
                                  updateAlertConfig({ soundType: soundKey });
                                  previewSoundType(soundKey);
                                }}
                                className={`px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50/50 text-blue-900'
                                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-semibold">
                                    {SOUND_TYPE_LABELS[soundKey].label}
                                  </span>
                                  <Volume2 className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="ring-duration-range"
                          className="flex items-center justify-between text-xs font-semibold text-slate-700"
                        >
                          <span>響鈴持續時長</span>
                          <span className="font-mono tabular-nums text-blue-700">
                            {currentAlertConfig.ringDurationSec} 秒
                          </span>
                        </label>
                        <input
                          id="ring-duration-range"
                          type="range"
                          min={1}
                          max={15}
                          value={currentAlertConfig.ringDurationSec}
                          onChange={(e) =>
                            updateAlertConfig({ ringDurationSec: Number(e.target.value) })
                          }
                          className="mt-3 w-full accent-blue-600"
                        />
                        <div className="mt-1 flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>1s</span>
                          <span>5s</span>
                          <span>10s</span>
                          <span>15s</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Vibration Settings */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">震動模式與次數</h3>
                      <p className="text-xs text-slate-500">
                        對應 Android VibrationEffect.createWaveform() 動態組裝指定震動次數。
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentAlertConfig.vibrationEnabled}
                        onChange={(e) => updateAlertConfig({ vibrationEnabled: e.target.checked })}
                        className="w-4 h-4 accent-blue-600"
                      />
                      <span>啟用震動</span>
                    </label>
                  </div>

                  {currentAlertConfig.vibrationEnabled && (
                    <div className="max-w-sm">
                      <label
                        htmlFor="vibration-count-range"
                        className="flex items-center justify-between text-xs font-semibold text-slate-700"
                      >
                        <span>連續震動次數</span>
                        <span className="font-mono tabular-nums text-blue-700">
                          {currentAlertConfig.vibrationCount} 次
                        </span>
                      </label>
                      <input
                        id="vibration-count-range"
                        type="range"
                        min={1}
                        max={10}
                        value={currentAlertConfig.vibrationCount}
                        onChange={(e) =>
                          updateAlertConfig({ vibrationCount: Number(e.target.value) })
                        }
                        className="mt-2 w-full accent-blue-600"
                      />
                    </div>
                  )}
                </div>

                {/* Wake Screen Settings */}
                <div className="pt-4 border-t border-slate-200 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      鎖屏狀態下螢幕喚醒與全螢幕顯示
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                      開啟後，時間到時將透過 Full-Screen Intent + PowerManager WakeLock +
                      setTurnScreenOn(true) 自動點亮鎖定中的螢幕並顯示提醒頁。
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentAlertConfig.wakeScreenEnabled}
                      onChange={(e) => updateAlertConfig({ wakeScreenEnabled: e.target.checked })}
                      className="w-4 h-4 accent-blue-600"
                    />
                    <span>開啟亮屏</span>
                  </label>
                </div>

                {/* Quick Test Alert Button */}
                <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    修改會即時儲存在「{activePreset.name}」的
                    {alertTarget === 'WORK' ? '工作結束' : '休息結束'}提醒中。
                  </span>
                  <button
                    type="button"
                    onClick={onSimulatePhaseEnd}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>立即預覽提醒效果</span>
                  </button>
                </div>
              </div>
            )}

            {panel === 'presets' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">多組計時預設集管理</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      支援新增、編輯、刪除與一鍵切換，資料自動儲存於瀏覽器本機（Android 端使用 Jetpack DataStore）。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenNewPresetModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>新增預設集</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {presets.map((preset) => {
                    const isActive = preset.id === activePreset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isActive ? 'bg-blue-50/40' : 'bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <h3 className="text-sm font-semibold text-slate-950 truncate">
                              {preset.name}
                            </h3>
                            {isActive && (
                              <span className="text-xs font-semibold text-blue-700">
                                · 使用中
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{preset.description}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                            <span>工作 {formatDuration(preset.workDurationSec)}</span>
                            <span aria-hidden="true">·</span>
                            <span>休息 {formatDuration(preset.restDurationSec)}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {preset.cycleLimitMode === 'FIXED_COUNT'
                                ? `${preset.maxCycles} 循環`
                                : preset.cycleLimitMode === 'INFINITE'
                                  ? '無限循環'
                                  : `時段 ${preset.activeTimeWindow.startTime}–${preset.activeTimeWindow.endTime}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {preset.workTransitionMode === 'WAIT_CONFIRM'
                                ? '手動確認切換'
                                : '自動切換'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => onSelectPreset(preset.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                            >
                              一鍵套用
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEditPresetModal(preset)}
                            aria-label={`編輯 ${preset.name}`}
                            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePreset(preset.id)}
                            disabled={presets.length <= 1}
                            aria-label={`刪除 ${preset.name}`}
                            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 flex items-center justify-center text-slate-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
