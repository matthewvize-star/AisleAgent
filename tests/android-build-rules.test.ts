import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises';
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

test('MainActivity does not catch unchecked or undeclared GoogleIdTokenParsingException directly', async () => {
  const java = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );

  assert.equal(
    java.includes('catch (GoogleIdTokenParsingException'),
    false,
    'Must not catch GoogleIdTokenParsingException directly because createFrom does not declare it in javac'
  );
  assert.equal(
    java.includes('import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException;'),
    false,
    'Must not import unused GoogleIdTokenParsingException'
  );
  assert.match(
    java,
    /GoogleIdTokenCredential\.createFrom\(credential\.getData\(\)\);[\s\S]*?\}\s*catch\s*\(\s*Exception\s+e\s*\)/
  );
});

test('AAB build prerequisites: all web assets specified in copyWebAssets exist and are non-empty on disk', async () => {
  const gradle = await readFile(
    path.join(__dirname, '../shopguide-android/app/build.gradle'),
    'utf8'
  );

  const match = gradle.match(/include\s+(['"][^'"]+['"](?:,\s*['"][^'"]+['"])*)/);
  assert.ok(match, 'build.gradle must define include list in copyWebAssets');

  const files = match[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter((s) => !s.includes('*'));

  assert.ok(files.length >= 15, `Expected at least 15 assets in include list, found ${files.length}`);

  for (const rel of files) {
    const fullPath = path.join(__dirname, '..', rel);
    const fileStat = await stat(fullPath).catch(() => null);
    assert.ok(fileStat, `Asset ${rel} required by AAB build was not found on disk`);
    assert.ok(fileStat.size > 0, `Asset ${rel} is unexpectedly empty (0 bytes)`);
  }
});

test('AAB build configuration: Gradle targets SDK 36, Java 17, and app.aisleagent.shopping namespace', async () => {
  const gradle = await readFile(
    path.join(__dirname, '../shopguide-android/app/build.gradle'),
    'utf8'
  );
  const manifest = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/AndroidManifest.xml'),
    'utf8'
  );

  assert.match(gradle, /namespace\s+['"]app\.aisleagent\.shopping['"]/);
  assert.match(gradle, /applicationId\s+['"]app\.aisleagent\.shopping['"]/);
  assert.match(gradle, /compileSdk\s+36/);
  assert.match(gradle, /targetSdk\s+36/);
  assert.match(gradle, /sourceCompatibility\s+JavaVersion\.VERSION_17/);
  assert.match(gradle, /targetCompatibility\s+JavaVersion\.VERSION_17/);

  assert.match(manifest, /<application[\s\S]*?android:label=["']AisleAgent["']/);
  assert.match(manifest, /meta-data[\s\S]*?com\.google\.android\.gms\.ads\.APPLICATION_ID/);
});

test('AAB workflow and build script enforce bundleRelease, jarsigner verification, and SHA256 model checksums', async () => {
  const aabSh = await readFile(path.join(__dirname, '../build-aab.sh'), 'utf8');
  const aabYml = await readFile(path.join(__dirname, '../.github/workflows/build-aab.yml'), 'utf8');

  // build-aab.sh must invoke bundleRelease and jarsigner
  assert.match(aabSh, /gradle[\s\S]*?bundleRelease/);
  assert.match(aabSh, /jarsigner\s+-verify/);
  assert.match(aabSh, /dist\/AisleAgent\.aab/);

  // Workflow must verify AAB output and sha256 checksums
  assert.match(aabYml, /sha256sum\s+-c/);
  assert.match(aabYml, /524a37fee9b0955b4694f03dd4a3003535917a1087450024f4f92c8893e4430a/);
  assert.match(aabYml, /test\s+-s\s+dist\/AisleAgent\.aab/);
});

test('Java source files enforce single-declaration lifecycles, balanced syntax, and safe exception catching', async () => {
  const files = [
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java'),
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/PhotoProvider.java'),
  ];

  for (const f of files) {
    const content = await readFile(f, 'utf8');
    const openBraces = (content.match(/\{/g) || []).length;
    const closeBraces = (content.match(/\}/g) || []).length;
    assert.equal(openBraces, closeBraces, `Unbalanced braces in ${path.basename(f)}: { ${openBraces} vs } ${closeBraces}`);

    // Ensure no undeclared checked identity parsing exceptions are caught
    assert.equal(
      content.includes('catch (GoogleIdTokenParsingException'),
      false,
      `Illegal checked exception catch found in ${path.basename(f)}`
    );
  }
});

test('Firestore offline resilience: setLogLevel is silent and testConnection is deferred and online-guarded', async () => {
  const sync = await readFile(path.join(__dirname, '../household-sync.js'), 'utf8');

  assert.match(sync, /setLogLevel\(['"]silent['"]\)/, 'household-sync.js must silence internal Firestore retry errors');
  assert.match(sync, /async function testConnection\(\)\s*\{[\s\S]*?!navigator\.onLine/);
  assert.match(sync, /setTimeout\(\(\)\s*=>\s*\{[\s\S]*?testConnection\(\)/, 'testConnection must be deferred to let IndexedDB settle');
});

test('Android Google Sign-In uses GetSignInWithGoogleOption and clean user-facing error handling', async () => {
  const java = await readFile(
    path.join(__dirname, '../shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'),
    'utf8'
  );
  const sync = await readFile(path.join(__dirname, '../household-sync.js'), 'utf8');

  assert.match(java, /import\s+com\.google\.android\.libraries\.identity\.googleid\.GetSignInWithGoogleOption;/);
  assert.match(java, /new GetSignInWithGoogleOption\.Builder\(BuildConfig\.GOOGLE_WEB_CLIENT_ID\)\.build\(\);/);
  assert.equal(java.includes('GetGoogleIdOption'), false, 'Unused GetGoogleIdOption reference should be removed');

  // Ensure cancellation and no-credential errors return proper codes without leaking raw exception text
  assert.match(
    java,
    /if\s*\(e instanceof GetCredentialCancellationException\)\s*\{\s*deliverGoogleAuthResult\(null,\s*"CANCELLED",\s*"Sign-in cancelled\."\);/
  );
  assert.match(
    java,
    /else if\s*\(e instanceof NoCredentialException\)\s*\{\s*deliverGoogleAuthResult\(null,\s*"NO_CREDENTIAL",\s*"No Google account found on this device\./
  );
  assert.equal(
    java.includes('"Sign-in cancelled: " + e.getMessage()'),
    false,
    'Debug cancellation exception message must not be shown to users'
  );
  assert.equal(
    java.includes('"Google sign-in is unavailable: " + e.getMessage()'),
    false,
    'Debug no-credential exception message must not be shown to users'
  );
  assert.match(sync, /errorCode === 'CANCELLED'/);
});

test('Android google-services.json, build.gradle, and Firebase config share the same web OAuth client ID and package name', async () => {
  const googleServices = JSON.parse(
    await readFile(path.join(__dirname, '../shopguide-android/app/google-services.json'), 'utf8')
  );
  const firebaseCfg = JSON.parse(
    await readFile(path.join(__dirname, '../firebase-applet-config.json'), 'utf8')
  );
  const gradle = await readFile(
    path.join(__dirname, '../shopguide-android/app/build.gradle'),
    'utf8'
  );

  assert.equal(googleServices.project_info?.project_id, firebaseCfg.projectId);
  const client = googleServices.client?.find(
    (c: any) => c?.client_info?.android_client_info?.package_name === 'app.aisleagent.shopping'
  );
  assert.ok(client, 'google-services.json must define an Android client for app.aisleagent.shopping');

  const webOAuth = client.oauth_client?.find((o: any) => o?.client_type === 3);
  assert.ok(webOAuth?.client_id, 'google-services.json must include a type-3 web OAuth client ID');
  assert.equal(webOAuth.client_id, firebaseCfg.oAuthClientId);
  assert.ok(
    gradle.includes(webOAuth.client_id),
    'shopguide-android/app/build.gradle default googleWebClientId must match google-services.json'
  );

  const androidOAuthClients = (client.oauth_client || []).filter((o: any) => o?.client_type === 1);
  assert.ok(
    androidOAuthClients.length >= 1,
    'google-services.json must register at least one Android SHA-1 OAuth client'
  );
});
