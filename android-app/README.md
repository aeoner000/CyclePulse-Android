# CyclePulse — Android 循環計時器 (Kotlin + Jetpack Compose)

## 方式一：GitHub Actions 雲端自動打包 APK（免開 Android Studio）
1. 在 GitHub 建立一個新倉庫（Repository），將本資料夾所有檔案（含隱藏資料夾 `.github/workflows/build-apk.yml`）上傳並推送至 `main` 分支。
2. 推送後會自動觸發 **Actions > Build Android APK**（約 2–3 分鐘）。
3. 建置完成後，直接打開倉庫右側的 **Releases > CyclePulse 最新版 APK**，手機點選 `CyclePulse-debug.apk` 即可直接下載安裝。
4. **後續更新**：每次把新程式碼推上同一個倉庫的 `main` 分支，就會自動重編並覆蓋更新 Releases 裡的 APK。（若尚未在 Repo Secrets 設定 `DEBUG_KEYSTORE_BASE64` 固定簽章，重裝前先移除手機舊版即可；設定後可直接覆蓋升級保留預設集。）

## 方式二：使用本機 Android Studio 編譯 app-debug.apk
1. 將本 ZIP 解壓縮至不含中文或空白字元的路徑（例如 `C:\AndroidProjects\CyclePulse`）。
2. 開啟 Android Studio（Ladybug 2024.2+），選擇 **File > Open** 並選取專案根目錄（包含 `settings.gradle.kts` 與 `build.gradle.kts` 的資料夾）。
3. 等待 Android Studio 依照 `gradle/wrapper/gradle-wrapper.properties` 自動完成 Gradle 8.10.2 同步。
4. 點選上方選單 **Build > Build Bundle(s) / APK(s) > Build APK(s)**。
5. 編譯完成後即可於 `app/build/outputs/apk/debug/app-debug.apk` 取得可安裝的 APK。

## 專案已內附完整檔案與畫面
- 雲端建置：`.github/workflows/build-apk.yml`（自動建置並發佈至 GitHub Releases）
- 根目錄：`settings.gradle.kts`、`build.gradle.kts`、`gradle.properties`、`gradle/wrapper/gradle-wrapper.properties`
- App 模組：`app/build.gradle.kts`、`app/proguard-rules.pro`、`app/src/main/AndroidManifest.xml`
- 底部四分頁導覽：`MainActivity.kt`（`計時` / `預設集` / `提醒` / `權限`），搭配 `TimerScreen.kt`、`PresetsScreen.kt`、`RulesAndAlertsScreen.kt`、`PermissionGuideScreen.kt`
- 背景通知控制：通知列支援直接滑除或點擊「關閉」結束背景服務，並可在「提醒」頁切換是否顯示背景常駐倒數通知
- 自訂 App 圖示與音效資源：Adaptive Launcher Icon（`mipmap-anydpi-v26/ic_launcher*.xml`）、`res/drawable/ic_timer_notification.xml`、`res/values/{themes,strings}.xml` 與 4 個 `res/raw/alert_*.wav` 提示音
