/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AndroidPermissionItem,
  ResetBehavior,
  TimerPreset,
  TimerRuntimeState,
} from './types/timer';
import { INITIAL_ANDROID_PERMISSIONS, SEED_PRESETS } from './data/seedPresets';
import { KOTLIN_PROJECT_FILES } from './data/kotlinProjectFiles';
import {
  completeCurrentPhase,
  confirmNextPhase,
  createInitialRuntimeState,
  dismissAlertOverlay,
  pauseTimer,
  resetTimer,
  startTimer,
  tickTimer,
} from './logic/timerEngine';
import { playAlertFeedback, stopActiveAlertPlayback } from './logic/soundEngine';
import { buildAndroidProjectZip } from './logic/androidProjectExport';
import { TopBar, WorkspaceSection } from './components/TopBar';
import { SimulatorWorkspace } from './components/SimulatorWorkspace';
import { ArchitectureView } from './components/ArchitectureView';
import { CodeStudioView } from './components/CodeStudioView';
import { PermissionsApkView } from './components/PermissionsApkView';
import { PresetFormModal } from './components/PresetFormModal';
import { PhoneTab } from './components/PhoneSimulator';

const STORAGE_KEYS = {
  presets: 'cyclepulse_presets_v1',
  activePresetId: 'cyclepulse_active_preset_v1',
  permissions: 'cyclepulse_permissions_v1',
};

function loadStoredPresets(): TimerPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.presets);
    if (!raw) return SEED_PRESETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as TimerPreset[];
    }
  } catch {
    // ignore storage errors
  }
  return SEED_PRESETS;
}

