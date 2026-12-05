import { KOTLIN_PROJECT_FILES } from '../data/kotlinProjectFiles';
import { buildZipArchive, ZipFileEntry } from './zipBuilder';

/**
 * Generates a valid 16-bit mono PCM WAV file for Android res/raw/alert_*.wav
 * so the exported Android Studio project builds and plays alert audio immediately
 * with zero missing resource errors.
 */
export function synthesizePcmWav(
  frequenciesHz: number[],
  durationMs: number,
  sampleRate = 16000
): Uint8Array {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2; // 16-bit mono = 2 bytes per sample
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, 1, true); // NumChannels = 1 (mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const segmentLength = Math.max(1, Math.floor(numSamples / frequenciesHz.length));
  for (let i = 0; i < numSamples; i++) {
    const segIdx = Math.min(frequenciesHz.length - 1, Math.floor(i / segmentLength));
    const freq = frequenciesHz[segIdx];
    const t = i / sampleRate;
    const localProgress = (i % segmentLength) / segmentLength;
    const attack = Math.min(1, localProgress * 18);
    const decay = Math.exp(-3.2 * localProgress);
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.65 * attack * decay;
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
  }

  return new Uint8Array(buffer);
}

export const SETTINGS_GRADLE_KTS = `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "CyclePulse"
include(":app")
`;

export const GRADLE_PROPERTIES = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

export const GRADLE_WRAPPER_PROPERTIES = `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`;

const PROGUARD_RULES = `# CyclePulse ProGuard / R8 rules
-keepattributes *Annotation*, InnerClasses
-dontwarn kotlinx.serialization.**
`;

const THEMES_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.CyclePulse" parent="android:Theme.Material.Light.NoActionBar" />
</resources>
`;

const STRINGS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">CyclePulse 循環計時器</string>
</resources>
`;

const IC_TIMER_NOTIFICATION_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M15,1H9v2h6V1zM11,14h2V8h-2V14zM19.03,7.39l1.42,-1.42c-0.43,-0.51 -0.9,-0.99 -1.41,-1.41l-1.42,1.42C16.07,4.74 14.12,4 12,4c-4.97,0 -9,4.03 -9,9s4.02,9 9,9s9,-4.03 9,-9C21,10.88 20.26,8.93 19.03,7.39zM12,20c-3.87,0 -7,-3.13 -7,-7s3.13,-7 7,-7s7,3.13 7,7S15.87,20 12,20z" />
</vector>
`;

const IC_LAUNCHER_BACKGROUND_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:startX="12"
                android:startY="8"
                android:endX="96"
                android:endY="102"
                android:type="linear">
                <item android:color="#FF2563EB" android:offset="0.0" />
                <item android:color="#FF1E3A8A" android:offset="0.52" />
                <item android:color="#FF0F172A" android:offset="1.0" />
            </gradient>
        </aapt:attr>
    </path>
    <path
        android:fillColor="#1A38BDF8"
        android:pathData="M54,18a36,36 0 1,0 0,72a36,36 0 1,0 0,-72z" />
</vector>
`;

const IC_LAUNCHER_FOREGROUND_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- Subtle outer cyclic track -->
    <path
        android:fillColor="#00000000"
        android:strokeColor="#38FFFFFF"
        android:strokeWidth="5.5"
        android:pathData="M54,30 A24,24 0 1,1 53.99,30 Z" />
    <!-- Primary luminous cycle progress arc -->
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="5.5"
        android:strokeLineCap="round"
        android:pathData="M54,30 A24,24 0 1,1 31.8,63.2" />
    <!-- Cyclic directional arrowhead (emerald pulse accent) -->
    <path
        android:fillColor="#FF34D399"
        android:pathData="M29.5,52.5 L39.5,57.5 L30.2,65.2 Z" />
    <!-- Precision clock / pulse hands -->
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="4.2"
        android:strokeLineCap="round"
        android:strokeLineJoin="round"
        android:pathData="M54,41 L54,54 L64,59.5" />
    <!-- Center emerald pulse core -->
    <path
        android:fillColor="#FF10B981"
        android:pathData="M54,49.5a4.5,4.5 0 1,0 0,9a4.5,4.5 0 1,0 0,-9z" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M54,52a2,2 0 1,0 0,4a2,2 0 1,0 0,-4z" />
</vector>
`;

const IC_LAUNCHER_ADAPTIVE_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_timer_notification" />
</adaptive-icon>
`;

