const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const RA = require('../recipe-access.js');
const root = path.resolve(__dirname, '..');
const T0 = 1_700_000_000_000;

test('first 10 minutes from first open are free, then expired', () => {
  const s = RA.ensureFirstOpen({}, T0);
  assert.equal(s.firstOpenAt, T0);
  assert.equal(s.accessUntil, T0 + 10 * 60 * 1000);
  assert.equal(RA.status(s, T0 + 9 * 60 * 1000, { online: true }).allowed, true);
  assert.equal(RA.status(s, T0 + 9 * 60 * 1000, { online: true }).inFreeWindow, true);
  const after = RA.status(s, T0 + 10 * 60 * 1000 + 1, { online: true });
  assert.equal(after.allowed, false);
  assert.equal(after.expired, true);
});

test('rewarded grant adds 10 minutes and stacks', () => {
  let s = RA.ensureFirstOpen({}, T0);
  s = RA.grant(s, T0 + 5 * 60 * 1000); // 5 left + 10 = until T0+20m
  assert.equal(s.accessUntil, T0 + 20 * 60 * 1000);
  s = RA.grant(s, T0 + 30 * 60 * 1000); // expired: from now +10
  assert.equal(s.accessUntil, T0 + 40 * 60 * 1000);
});

test('ad-free unlimited and offline grace; clock rollback cannot extend', () => {
  const s = RA.ensureFirstOpen({}, T0);
  const late = T0 + 60 * 60 * 1000;
  assert.equal(RA.status(s, late, { online: true, adFree: true }).allowed, true);
  const off = RA.status(s, late, { online: false });
  assert.equal(off.allowed, true);
  assert.equal(off.offlineGrace, true);
  const seen = { ...s, lastSeenAt: late };
  assert.equal(RA.status(seen, T0, { online: true }).allowed, false);
  assert.equal(RA.formatRemaining(10 * 60 * 1000), '10m 00s left');
});

test('interstitials disabled in JS, config and native; banner/rewarded remain', async () => {
  const js = await readFile(path.join(root, 'aislemate-features.js'), 'utf8');
  const cfg = await readFile(path.join(root, 'monetization-config.js'), 'utf8');
  const java = await readFile(path.join(root, 'shopguide-android/app/src/main/java/app/aisleagent/shopping/MonetizationManager.java'), 'utf8');
  assert.ok(js.includes('const INTERSTITIALS_ENABLED = false;'));
  assert.ok(!js.includes('nativeMon.showInterstitialAd'));
  assert.ok(!js.includes('Test interstitial'));
  assert.ok(cfg.includes('interstitialsEnabled: false'));
  assert.ok(java.includes('static final boolean INTERSTITIALS_ENABLED = false;'));
  assert.ok(java.includes('if (!INTERSTITIALS_ENABLED) return false;'));
  assert.ok(java.includes('if (!INTERSTITIALS_ENABLED) return;'));
  assert.match(java, /REWARD_FREE_DURATION_MS\s*=\s*10L \* 60L \* 1000L/);
  assert.ok(js.includes('Recipes are free for your first 10 minutes'));
  assert.ok(js.includes('syncRecipesNudge'));
  // No 15-minute grant/copy anywhere in ads code/config/docs (owner: 10+10).
  for (const src of [js, cfg, java]) assert.doesNotMatch(src, /15\s*(min|minute)|fifteen minutes|15L \* 60L|15 \* 60 \* 1000/);
});