function loadStoredPermissions(): AndroidPermissionItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.permissions);
    if (!raw) return INITIAL_ANDROID_PERMISSIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === INITIAL_ANDROID_PERMISSIONS.length) {
      return parsed as AndroidPermissionItem[];
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_ANDROID_PERMISSIONS;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('simulator');
  const [selectedCodeFileId, setSelectedCodeFileId] = useState<string>(KOTLIN_PROJECT_FILES[0].id);
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('timer');

  const [presets, setPresets] = useState<TimerPreset[]>(() => loadStoredPresets());
  const [activePresetId, setActivePresetId] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.activePresetId);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return SEED_PRESETS[0].id;
  });

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? presets[0],
    [presets, activePresetId]
  );

  const [runtime, setRuntime] = useState<TimerRuntimeState>(() =>
    createInitialRuntimeState(activePreset)
  );
  const [permissions, setPermissions] = useState<AndroidPermissionItem[]>(() =>
    loadStoredPermissions()
  );

  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [isVibrating, setIsVibrating] = useState(false);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<TimerPreset | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const lastHandledAlertIdRef = useRef<number | null>(null);

  // Persist presets & active preset id
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(presets));
      window.localStorage.setItem(STORAGE_KEYS.activePresetId, activePreset.id);
    } catch {
      // ignore storage quota errors
    }
  }, [presets, activePreset.id]);

  // Persist permissions state
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.permissions, JSON.stringify(permissions));
    } catch {
      // ignore
    }
  }, [permissions]);

  // Trigger audio + visual vibration feedback when a new phase alert arrives
  useEffect(() => {
    const alert = runtime.activeAlert;
    if (!alert || alert.id === lastHandledAlertIdRef.current) return;
    lastHandledAlertIdRef.current = alert.id;

    playAlertFeedback(alert.alertConfig, () => {
      setIsVibrating(true);
      window.setTimeout(() => setIsVibrating(false), 320);
    });
  }, [runtime.activeAlert]);

  // Real-time 1-second timer ticker
  useEffect(() => {
    if (runtime.status !== 'RUNNING') return;
    const intervalId = window.setInterval(() => {
      setRuntime((prev) =>
        tickTimer(prev, activePreset, 1, {
          now: new Date(),
          isScreenLocked,
        })
      );
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [runtime.status, activePreset, isScreenLocked]);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const target = presets.find((p) => p.id === presetId);
      if (!target) return;
      stopActiveAlertPlayback();
      setActivePresetId(target.id);
      setRuntime(createInitialRuntimeState(target));
    },
    [presets]
  );

  const handleUpdateActivePreset = useCallback((updated: TimerPreset) => {
    setPresets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setRuntime((prev) => {
      if (prev.status === 'IDLE') {
        return createInitialRuntimeState(updated);
      }
      // Keep running/paused progress while syncing total duration if idle on phase
      return prev;
    });
  }, []);

  const handleSaveModalPreset = useCallback((saved: TimerPreset) => {
    setPresets((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
    stopActiveAlertPlayback();
    setActivePresetId(saved.id);
    setRuntime(createInitialRuntimeState(saved));
  }, []);

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      if (presets.length <= 1) return;
      const nextList = presets.filter((p) => p.id !== presetId);
      setPresets(nextList);
      if (activePreset.id === presetId) {
        const fallback = nextList[0];
        stopActiveAlertPlayback();
        setActivePresetId(fallback.id);
        setRuntime(createInitialRuntimeState(fallback));
      }
    },
    [presets, activePreset.id]
  );

  const handleStartOrResume = useCallback(() => {
    stopActiveAlertPlayback();
    setRuntime((prev) => startTimer(prev, activePreset, new Date()));
  }, [activePreset]);

  const handlePause = useCallback(() => {
    setRuntime((prev) => pauseTimer(prev));
  }, []);

  const handleReset = useCallback(
    (overrideBehavior?: ResetBehavior) => {
      stopActiveAlertPlayback();
      setRuntime((prev) => resetTimer(prev, activePreset, overrideBehavior));
    },
    [activePreset]
  );

  const handleSimulatePhaseEnd = useCallback(() => {
    setRuntime((prev) =>
      completeCurrentPhase(prev, activePreset, {
        now: new Date(),
        isScreenLocked,
        alertSequenceId: Date.now(),
      })
    );
  }, [activePreset, isScreenLocked]);

  const handleConfirmNextPhase = useCallback(() => {
    stopActiveAlertPlayback();
    setIsScreenLocked(false);
    setRuntime((prev) => confirmNextPhase(prev, activePreset, new Date()));
  }, [activePreset]);

  const handleDismissAlert = useCallback(() => {
    stopActiveAlertPlayback();
    setIsScreenLocked(false);
    setRuntime((prev) => dismissAlertOverlay(prev));
  }, []);

  const handleTogglePermission = useCallback((id: AndroidPermissionItem['id']) => {
    setPermissions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, granted: !item.granted } : item))
    );
  }, []);

  const handleNavigateToCode = useCallback((fileId: string) => {
    setSelectedCodeFileId(fileId);
    setActiveSection('code');
  }, []);

  const handleDownloadProject = useCallback(() => {
    const { bytes, fileCount } = buildAndroidProjectZip();
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'CyclePulse-Android.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadNotice(
      `已匯出完整 CyclePulse-Android.zip（含 settings.gradle.kts、根目錄 build.gradle.kts、gradle-wrapper.properties 與資源檔共 ${fileCount} 個檔案）`
    );
    window.setTimeout(() => setDownloadNotice(null), 5000);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onDownloadProject={handleDownloadProject}
      />

      {downloadNotice && (
        <div
          role="status"
          aria-live="polite"
          className="bg-slate-900 text-white text-xs text-center py-2 px-4"
        >
          {downloadNotice}
        </div>
      )}

      <main className="flex-1">
        {activeSection === 'simulator' && (
          <SimulatorWorkspace
            presets={presets}
            activePreset={activePreset}
            runtime={runtime}
            permissions={permissions}
            isScreenLocked={isScreenLocked}
            isVibrating={isVibrating}
            phoneTab={phoneTab}
            onSelectPhoneTab={setPhoneTab}
            onToggleScreenLock={() => setIsScreenLocked((prev) => !prev)}
            onSimulatePhaseEnd={handleSimulatePhaseEnd}
            onStartOrResume={handleStartOrResume}
            onPause={handlePause}
            onReset={handleReset}
            onConfirmNextPhase={handleConfirmNextPhase}
            onDismissAlert={handleDismissAlert}
            onSelectPreset={handleSelectPreset}
            onUpdateActivePreset={handleUpdateActivePreset}
            onDeletePreset={handleDeletePreset}
            onOpenNewPresetModal={() => {
              setEditingPreset(null);
              setPresetModalOpen(true);
            }}
            onOpenEditPresetModal={(preset) => {
              setEditingPreset(preset);
              setPresetModalOpen(true);
            }}
            onTogglePermission={handleTogglePermission}
          />
        )}

        {activeSection === 'architecture' && (
          <ArchitectureView
            onNavigateToCode={handleNavigateToCode}
            onNavigateSection={setActiveSection}
          />
        )}

        {activeSection === 'code' && (
          <CodeStudioView
            selectedFileId={selectedCodeFileId}
            onSelectFileId={setSelectedCodeFileId}
            onDownloadProject={handleDownloadProject}
          />
        )}

        {activeSection === 'permissions' && (
          <PermissionsApkView
            permissions={permissions}
            onTogglePermission={handleTogglePermission}
            onDownloadProject={handleDownloadProject}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 px-4 sm:px-6 mt-10">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>CyclePulse Android · Kotlin + Jetpack Compose 循環計時器工程藍圖</span>
          <span className="font-mono">minSdk 26 · targetSdk 35 · Material 3</span>
        </div>
      </footer>

      <PresetFormModal
        open={presetModalOpen}
        editingPreset={editingPreset}
        onClose={() => setPresetModalOpen(false)}
        onSave={handleSaveModalPreset}
      />
    </div>
  );
}