const GITHUB_ACTIONS_BUILD_APK_YML = `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Set up Gradle 8.10.2
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.10.2'

      - name: Restore optional fixed debug keystore (for seamless overwrite updates)
        env:
          KEYSTORE_B64: \${{ secrets.DEBUG_KEYSTORE_BASE64 }}
        run: |
          if [ -n "$KEYSTORE_B64" ]; then
            mkdir -p ~/.android
            printf '%s' "$KEYSTORE_B64" | tr -d '\\r\\n' | base64 -d > ~/.android/debug.keystore
          fi

      - name: Build Debug APK
        run: gradle :app:assembleDebug --no-daemon

      - name: Rename APK for easy phone download
        run: cp app/build/outputs/apk/debug/app-debug.apk CyclePulse.apk

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: CyclePulse-apk
          path: CyclePulse.apk
          retention-days: 30

      - name: Publish latest APK to GitHub Releases
        uses: softprops/action-gh-release@v2
        with:
          tag_name: latest-apk
          name: CyclePulse 最新版 APK
          body: |
            由 GitHub Actions 自動建置的最新 Android APK。
            手機直接點擊下方 \`CyclePulse.apk\` 即可下載安裝。
          files: CyclePulse.apk
          make_latest: true

      - name: Upload APK to Google Drive
        env:
          GDRIVE_FOLDER_ID: \${{ secrets.GDRIVE_FOLDER_ID }}
          GDRIVE_SA_JSON: \${{ secrets.GDRIVE_SA_JSON }}
        run: |
          if [ -z "$GDRIVE_FOLDER_ID" ] || [ -z "$GDRIVE_SA_JSON" ]; then
            echo "Skipping Google Drive upload (GDRIVE_FOLDER_ID or GDRIVE_SA_JSON not set)."
            exit 0
          fi
          python3 -m pip install --quiet google-api-python-client google-auth
          python3 - <<'PY'
          import base64
          import json
          import os
          import re
          import sys
          from google.oauth2 import service_account
          from googleapiclient.discovery import build
          from googleapiclient.errors import HttpError
          from googleapiclient.http import MediaFileUpload

          raw_folder = os.environ["GDRIVE_FOLDER_ID"].strip()
          match = re.search(r"/folders/([a-zA-Z0-9_-]+)", raw_folder)
          folder_id = match.group(1) if match else raw_folder.split("?")[0].strip("/")

          raw_sa = os.environ["GDRIVE_SA_JSON"].strip()
          sa_info = json.loads(raw_sa) if raw_sa.startswith("{") else json.loads(base64.b64decode(raw_sa).decode("utf-8"))
          sa_email = sa_info.get("client_email", "(unknown)")

          creds = service_account.Credentials.from_service_account_info(
              sa_info,
              scopes=["https://www.googleapis.com/auth/drive"],
          )
          drive = build("drive", "v3", credentials=creds, cache_discovery=False)

          try:
              folder = drive.files().get(
                  fileId=folder_id,
                  fields="id, name",
                  supportsAllDrives=True,
              ).execute()
              print(f"Verified target Drive folder: {folder.get('name')}")
          except HttpError as e:
              print(f"ERROR: Cannot access GDRIVE_FOLDER_ID (HTTP {e.resp.status}).")
              print(f"1. Please verify GDRIVE_FOLDER_ID is the folder ID from https://drive.google.com/drive/folders/<ID>")
              print(f"2. Please share that Google Drive folder with this Service Account email as Editor: {sa_email}")
              sys.exit(1)

          apk_name = "CyclePulse.apk"
          media = MediaFileUpload(
              apk_name,
              mimetype="application/vnd.android.package-archive",
              resumable=True,
          )

          escaped_name = apk_name.replace("'", "\\\\'")
          query = f"name = '{escaped_name}' and '{folder_id}' in parents and trashed = false"
          existing = drive.files().list(
              q=query,
              fields="files(id, name, webViewLink)",
              supportsAllDrives=True,
              includeItemsFromAllDrives=True,
          ).execute().get("files", [])

          try:
              if existing:
                  file_id = existing[0]["id"]
                  updated = drive.files().update(
                      fileId=file_id,
                      media_body=media,
                      fields="id, name, webViewLink",
                      supportsAllDrives=True,
                  ).execute()
                  print(f"Updated existing APK on Google Drive: {updated.get('name')} ({updated.get('id')})")
              else:
                  created = drive.files().create(
                      body={"name": apk_name, "parents": [folder_id]},
                      media_body=media,
                      fields="id, name, webViewLink",
                      supportsAllDrives=True,
                  ).execute()
                  print(f"Uploaded new APK to Google Drive: {created.get('name')} ({created.get('id')})")
          except HttpError as e:
              if "storageQuotaExceeded" in str(e):
                  print("ERROR: Personal Google Drive blocks Service Accounts from creating brand-new files (0GB quota).")
                  print("FIX: Manually upload a placeholder file named 'CyclePulse.apk' into that Drive folder once; future runs will overwrite/update it cleanly!")
              raise
          PY
`;

