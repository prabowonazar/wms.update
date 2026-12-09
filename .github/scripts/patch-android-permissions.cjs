const fs = require('fs');
const path = require('path');

// 1. Patch AndroidManifest.xml with CAMERA & FLASHLIGHT permissions
const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const declarations = [
    { key: 'android.permission.CAMERA', tag: '<uses-permission android:name="android.permission.CAMERA" />' },
    { key: 'android.permission.FLASHLIGHT', tag: '<uses-permission android:name="android.permission.FLASHLIGHT" />' },
    { key: 'android.hardware.camera', tag: '<uses-feature android:name="android.hardware.camera" android:required="false" />' },
    { key: 'android.hardware.camera.autofocus', tag: '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />' },
  ];

  const missingTags = declarations
    .filter((d) => !manifest.includes(`"${d.key}"`))
    .map((d) => d.tag);

  if (missingTags.length > 0) {
    manifest = manifest.replace(
      /<application\b/,
      missingTags.join('\n    ') + '\n\n    <application'
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Patched AndroidManifest.xml with CAMERA permissions.');
  } else {
    console.log('AndroidManifest.xml already contains CAMERA permissions.');
  }
} else {
  console.warn('Warning: AndroidManifest.xml not found at', manifestPath);
}

// 2. Patch MainActivity.java or MainActivity.kt to prompt runtime CAMERA permission on app launch
const javaMain = path.join('android', 'app', 'src', 'main', 'java', 'com', 'scangudang', 'wms', 'MainActivity.java');
const ktMain = path.join('android', 'app', 'src', 'main', 'java', 'com', 'scangudang', 'wms', 'MainActivity.kt');

if (fs.existsSync(javaMain)) {
  const javaCode = [
    'package com.scangudang.wms;',
    '',
    'import android.Manifest;',
    'import android.content.pm.PackageManager;',
    'import android.graphics.Color;',
    'import android.os.Bundle;',
    'import android.view.Window;',
    'import androidx.core.app.ActivityCompat;',
    'import androidx.core.content.ContextCompat;',
    'import androidx.core.view.WindowCompat;',
    'import androidx.core.view.WindowInsetsControllerCompat;',
    'import com.getcapacitor.BridgeActivity;',
    '',
    'public class MainActivity extends BridgeActivity {',
    '  @Override',
    '  public void onCreate(Bundle savedInstanceState) {',
    '    super.onCreate(savedInstanceState);',
    '    try {',
    '      Window window = getWindow();',
    '      WindowCompat.setDecorFitsSystemWindows(window, true);',
    '      window.setStatusBarColor(Color.parseColor("#F4F4F5"));',
    '      window.setNavigationBarColor(Color.parseColor("#F4F4F5"));',
    '      WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());',
    '      if (controller != null) {',
    '        controller.setAppearanceLightStatusBars(true);',
    '        controller.setAppearanceLightNavigationBars(true);',
    '      }',
    '    } catch (Exception ignored) {}',
    '    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {',
    '      ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, 1001);',
    '    }',
    '  }',
    '}',
    '',
  ].join('\n');
  fs.writeFileSync(javaMain, javaCode, 'utf8');
  console.log('Patched MainActivity.java for runtime CAMERA permission prompt and seamless fullscreen bars.');
} else if (fs.existsSync(ktMain)) {
  const ktCode = [
    'package com.scangudang.wms',
    '',
    'import android.Manifest',
    'import android.content.pm.PackageManager',
    'import android.graphics.Color',
    'import android.os.Bundle',
    'import androidx.core.app.ActivityCompat',
    'import androidx.core.content.ContextCompat',
    'import androidx.core.view.WindowCompat',
    'import com.getcapacitor.BridgeActivity',
    '',
    'class MainActivity : BridgeActivity() {',
    '  override fun onCreate(savedInstanceState: Bundle?) {',
    '    super.onCreate(savedInstanceState)',
    '    try {',
    '      WindowCompat.setDecorFitsSystemWindows(window, true)',
    '      window.statusBarColor = Color.parseColor("#F4F4F5")',
    '      window.navigationBarColor = Color.parseColor("#F4F4F5")',
    '      WindowCompat.getInsetsController(window, window.decorView)?.apply {',
    '        isAppearanceLightStatusBars = true',
    '        isAppearanceLightNavigationBars = true',
    '      }',
    '    } catch (_: Exception) {}',
    '    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {',
    '      ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), 1001)',
    '    }',
    '  }',
    '}',
    '',
  ].join('\n');
  fs.writeFileSync(ktMain, ktCode, 'utf8');
  console.log('Patched MainActivity.kt for runtime CAMERA permission prompt and seamless fullscreen bars.');
} else {
  console.warn('Warning: MainActivity not found in android/app/src/main/java/com/scangudang/wms/');
}

