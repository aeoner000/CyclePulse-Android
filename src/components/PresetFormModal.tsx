import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  CycleLimitMode,
  ResetBehavior,
  TimerPreset,
  TransitionMode,
} from '../types/timer';
import { validatePreset } from '../logic/timerEngine';

interface PresetFormModalProps {
  open: boolean;
  editingPreset: TimerPreset | null;
  onClose: () => void;
  onSave: (preset: TimerPreset) => void;
}

function buildEmptyPreset(): TimerPreset {
  return {
    id: `preset-${Date.now()}`,
    name: '',
    description: '',
    workDurationSec: 25 * 60,
    restDurationSec: 5 * 60,
    workTransitionMode: 'WAIT_CONFIRM',
    restTransitionMode: 'WAIT_CONFIRM',
    cycleLimitMode: 'FIXED_COUNT',
    maxCycles: 4,
    activeTimeWindow: { startTime: '09:00', endTime: '18:00' },
    resetBehavior: 'RESET_CURRENT_PHASE',
    workEndAlert: {
      soundEnabled: true,
      soundType: 'BELL',
      ringDurationSec: 4,
      vibrationEnabled: true,
      vibrationCount: 3,
      wakeScreenEnabled: true,
    },
    restEndAlert: {
      soundEnabled: true,
      soundType: 'CHIME',
      ringDurationSec: 3,
      vibrationEnabled: true,
      vibrationCount: 2,
      wakeScreenEnabled: true,
    },
  };
}

export function PresetFormModal({
  open,
  editingPreset,
  onClose,
  onSave,
}: PresetFormModalProps) {
  const [draft, setDraft] = useState<TimerPreset>(buildEmptyPreset);
  const [workMin, setWorkMin] = useState(25);
  const [workSec, setWorkSec] = useState(0);
  const [restMin, setRestMin] = useState(5);
  const [restSec, setRestSec] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const base = editingPreset ? structuredClone(editingPreset) : buildEmptyPreset();
    setDraft(base);
    setWorkMin(Math.floor(base.workDurationSec / 60));
    setWorkSec(base.workDurationSec % 60);
    setRestMin(Math.floor(base.restDurationSec / 60));
    setRestSec(base.restDurationSec % 60);
    setErrors({});
  }, [open, editingPreset]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: TimerPreset = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim() || '自訂工作與休息循環規則',
      workDurationSec: Math.max(0, workMin) * 60 + Math.max(0, workSec),
      restDurationSec: Math.max(0, restMin) * 60 + Math.max(0, restSec),
    };

    const validation = validatePreset(candidate);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    onSave(candidate);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preset-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="preset-modal-title" className="font-display text-lg font-bold text-slate-900">
            {editingPreset ? '編輯計時預設集' : '新增計時預設集'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {/* Name & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="preset-name" className="block text-xs font-semibold text-slate-700">
                預設集名稱
              </label>
              <input
                id="preset-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="例如：晨間伸展、寫程式專注"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {errors.name && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="preset-desc" className="block text-xs font-semibold text-slate-700">
                簡短說明
              </label>
              <input
                id="preset-desc"
                type="text"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="用途備註（選填）"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Work & Rest Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <span className="block text-xs font-semibold text-blue-700">工作時長</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <label className="text-xs text-slate-600">
                  分鐘
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={workMin}
                    onChange={(e) => setWorkMin(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  秒數
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={workSec}
                    onChange={(e) => setWorkSec(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </label>
              </div>
              {errors.workDurationSec && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.workDurationSec}
                </p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-emerald-700">休息時長</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <label className="text-xs text-slate-600">
                  分鐘
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={restMin}
                    onChange={(e) => setRestMin(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  秒數
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={restSec}
                    onChange={(e) => setRestSec(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900"
                  />
                </label>
              </div>
              {errors.restDurationSec && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.restDurationSec}
                </p>
              )}
            </div>
          </div>

          {/* Transition Mode & Reset Behavior */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="work-transition" className="block text-xs font-semibold text-slate-700">
                工作結束切換模式
              </label>
              <select
                id="work-transition"
                value={draft.workTransitionMode}
                onChange={(e) =>
                  setDraft({ ...draft, workTransitionMode: e.target.value as TransitionMode })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="WAIT_CONFIRM">停在提醒頁等待手動確認</option>
                <option value="AUTO_NEXT">自動切換至休息階段</option>
              </select>
            </div>

            <div>
              <label htmlFor="rest-transition" className="block text-xs font-semibold text-slate-700">
                休息結束切換模式
              </label>
              <select
                id="rest-transition"
                value={draft.restTransitionMode}
                onChange={(e) =>
                  setDraft({ ...draft, restTransitionMode: e.target.value as TransitionMode })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="WAIT_CONFIRM">停在提醒頁等待手動確認</option>
                <option value="AUTO_NEXT">自動切換至工作階段</option>
              </select>
            </div>
          </div>

          {/* Cycle Limit Mode */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cycle-mode" className="block text-xs font-semibold text-slate-700">
                  循環上限與時段模式
                </label>
                <select
                  id="cycle-mode"
                  value={draft.cycleLimitMode}
                  onChange={(e) =>
                    setDraft({ ...draft, cycleLimitMode: e.target.value as CycleLimitMode })
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
                >
                  <option value="FIXED_COUNT">固定循環次數上限</option>
                  <option value="INFINITE">無限循環</option>
                  <option value="TIME_WINDOW">自訂生效時段</option>
                </select>
              </div>

              <div>
                <label htmlFor="reset-behavior" className="block text-xs font-semibold text-slate-700">
                  預設重置按鈕行為
                </label>
                <select
                  id="reset-behavior"
                  value={draft.resetBehavior}
                  onChange={(e) =>
                    setDraft({ ...draft, resetBehavior: e.target.value as ResetBehavior })
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
                >
                  <option value="RESET_CURRENT_PHASE">重置目前階段</option>
                  <option value="RESET_ENTIRE_CYCLE">重置整個循環</option>
                </select>
              </div>
            </div>

            {draft.cycleLimitMode === 'FIXED_COUNT' && (
              <div>
                <label htmlFor="max-cycles" className="block text-xs font-semibold text-slate-700">
                  循環次數上限（1–99）
                </label>
                <input
                  id="max-cycles"
                  type="number"
                  min={1}
                  max={99}
                  value={draft.maxCycles}
                  onChange={(e) => setDraft({ ...draft, maxCycles: Number(e.target.value) })}
                  className="mt-1.5 w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                />
                {errors.maxCycles && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {errors.maxCycles}
                  </p>
                )}
              </div>
            )}

            {draft.cycleLimitMode === 'TIME_WINDOW' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="window-start" className="block text-xs font-semibold text-slate-700">
                    生效開始時間
                  </label>
                  <input
                    id="window-start"
                    type="time"
                    value={draft.activeTimeWindow.startTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        activeTimeWindow: {
                          ...draft.activeTimeWindow,
                          startTime: e.target.value,
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="window-end" className="block text-xs font-semibold text-slate-700">
                    生效結束時間
                  </label>
                  <input
                    id="window-end"
                    type="time"
                    value={draft.activeTimeWindow.endTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        activeTimeWindow: {
                          ...draft.activeTimeWindow,
                          endTime: e.target.value,
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                {errors.activeTimeWindow && (
                  <p role="alert" className="col-span-2 text-xs text-red-600">
                    {errors.activeTimeWindow}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              {editingPreset ? '儲存變更' : '建立預設集'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
