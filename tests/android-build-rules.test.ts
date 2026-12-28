import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const withWorkManagerKeepRules = require('../plugins/withWorkManagerKeepRules');

test('Android prebuild preserves WorkManager constructors without duplicating rules', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'aislemate-android-rules-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'app'));
  const file = path.join(root, 'app', 'proguard-rules.pro');
  await writeFile(file, '# Existing app rules\n');

  const config = withWorkManagerKeepRules({ name: 'test', slug: 'test' });
  const mod = { modRequest: { platformProjectRoot: root } };
  await config.mods.android.dangerous(mod);
  const first = await readFile(file, 'utf8');
  await config.mods.android.dangerous(mod);
  const second = await readFile(file, 'utf8');

  assert.equal(first, second);
  assert.match(second, /^# Existing app rules$/m);
  for (const rule of [
    '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
    '-keep class * extends androidx.work.InputMerger { <init>(); }',
  ]) {
    assert.equal(second.split('\n').filter((line) => line === rule).length, 1);
  }
});

test('MainActivity and build.gradle enforce valid Play Core in-app update packages, dependencies, and imports', async () => {
  const java = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );
  const gradle = await readFile(
    path.join(__dirname, '../shopguide-android/app/build.gradle'),
    'utf8'
  );

  // Prohibit obsolete or non-existent Play packages that fail javac
  assert.equal(
    java.includes('com.google.android.play.core.appupdate.model'),
    false,
    'MainActivity must not reference non-existent package com.google.android.play.core.appupdate.model'
  );
  assert.equal(
    java.includes('com.google.android.play.core.tasks'),
    false,
    'MainActivity must not reference legacy com.google.android.play.core.tasks (use com.google.android.gms.tasks)'
  );

  // Assert correct modern Play Core and GMS tasks imports
  assert.match(java, /import\s+com\.google\.android\.gms\.tasks\.Task;/);
  assert.match(java, /import\s+com\.google\.android\.play\.core\.appupdate\.AppUpdateManager;/);
  assert.match(java, /import\s+com\.google\.android\.play\.core\.appupdate\.AppUpdateInfo;/);
  assert.match(java, /import\s+com\.google\.android\.play\.core\.install\.model\.AppUpdateType;/);
  assert.match(java, /import\s+com\.google\.android\.play\.core\.install\.model\.UpdateAvailability;/);

  // Assert build.gradle includes required standalone Play update and Tasks libraries
  assert.match(gradle, /'com\.google\.android\.play:app-update:2\.1\.0'/);
  assert.match(gradle, /'com\.google\.android\.gms:play-services-tasks:18\.2\.0'/);
});

test('MainActivity lifecycle methods have exactly one definition (no duplicate onResume)', async () => {
  const java = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );

  const lifecycleMethods = [
    'onResume',
    'onPause',
    'onDestroy',
    'onCreate',
    'onStart',
    'onStop',
    'onActivityResult',
    'onRequestPermissionsResult',
    'onConfigurationChanged',
  ];

  for (const method of lifecycleMethods) {
    const regex = new RegExp(`(?:public|protected|private)\\s+(?:void|boolean)\\s+${method}\\s*\\(`, 'g');
    const matches = java.match(regex) || [];
    assert.equal(
      matches.length <= 1,
      true,
      `Lifecycle method ${method} must not be defined multiple times in MainActivity (found ${matches.length})`
    );
  }

  // Specifically ensure onResume exists exactly once
  const onResumeMatches = java.match(/(?:public|protected)\s+void\s+onResume\s*\(/g) || [];
  assert.equal(onResumeMatches.length, 1, 'onResume must have exactly one definition in MainActivity');

  // Verify onResume handles webView, monetization, and update resume checks
  const onResumeStart = java.indexOf('void onResume(');
  const onPauseStart = java.indexOf('void onPause(');
  assert.ok(onResumeStart >= 0 && onPauseStart > onResumeStart);
  const onResumeBody = java.slice(onResumeStart, onPauseStart);
  assert.ok(onResumeBody.includes('webView.onResume()'));
  assert.ok(onResumeBody.includes('monetization.onResume()'));
  assert.ok(onResumeBody.includes('appUpdateManager'));
  assert.ok(onResumeBody.includes('DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS'));
});

test('MainActivity handles UPDATE_REQ_CODE in onActivityResult and initializes app update check', async () => {
  const java = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );

  assert.match(java, /UPDATE_REQ_CODE\s*=\s*\d+;/);
  assert.match(java, /checkForAppUpdate\(\);/);
  assert.match(java, /if\s*\(requestCode\s*==\s*UPDATE_REQ_CODE\)/);
  assert.match(java, /appUpdateManager\.startUpdateFlowForResult/);
});

