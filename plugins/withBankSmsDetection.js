const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');

const KOTLIN_FILES = [
  'BankSmsModule.kt',
  'BankSmsBroadcastReceiver.kt',
  'BankSmsPackage.kt',
];

function ensurePermission(manifest, permissionName) {
  if (!manifest.manifest['uses-permission']) {
    manifest.manifest['uses-permission'] = [];
  }
  const exists = manifest.manifest['uses-permission'].some(
    (item) => item?.$?.['android:name'] === permissionName
  );
  if (!exists) {
    manifest.manifest['uses-permission'].push({
      $: { 'android:name': permissionName },
    });
  }
}

function withBankSmsDetection(config, props = {}) {
  const enableAutoSmsPermissions = props.enableAutoSmsPermissions !== false;

  // 1. Add Android SMS permissions & BroadcastReceiver when enabled in build config
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults;
    if (!enableAutoSmsPermissions) {
      return modConfig;
    }

    ensurePermission(manifest, 'android.permission.READ_SMS');
    ensurePermission(manifest, 'android.permission.RECEIVE_SMS');

    const application = manifest.manifest.application?.[0];
    if (application) {
      if (!application.receiver) {
        application.receiver = [];
      }
      const receiverName = '.sms.BankSmsBroadcastReceiver';
      const alreadyAdded = application.receiver.some(
        (r) => r?.$?.['android:name'] === receiverName
      );
      if (!alreadyAdded) {
        application.receiver.push({
          $: {
            'android:name': receiverName,
            'android:exported': 'true',
            'android:permission': 'android.permission.BROADCAST_SMS',
          },
          'intent-filter': [
            {
              $: { 'android:priority': '999' },
              action: [
                {
                  $: { 'android:name': 'android.provider.Telephony.SMS_RECEIVED' },
                },
              ],
            },
          ],
        });
      }
    }
    return modConfig;
  });

  // 2. Copy Kotlin SMS native files into android/app/src/main/java/<pkg>/sms/
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const platformProjectRoot = modConfig.modRequest.platformProjectRoot;
      const packageName = modConfig.android?.package || 'com.myfinance.app';
      const packagePath = packageName.replace(/\./g, path.sep);

      const srcDir = path.join(projectRoot, 'plugins', 'android-sms');
      const destDir = path.join(
        platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        packagePath,
        'sms'
      );
      fs.mkdirSync(destDir, { recursive: true });

      for (const fileName of KOTLIN_FILES) {
        const srcFile = path.join(srcDir, fileName);
        const destFile = path.join(destDir, fileName);
        if (fs.existsSync(srcFile)) {
          let content = fs.readFileSync(srcFile, 'utf8');
          content = content.replace(/^package\s+com\.myfinance\.app\.sms/m, `package ${packageName}.sms`);
          fs.writeFileSync(destFile, content, 'utf8');
        }
      }
      return modConfig;
    },
  ]);

  // 3. Register BankSmsPackage in MainApplication.kt
  config = withMainApplication(config, (modConfig) => {
    const packageName = modConfig.android?.package || 'com.myfinance.app';
    let contents = modConfig.modResults.contents;
    const importLine = `import ${packageName}.sms.BankSmsPackage`;

    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/,
        `$1\n${importLine}\n`
      );
    }

    if (!contents.includes('BankSmsPackage()')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(BankSmsPackage())`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
}

module.exports = withBankSmsDetection;