const README_MD = `# CyclePulse — Android 循環計時器 (Kotlin + Jetpack Compose)

## 方式一：GitHub Actions 雲端自動打包 APK（免開 Android Studio）
1. 在 GitHub 建立一個新倉庫（Repository），將本資料夾所有檔案（含隱藏資料夾 \`.github/workflows/build-apk.yml\`）上傳並推送至 \`main\` 分支。
2. 推送後會自動觸發 **Actions > Build Android APK**（約 2–3 分鐘）。
3. 建置完成後，直接打開倉庫右側的 **Releases > CyclePulse 最新版 APK**，手機點選 \`CyclePulse.apk\` 即可直接下載安裝。
4. **後續更新**：每次把新程式碼推上同一個倉庫的 \`main\` 分支，就會自動重編並覆蓋更新 Releases 裡的 APK。（若尚未在 Repo Secrets 設定 \`DEBUG_KEYSTORE_BASE64\` 固定簽章，重裝前先移除手機舊版即可；設定後可直接覆蓋升級保留預設集。）

## 方式二：使用本機 Android Studio 編譯 app-debug.apk
1. 將本 ZIP 解壓縮至不含中文或空白字元的路徑（例如 \`C:\\AndroidProjects\\CyclePulse\`）。
2. 開啟 Android Studio（Ladybug 2024.2+），選擇 **File > Open** 並選取專案根目錄（包含 \`settings.gradle.kts\` 與 \`build.gradle.kts\` 的資料夾）。
3. 等待 Android Studio 依照 \`gradle/wrapper/gradle-wrapper.properties\` 自動完成 Gradle 8.10.2 同步。
4. 點選上方選單 **Build > Build Bundle(s) / APK(s) > Build APK(s)**。
5. 編譯完成後即可於 \`app/build/outputs/apk/debug/app-debug.apk\` 取得可安裝的 APK。

## 專案已內附完整檔案與畫面
- 雲端建置：\`.github/workflows/build-apk.yml\`（自動建置並發佈至 GitHub Releases）
- 根目錄：\`settings.gradle.kts\`、\`build.gradle.kts\`、\`gradle.properties\`、\`gradle/wrapper/gradle-wrapper.properties\`
- App 模組：\`app/build.gradle.kts\`、\`app/proguard-rules.pro\`、\`app/src/main/AndroidManifest.xml\`
- 底部四分頁導覽：\`MainActivity.kt\`（\`計時\` / \`預設集\` / \`提醒\` / \`權限\`），搭配 \`TimerScreen.kt\`、\`PresetsScreen.kt\`、\`RulesAndAlertsScreen.kt\`、\`PermissionGuideScreen.kt\`
- 背景通知控制：通知列支援直接滑除或點擊「關閉」結束背景服務，並可在「提醒」頁切換是否顯示背景常駐倒數通知
- 自訂 App 圖示與音效資源：Adaptive Launcher Icon（\`mipmap-anydpi-v26/ic_launcher*.xml\`）、\`res/drawable/ic_timer_notification.xml\`、\`res/values/{themes,strings}.xml\` 與 4 個 \`res/raw/alert_*.wav\` 提示音
`;

export function buildAndroidProjectEntries(): ZipFileEntry[] {
  return [
    { path: '.github/workflows/build-apk.yml', content: GITHUB_ACTIONS_BUILD_APK_YML },
    { path: 'settings.gradle.kts', content: SETTINGS_GRADLE_KTS },
    { path: 'gradle.properties', content: GRADLE_PROPERTIES },
    { path: 'gradle/wrapper/gradle-wrapper.properties', content: GRADLE_WRAPPER_PROPERTIES },
    { path: 'README.md', content: README_MD },
    { path: 'app/proguard-rules.pro', content: PROGUARD_RULES },
    { path: 'app/src/main/res/values/themes.xml', content: THEMES_XML },
    { path: 'app/src/main/res/values/strings.xml', content: STRINGS_XML },
    {
      path: 'app/src/main/res/drawable/ic_timer_notification.xml',
      content: IC_TIMER_NOTIFICATION_XML,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      content: IC_LAUNCHER_BACKGROUND_XML,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      content: IC_LAUNCHER_FOREGROUND_XML,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      content: IC_LAUNCHER_ADAPTIVE_XML,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      content: IC_LAUNCHER_ADAPTIVE_XML,
    },
    {
      path: 'app/src/main/res/raw/alert_bell.wav',
      content: synthesizePcmWav([880, 1320], 700),
    },
    {
      path: 'app/src/main/res/raw/alert_pulse.wav',
      content: synthesizePcmWav([660, 880, 660, 880], 600),
    },
    {
      path: 'app/src/main/res/raw/alert_chime.wav',
      content: synthesizePcmWav([523.25, 659.25, 783.99], 800),
    },
    {
      path: 'app/src/main/res/raw/alert_beep.wav',
      content: synthesizePcmWav([1046.5, 1046.5], 450),
    },
    ...KOTLIN_PROJECT_FILES.map((file) => ({
      path: file.relativePath,
      content: file.code,
    })),
  ];
}

export function buildAndroidProjectZip(): { bytes: Uint8Array; fileCount: number } {
  const entries = buildAndroidProjectEntries();
  return {
    bytes: buildZipArchive(entries),
    fileCount: entries.length,
  };
}