// 3. Auto-increment versionCode and versionName on every CI build for seamless in-place APK updates
const runNumber = Math.max(1, parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10) || 1);
const targetVersionCode = 100 + runNumber;
const targetVersionName = `1.0.${runNumber}`;

for (const gradleFile of ['android/app/build.gradle', 'android/app/build.gradle.kts']) {
  if (fs.existsSync(gradleFile)) {
    let gradle = fs.readFileSync(gradleFile, 'utf8');
    const updated = gradle
      .replace(/versionCode\s*=?\s*\d+/, (m) => (m.includes('=') ? `versionCode = ${targetVersionCode}` : `versionCode ${targetVersionCode}`))
      .replace(/versionName\s*=?\s*["'][^"']+["']/, (m) => (m.includes('=') ? `versionName = "${targetVersionName}"` : `versionName "${targetVersionName}"`));
    if (updated !== gradle) {
      fs.writeFileSync(gradleFile, updated, 'utf8');
      console.log(`Patched ${gradleFile}: versionCode=${targetVersionCode}, versionName=${targetVersionName}`);
    }
  }
}

// 4. Replace Capacitor default app icon & splash screen with Fasco Sanwira logo
const androidResSrc = path.join('.github', 'scripts', 'android-res');
const androidResDest = path.join('android', 'app', 'src', 'main', 'res');

if (fs.existsSync(androidResSrc) && fs.existsSync(androidResDest)) {
  const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
  const iconFiles = ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'];

  for (const density of densities) {
    const srcDir = path.join(androidResSrc, `mipmap-${density}`);
    const destDir = path.join(androidResDest, `mipmap-${density}`);
    if (fs.existsSync(srcDir)) {
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of iconFiles) {
        const srcFile = path.join(srcDir, file);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, path.join(destDir, file));
        }
      }
    }
  }

  // Ensure crisp white adaptive icon background
  const valuesDir = path.join(androidResDest, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n',
    'utf8'
  );

  // Point adaptive icons (API 26+) explicitly to our PNG foreground & white background
  const adaptiveXml =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
    '    <background android:drawable="@color/ic_launcher_background"/>\n' +
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n' +
    '</adaptive-icon>\n';

  for (const anyDpiDir of ['mipmap-anydpi-v26', 'mipmap-anydpi-v33']) {
    const fullAnyDpiDir = path.join(androidResDest, anyDpiDir);
    if (anyDpiDir === 'mipmap-anydpi-v26' || fs.existsSync(fullAnyDpiDir)) {
      fs.mkdirSync(fullAnyDpiDir, { recursive: true });
      fs.writeFileSync(path.join(fullAnyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
      fs.writeFileSync(path.join(fullAnyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');
    }
  }

  // Remove Capacitor's default vector foreground XMLs if present so PNG foreground is always used
  for (const obsoleteForeground of [
    path.join(androidResDest, 'drawable', 'ic_launcher_foreground.xml'),
    path.join(androidResDest, 'drawable-v24', 'ic_launcher_foreground.xml'),
  ]) {
    if (fs.existsSync(obsoleteForeground)) {
      fs.unlinkSync(obsoleteForeground);
    }
  }

  // Replace all generated splash.png files with Fasco Sanwira splash screens
  const splashPort = path.join(androidResSrc, 'splash-port.png');
  const splashLand = path.join(androidResSrc, 'splash-land.png');
  if (fs.existsSync(splashPort) && fs.existsSync(splashLand)) {
    const entries = fs.readdirSync(androidResDest, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith('drawable')) {
        const splashTarget = path.join(androidResDest, entry.name, 'splash.png');
        if (fs.existsSync(splashTarget)) {
          const isLand = entry.name.includes('land');
          fs.copyFileSync(isLand ? splashLand : splashPort, splashTarget);
        }
      }
    }
  }

  console.log('Patched Android launcher icons and splash screens with Fasco Sanwira logo.');
} else {
  console.warn('Warning: Android res directory or Fasco icon assets not found.');
}


