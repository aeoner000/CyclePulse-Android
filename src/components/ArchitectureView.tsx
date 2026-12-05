import { ArrowDown, ArrowRight } from 'lucide-react';
import { WorkspaceSection } from './TopBar';

interface ArchitectureViewProps {
  onNavigateToCode: (fileId: string) => void;
  onNavigateSection: (section: WorkspaceSection) => void;
}

const ARCH_LAYERS = [
  {
    step: '01',
    layer: 'UI 呈現層 · Jetpack Compose + Material 3',
    files: ['MainActivity.kt', 'TimerScreen.kt', 'PresetsScreen.kt', 'RulesAndAlertsScreen.kt', 'PermissionGuideScreen.kt', 'LockScreenAlertActivity.kt'],
    fileId: 'main-activity',
    summary:
      '採用單向資料流（UDF）與底部四分頁 NavigationBar（計時／預設集／提醒／權限），透過 collectAsStateWithLifecycle() 訂閱服務狀態。鎖屏喚醒頁為獨立 singleInstance Activity，套用 setShowWhenLocked(true) 與 setTurnScreenOn(true)。',
  },
  {
    step: '02',
    layer: '狀態協調層 · TimerViewModel + TimerServiceStore',
    files: ['TimerViewModel.kt', 'PresetRepository.kt'],
    fileId: 'repository-viewmodel',
    summary:
      '以 Service 端的 StateFlow 作為單一真相來源（Single Source of Truth），避免螢幕旋轉、切回桌面或系統回收 Activity 時遺失倒數進度。',
  },
  {
    step: '03',
    layer: '核心計時與背景服務層 · Foreground Service + Exact Alarm',
    files: ['TimerEngine.kt', 'TimerForegroundService.kt', 'ExactAlarmScheduler.kt'],
    fileId: 'foreground-service',
    summary:
      '計時狀態機以 SystemClock.elapsedRealtime() 計算剩餘毫秒，並於每次階段開始時同步註冊 AlarmManager.setExactAndAllowWhileIdle()，突破 Android Doze 深度休眠限制。',
  },
  {
    step: '04',
    layer: '硬體提醒與持久化層 · AlertManager + Jetpack DataStore',
    files: ['AlertManager.kt', 'TimerModels.kt'],
    fileId: 'alert-and-lockscreen',
    summary:
      '工作／休息結束各自驅動 USAGE_ALARM 音效串流（精準控制響鈴秒數）、VibrationEffect 波形（指定震動次數）與短暫 WakeLock；預設集以 kotlinx.serialization 寫入 DataStore。',
  },
];

const SCREEN_FLOW_NODES = [
  {
    index: '01',
    title: '權限引導與狀態檢查頁',
    route: 'PermissionGuideScreen',
    detail: '首次啟動或狀態缺漏時引導開啟通知、精準鬧鐘、鎖屏顯示與電池最佳化排除，於 onResume 即時更新。',
  },
  {
    index: '02',
    title: '主循環計時畫面',
    route: 'TimerScreen',
    detail: '一鍵切換多組預設集、圓形倒數進度環、目前循環數／時段狀態、暫停／繼續與自訂重置操作。',
  },
  {
    index: '03',
    title: '預設集與提醒規則設定',
    route: 'PresetsScreen / RulesAndAlertsScreen',
    detail: '透過底部導覽列直達多組預設集 CRUD 與完整提醒設定，獨立配置工作／休息結束的切換模式、音效種類、響鈴秒數與震動次數。',
  },
  {
    index: '04',
    title: '鎖屏全螢幕提醒畫面',
    route: 'LockScreenAlertActivity',
    detail: '階段歸零時由 Full-Screen Intent 喚醒亮屏，於鎖屏上方呈現提醒，依設定自動轉場或等待手動確認。',
  },
];

