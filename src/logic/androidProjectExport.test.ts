import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidProjectEntries,
  buildAndroidProjectZip,
  synthesizePcmWav,
} from './androidProjectExport';

test('synthesizePcmWav produces a valid RIFF/WAVE PCM header and non-empty audio samples', () => {
  const wav = synthesizePcmWav([880, 1320], 500, 16000);
  const ascii = (start: number, len: number) =>
    String.fromCharCode(...wav.slice(start, start + len));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(ascii(36, 4), 'data');
  assert.equal(wav.length, 44 + 8000 * 2);
});

test('exported Android project includes standard root Gradle files, omits custom gradlew scripts, and passes ZIP structure checks', () => {
  const entries = buildAndroidProjectEntries();
  const paths = new Set(entries.map((e) => e.path));

  // Verify no duplicate paths
  assert.equal(paths.size, entries.length);

  // Critical root Gradle configuration files for Android Studio
  assert.ok(paths.has('build.gradle.kts'), 'missing root build.gradle.kts');
  assert.ok(paths.has('settings.gradle.kts'), 'missing settings.gradle.kts');
  assert.ok(paths.has('gradle.properties'), 'missing gradle.properties');
  assert.ok(
    paths.has('gradle/wrapper/gradle-wrapper.properties'),
    'missing gradle-wrapper.properties'
  );

  // Ensure custom buggy gradlew scripts are NOT emitted
  assert.equal(paths.has('gradlew.bat'), false, 'should not ship custom gradlew.bat');
  assert.equal(paths.has('gradlew'), false, 'should not ship custom gradlew');

  // App module & resources
  assert.ok(paths.has('app/build.gradle.kts'), 'missing app/build.gradle.kts');
  assert.ok(paths.has('app/proguard-rules.pro'), 'missing app/proguard-rules.pro');
  assert.ok(paths.has('app/src/main/AndroidManifest.xml'), 'missing AndroidManifest.xml');
  assert.ok(paths.has('app/src/main/res/values/themes.xml'), 'missing themes.xml');
  assert.ok(
    paths.has('app/src/main/res/drawable/ic_timer_notification.xml'),
    'missing ic_timer_notification.xml'
  );
  assert.ok(paths.has('app/src/main/res/raw/alert_bell.wav'), 'missing alert_bell.wav');
  assert.ok(paths.has('app/src/main/res/raw/alert_pulse.wav'), 'missing alert_pulse.wav');
  assert.ok(paths.has('app/src/main/res/raw/alert_chime.wav'), 'missing alert_chime.wav');
  assert.ok(paths.has('app/src/main/res/raw/alert_beep.wav'), 'missing alert_beep.wav');

  // Verify 4-tab bottom navigation & full in-app settings screens in Kotlin sources
  const byPath = new Map(entries.map((e) => [e.path, e.content]));
  const mainActivity = String(byPath.get('app/src/main/java/com/cyclepulse/timer/MainActivity.kt') ?? '');
  assert.ok(mainActivity.includes('NavigationBar'), 'MainActivity must include bottom NavigationBar');
  assert.ok(mainActivity.includes('"計時"') && mainActivity.includes('"預設集"') && mainActivity.includes('"提醒"') && mainActivity.includes('"權限"'), 'MainActivity must include all 4 tabs');
  assert.ok(paths.has('app/src/main/java/com/cyclepulse/timer/ui/PresetsScreen.kt'), 'missing PresetsScreen.kt');
  assert.ok(paths.has('app/src/main/java/com/cyclepulse/timer/ui/RulesAndAlertsScreen.kt'), 'missing RulesAndAlertsScreen.kt');

  const presetRepo = String(byPath.get('app/src/main/java/com/cyclepulse/timer/data/PresetRepository.kt') ?? '');
  assert.ok(presetRepo.includes('import androidx.lifecycle.ViewModelProvider'), 'PresetRepository missing ViewModelProvider import');
  assert.ok(presetRepo.includes('import com.cyclepulse.timer.alert.AlertManager'), 'PresetRepository missing AlertManager import');
  assert.ok(presetRepo.includes('import com.cyclepulse.timer.domain.model.*'), 'PresetRepository missing domain model wildcard import');

  const appGradle = String(byPath.get('app/build.gradle.kts') ?? '');
  assert.ok(appGradle.includes('material-icons-extended'), 'app/build.gradle.kts missing material-icons-extended');

  // Verify custom Adaptive Launcher Icon files and AndroidManifest icon wiring
  assert.ok(paths.has('app/src/main/res/drawable/ic_launcher_background.xml'), 'missing ic_launcher_background.xml');
  assert.ok(paths.has('app/src/main/res/drawable/ic_launcher_foreground.xml'), 'missing ic_launcher_foreground.xml');
  assert.ok(paths.has('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), 'missing mipmap ic_launcher.xml');
  assert.ok(paths.has('app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml'), 'missing mipmap ic_launcher_round.xml');
  const manifest = String(byPath.get('app/src/main/AndroidManifest.xml') ?? '');
  assert.ok(manifest.includes('android:icon="@mipmap/ic_launcher"'), 'Manifest missing android:icon');
  assert.ok(manifest.includes('android:roundIcon="@mipmap/ic_launcher_round"'), 'Manifest missing android:roundIcon');

  // Verify Reset button single-line fix in TimerScreen.kt
  const timerScreen = String(byPath.get('app/src/main/java/com/cyclepulse/timer/ui/TimerScreen.kt') ?? '');
  assert.ok(timerScreen.includes('maxLines = 1') && timerScreen.includes('softWrap = false'), 'TimerScreen buttons must prevent wrapping');
  assert.ok(timerScreen.includes('contentPadding = PaddingValues(horizontal = 10.dp'), 'TimerScreen reset button must use compact horizontal contentPadding');

  // Verify dismissible & toggleable background notification
  const fgs = String(byPath.get('app/src/main/java/com/cyclepulse/timer/service/TimerForegroundService.kt') ?? '');
  assert.ok(fgs.includes('ACTION_STOP_SERVICE'), 'TimerForegroundService missing ACTION_STOP_SERVICE');
  assert.ok(fgs.includes('setDeleteIntent('), 'Notification missing swipe-to-dismiss deleteIntent');
  assert.ok(fgs.includes('.setOngoing(false)'), 'Notification should be dismissible (setOngoing(false))');
  assert.ok(fgs.includes('START_NOT_STICKY'), 'TimerForegroundService should return START_NOT_STICKY');
  const rulesScreen = String(byPath.get('app/src/main/java/com/cyclepulse/timer/ui/RulesAndAlertsScreen.kt') ?? '');
  assert.ok(rulesScreen.includes('showOngoingNotification'), 'RulesAndAlertsScreen missing background notification toggle');
  assert.ok(rulesScreen.includes('CompactStepperRow') && rulesScreen.includes('OutlinedIconButton'), 'RulesAndAlertsScreen must use compact minus/value/plus stepper');
  assert.ok(rulesScreen.includes('1800') && rulesScreen.includes('.5 小時'), 'RulesAndAlertsScreen must support 0.5-hour precision');
  assert.equal(rulesScreen.includes('"-5"') || rulesScreen.includes('"+5"'), false, 'RulesAndAlertsScreen must not have clipped -5/+5 buttons');

  // Verify GitHub Actions cloud APK build + Release workflow
  assert.ok(paths.has('.github/workflows/build-apk.yml'), 'missing GitHub Actions workflow');
  const workflow = String(byPath.get('.github/workflows/build-apk.yml') ?? '');
  assert.ok(workflow.includes("gradle-version: '8.10.2'"), 'workflow must pin Gradle 8.10.2');
  assert.ok(workflow.includes('gradle :app:assembleDebug'), 'workflow must run assembleDebug');
  assert.ok(workflow.includes('CyclePulse.apk'), 'workflow must publish CyclePulse.apk');
  assert.ok(workflow.includes('${{ secrets.DEBUG_KEYSTORE_BASE64 }}'), 'workflow env secret must render cleanly');
  assert.ok(workflow.includes('${{ secrets.GDRIVE_FOLDER_ID }}'), 'workflow missing GDRIVE_FOLDER_ID');
  assert.ok(workflow.includes('${{ secrets.GDRIVE_SA_JSON }}'), 'workflow missing GDRIVE_SA_JSON');
  assert.equal(/if:\s*.*secrets\./.test(workflow), false, 'GitHub Actions forbids secrets in step if expressions');
  assert.equal(workflow.includes('\\$'), false, 'workflow must not contain stray backslash-dollar');

  // Ensure no accidental stray backslash-dollar in exported Kotlin files
  for (const entry of entries) {
    if (entry.path.endsWith('.kt') && typeof entry.content === 'string') {
      assert.equal(entry.content.includes('\\$'), false, `stray backslash-dollar in ${entry.path}`);
    }
  }

  // Ensure files sit cleanly at archive root (no double nesting)
  for (const p of paths) {
    assert.equal(p.startsWith('CyclePulse-Android/'), false, `unexpected prefix on ${p}`);
  }

  // Verify final ZIP binary header & EOCD
  const { bytes, fileCount } = buildAndroidProjectZip();
  assert.equal(fileCount, entries.length);
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(bytes.length - 12, true), entries.length);
});
