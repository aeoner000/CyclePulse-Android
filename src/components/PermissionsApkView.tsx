import { CheckCircle2, Download, ShieldAlert } from 'lucide-react';
import { AndroidPermissionItem } from '../types/timer';

interface PermissionsApkViewProps {
  permissions: AndroidPermissionItem[];
  onTogglePermission: (id: AndroidPermissionItem['id']) => void;
  onDownloadProject: () => void;
}

const OEM_GUIDES = [
  {
    vendor: 'Google Pixel / 原生 Android',
    steps: '設定 → 應用程式 → CyclePulse → 電池 → 選取「無限制」，即可穩定維持背景精準計時。',
  },
  {
    vendor: 'Samsung One UI',
    steps: '設定 → 電池 → 背景使用限制 → 將 CyclePulse 加入「永不休眠的應用程式」，並於應用程式資訊關閉「未使用時移除權限」。',
  },
  {
    vendor: 'Xiaomi / Redmi (HyperOS / MIUI)',
    steps: '開啟「自啟動」權限，電池省電策略設為「無限制」，並於「其他權限」勾選「鎖定畫面顯示」與「背景彈出介面」。',
  },
  {
    vendor: 'OPPO / OnePlus / Realme (ColorOS)',
    steps: '應用程式管理 → 耗電管理 → 開啟「允許背景執行」與「允許自動啟動」，並於多工切換頁將 App 下拉鎖定。',
  },
];

export function PermissionsApkView({
  permissions,
  onTogglePermission,
  onDownloadProject,
}: PermissionsApkViewProps) {
  const grantedCount = permissions.filter((p) => p.granted).length;
  const allGranted = grantedCount === permissions.length;

  return (
    <section
      aria-label="系統權限與 APK 打包指南"
      className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8"
    >
      <div className="border-b border-slate-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Android 系統權限檢查矩陣與 APK 打包指引
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            測試權限引導狀態同步，並查閱各品牌手機防殺背景保活設定與 Android Studio Release APK 編譯指令。
          </p>
        </div>

        <div className="text-sm font-semibold tabular-nums text-slate-900">
          目前權限就緒進度：{grantedCount} / {permissions.length}（
          {allGranted ? '完整就緒' : '尚有缺漏'}）
        </div>
      </div>

      {/* Interactive Permission Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-950">
            01. 核心權限檢查清單（與左側模擬器即時連動）
          </h2>
          <span className="text-xs text-slate-500">點擊右側按鈕可切換模擬授權狀態</span>
        </div>

        <div className="divide-y divide-slate-200">
          {permissions.map((perm) => (
            <div
              key={perm.id}
              className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  {perm.granted ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                  )}
                  <h3 className="text-sm font-bold text-slate-950">{perm.title}</h3>
                  <span className="text-xs text-slate-500">· {perm.apiLevel}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{perm.requiredFor}</p>
                <p className="text-xs font-mono text-slate-500">
                  {perm.androidPermission} · Intent: {perm.settingsIntent}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onTogglePermission(perm.id)}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 self-start lg:self-center transition-colors cursor-pointer ${
                  perm.granted
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {perm.granted ? '已開啟（點擊模擬撤銷）' : '模擬前往系統開啟'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* OEM Battery Survival Guide */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          02. 各品牌 Android 裝置背景防殺設定建議
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {OEM_GUIDES.map((oem) => (
            <div key={oem.vendor} className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-950">{oem.vendor}</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">{oem.steps}</p>
            </div>
          ))}
        </div>
      </div>

      {/* APK Build & Install Instructions */}
      <div className="bg-slate-950 text-slate-100 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              03. 本機打包可安裝 APK 步驟
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              解壓縮下載的 CyclePulse-Android.zip 後，於 Android Studio 或終端機執行下列指令即可產出 APK。
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadProject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>下載完整 Android 專案 ZIP</span>
          </button>
        </div>

        <pre className="font-mono text-xs leading-6 text-slate-200 bg-slate-900 rounded-xl p-4 overflow-x-auto">{`# 1. 解壓縮 CyclePulse-Android.zip 至不含中文或空白字元的目錄（例：C:\\AndroidProjects\\CyclePulse）
# 2. 開啟 Android Studio → File > Open 選取包含 settings.gradle.kts 的專案根目錄
# 3. 等待 Android Studio 依 gradle/wrapper/gradle-wrapper.properties 自動完成 Gradle 8.10.2 同步
# 4. 點選上方選單：Build > Build Bundle(s) / APK(s) > Build APK(s)
# 5. 編譯完成後即可取得可安裝 APK：
#    app/build/outputs/apk/debug/app-debug.apk

# 透過 ADB 安裝至連接的 Android 實機：
adb install -r app/build/outputs/apk/debug/app-debug.apk`}</pre>
      </div>
    </section>
  );
}
