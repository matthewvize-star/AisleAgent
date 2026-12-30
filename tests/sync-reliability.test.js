const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const sync = fs.readFileSync(path.join(root, 'household-sync.js'), 'utf8');
const feat = fs.readFileSync(path.join(root, 'aislemate-features.js'), 'utf8');
const manifest = fs.readFileSync(path.join(root, 'shopguide-android/app/src/main/AndroidManifest.xml'), 'utf8');
const main = fs.readFileSync(path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java'), 'utf8');

test('invite link is aisleagent.co.uk, never github.io', () => {
  assert.ok(sync.includes('https://www.aisleagent.co.uk/invite'));
  assert.ok(!sync.includes('matthewvize-star.github.io'));
});
test('partial initial sync attaches listeners (allSettled)', () => {
  assert.ok(sync.includes('Promise.allSettled'));
  assert.ok(sync.includes('attachAllListeners(uid)'));
  assert.ok(sync.includes('scheduleInitialSyncRetry'));
});
test('listener re-attach with backoff', () => {
  assert.ok(sync.includes('scheduleListenerRetry'));
  assert.ok(sync.includes('[5000, 15000, 60000]'));
});
test('honest header status', () => {
  assert.ok(sync.includes('lastSuccessfulSyncAt'));
  assert.ok(sync.includes("'Sync paused'"));
  assert.ok(!sync.includes("isShared ? 'Shared' : 'Synced')") || sync.includes('verified'));
});
test('undo banner dismiss + 8s expiry', () => {
  assert.ok(feat.includes('aria-label", "Dismiss"') || feat.includes('"Dismiss"'));
  assert.ok(feat.includes('8000'));
  assert.ok(feat.includes('clearListUndo'));
});
test('android app link + intent handling', () => {
  assert.ok(manifest.includes('www.aisleagent.co.uk'));
  assert.ok(manifest.includes('autoVerify'));
  assert.ok(main.includes('acceptInviteCode'));
});
test('firebase.json pins named database', () => {
  const fb = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
  assert.strictEqual(fb.firestore[0].database,
    'ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758');
});