export function ArchitectureView({
  onNavigateToCode,
  onNavigateSection,
}: ArchitectureViewProps) {
  return (
    <section
      aria-label="系統架構設計與畫面流程"
      className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10"
    >
      {/* Header */}
      <div className="border-b border-slate-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Kotlin + Jetpack Compose 系統架構與背景計時機制
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            針對 Android 13–15 背景限制、Doze 休眠與鎖屏亮屏規範設計的分層架構，確保長時間工作／休息循環不漂移、不被系統輕易回收。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('code')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          <span>直接檢視 Kotlin 程式碼</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 1. Layered System Architecture */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          01. 四層專案架構與模組職責
        </h2>
        <div className="grid grid-cols-1 gap-4">
          {ARCH_LAYERS.map((item, idx) => (
            <div key={item.step} className="space-y-2">
              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-700">
                      {item.step}.
                    </span>
                    <h3 className="text-base font-bold text-slate-950">{item.layer}</h3>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>
                  <p className="text-xs font-mono text-slate-500 pt-1">
                    {item.files.join(' · ')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateToCode(item.fileId)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 self-start lg:self-center cursor-pointer"
                >
                  查看對應原始碼
                </button>
              </div>

              {idx < ARCH_LAYERS.length - 1 && (
                <div className="flex justify-center text-slate-400" aria-hidden="true">
                  <ArrowDown className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 2. Screen Flow */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          02. 畫面導覽與使用流程
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SCREEN_FLOW_NODES.map((node) => (
            <div
              key={node.index}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                  <span>畫面 {node.index}</span>
                  <span>{node.route}</span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-950">{node.title}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{node.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Precision Background Timing & Wake-Up Mechanism */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            03. 抗休眠精準背景計時與鎖屏喚醒機制
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            單純在 Coroutine 裡寫 while(true) delay(1000) 會在螢幕關閉進入 Doze 模式後嚴重延遲甚至遭系統凍結，因此採用雙保險架構：
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-950">
              雙層時間基準（防漂移）
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              開始或恢復階段時記錄 <code className="font-mono text-slate-800">targetElapsedRealtimeMs = SystemClock.elapsedRealtime() + remainingMs</code>。無論系統時間被網路校時修改或 CPU 暫時休眠，每次刷新皆重新相減取得精確剩餘時間。
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-950">
              Foreground Service + Exact Alarm
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              前景服務（<code className="font-mono text-slate-800">specialUse</code>）維護常駐通知與 UI 同步；同時透過 <code className="font-mono text-slate-800">AlarmManager.setExactAndAllowWhileIdle()</code> 預約階段結束精準喚醒點，即使 Doze 休眠也能準時喚醒 <code className="font-mono text-slate-800">PhaseEndAlarmReceiver</code>。
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-950">
              鎖屏點亮與獨立音效／震動
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              階段結束時發出 <code className="font-mono text-slate-800">CATEGORY_ALARM</code> 高優先級通知並綁定 <code className="font-mono text-slate-800">FullScreenIntent</code>，啟動設定了 <code className="font-mono text-slate-800">setShowWhenLocked(true)</code> 與 <code className="font-mono text-slate-800">setTurnScreenOn(true)</code> 的提醒頁，同時以短暫 WakeLock 確保點亮螢幕。
            </p>
          </div>
        </div>
      </div>

      {/* 4. Project Directory Structure */}
      <div className="bg-slate-950 text-slate-100 rounded-2xl p-6 overflow-x-auto">
        <h2 className="font-display text-base font-bold text-white mb-3">
          04. Android Studio 專案目錄結構（可一鍵下載完整 ZIP）
        </h2>
        <pre className="font-mono text-xs leading-6 text-slate-300">{`CyclePulse-Android/
├── build.gradle.kts                              # 根目錄外掛版本宣告 (AGP 8.8.0 + Kotlin 2.1.0)
├── settings.gradle.kts                           # Gradle 專案與 repositories 設定
├── gradle.properties                             # AndroidX 與 JVM 記憶體組態
├── gradle/wrapper/gradle-wrapper.properties      # Gradle 8.10.2 發行版設定
└── app/
    ├── build.gradle.kts                          # Compose BOM, Material 3, DataStore, Serialization
    ├── proguard-rules.pro                        # R8 / ProGuard 壓縮規則
    └── src/main/
        ├── AndroidManifest.xml                   # FGS specialUse, ExactAlarm, FullScreenIntent, WakeLock
        ├── res/
        │   ├── drawable/ic_timer_notification.xml
        │   ├── values/{themes.xml, strings.xml}
        │   └── raw/{alert_bell.wav, alert_pulse.wav, alert_chime.wav, alert_beep.wav}
        └── java/com/cyclepulse/timer/
            ├── MainActivity.kt                   # App 入口與底部四分頁導覽列（計時/預設集/提醒/權限）
            ├── domain/
            │   ├── model/TimerModels.kt          # 工作/休息規則、預設集、獨立提醒設定模型
            │   └── engine/TimerEngine.kt         # 純 Kotlin 狀態機（可獨立 JUnit 測試）
            ├── service/
            │   ├── ExactAlarmScheduler.kt        # AlarmManager 精準喚醒與 BroadcastReceiver
            │   └── TimerForegroundService.kt     # 前景常駐倒數服務與雙通知頻道管理
            ├── alert/
            │   └── LockScreenAlertActivity.kt    # AlertManager 音效/震動 + 鎖屏亮屏提醒頁
            ├── data/
            │   └── PresetRepository.kt           # DataStore 多組預設集 CRUD + TimerViewModel
            └── ui/
                ├── TimerScreen.kt                # Compose 主計時環、快速預設集與拇指區控制
                ├── PresetsScreen.kt              # 多組預設集新增／編輯／刪除與一鍵切換
                ├── RulesAndAlertsScreen.kt       # 工作／休息時長、切換模式、循環上限與獨立提醒設定
                └── PermissionGuideScreen.kt      # Android 13–15 權限即時偵測與設定頁跳轉`}</pre>
      </div>
    </section>
  );
}
