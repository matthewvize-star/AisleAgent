const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const RecipeAccess = require("../recipe-access.js");

const root = path.resolve(__dirname, "..");

test("recipe-access.js is included in index.html, server.js, sw.js, build.gradle, and MainActivity.java", () => {
  assert.ok(fs.readFileSync(path.join(root, "index.html"), "utf8").includes('src="recipe-access.js"'));
  assert.ok(fs.readFileSync(path.join(root, "server.js"), "utf8").includes('"/recipe-access.js"'));
  assert.ok(fs.readFileSync(path.join(root, "sw.js"), "utf8").includes('"./recipe-access.js"'));
  assert.ok(fs.readFileSync(path.join(root, "shopguide-android/app/build.gradle"), "utf8").includes("'recipe-access.js'"));
  assert.ok(
    fs.readFileSync(
      path.join(root, "shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java"),
      "utf8"
    ).includes('"recipe-access.js"')
  );
});

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const BASE = Date.UTC(2026, 11, 31, 10, 0, 0);

test("constants and storage persistence match confirmed owner rules", () => {
  assert.equal(RecipeAccess.STORAGE_KEY, "aislemate-recipe-access-v1");
  assert.equal(RecipeAccess.WINDOW_MS, 5 * MIN);
  assert.equal(RecipeAccess.REWARD_MS, 5 * MIN);
  assert.equal(RecipeAccess.GRACE_MS, 20 * 1000);
  assert.equal(RecipeAccess.MIN_GAP_MS, 5 * MIN);
  assert.equal(RecipeAccess.FULLSCREEN_GAP_MS, 5 * MIN);
  assert.equal(RecipeAccess.AUTO_GRANT_COOLDOWN_MS, 0);
  assert.equal(RecipeAccess.OFFER_SUPPRESS_MS, 0);

  const store = makeMemoryStorage();
  const s = RecipeAccess.ensureFirstOpen(RecipeAccess.load(store, BASE), BASE);
  RecipeAccess.save(s, store, BASE);
  const reloaded = RecipeAccess.load(store, BASE);
  assert.equal(reloaded.remainingMs, 5 * MIN);
  assert.equal(reloaded.isFirstSession, false);
  assert.equal(reloaded.migrationGracePending, false);
});

test("first open and existing-user 5-minute window both trigger rewarded offer and exit interstitial once expired", () => {
  let first = RecipeAccess.ensureFirstOpen(null, BASE, { existingUser: false });
  first = RecipeAccess.enterRecipes(first, BASE);
  first = RecipeAccess.advance(first, 2 * MIN, BASE + 2 * MIN);
  first = RecipeAccess.advance(first, 2 * MIN, BASE + 4 * MIN);
  first = RecipeAccess.advance(first, 2 * MIN, BASE + 6 * MIN);
  assert.equal(first.debtArmed, true);
  assert.equal(RecipeAccess.shouldOfferRewarded(first, BASE + 6 * MIN, { online: true }), true);
  assert.equal(
    RecipeAccess.decideLeave(first, { preloaded: true, online: true, destination: "list" }, BASE + 6 * MIN).show,
    true
  );

  let existing = RecipeAccess.ensureFirstOpen(null, BASE, { existingUser: true });
  existing = RecipeAccess.enterRecipes(existing, BASE);
  existing = RecipeAccess.advance(existing, 2 * MIN, BASE + 2 * MIN);
  existing = RecipeAccess.advance(existing, 2 * MIN, BASE + 4 * MIN);
  existing = RecipeAccess.advance(existing, 2 * MIN, BASE + 6 * MIN);
  const migDec = RecipeAccess.decideLeave(existing, { preloaded: true, online: true, destination: "list" }, BASE + 6 * MIN);
  assert.equal(migDec.show, true);
  assert.equal(migDec.reason, "expired_leave");
});

test("5-minute window expires once, enforces 20s grace, 5m interstitial/fullscreen gap, third expiry eligible, and kill switch", () => {
  let s = RecipeAccess.ensureFirstOpen(null, BASE, { existingUser: false });
  // Second launch clears first-session exemption.
  s = RecipeAccess.clearDebtOnLaunch(s, BASE);
  s = RecipeAccess.enterRecipes(s, BASE);

  // Expire 5 minutes across valid ticks.
  s = RecipeAccess.advance(s, 2 * MIN, BASE + 2 * MIN);
  s = RecipeAccess.advance(s, 2 * MIN, BASE + 4 * MIN);
  s = RecipeAccess.advance(s, 1 * MIN, BASE + 5 * MIN);
  assert.equal(s.remainingMs, 0);
  assert.equal(s.debtArmed, true);

  // Kill switch off blocks interstitial cleanly.
  const killed = RecipeAccess.decideLeave(
    s,
    { preloaded: true, online: true, recipesInterstitialEnabled: false, destination: "list" },
    BASE + 6 * MIN
  );
  assert.equal(killed.show, false);
  assert.equal(killed.reason, "kill_switch_off");

  // Not preloaded / offline skips without wiping owed debt.
  const notReady = RecipeAccess.decideLeave(s, { preloaded: false, online: true, destination: "list" }, BASE + 6 * MIN);
  assert.equal(notReady.reason, "not_ready_or_offline");
  assert.equal(notReady.forgive, false);
  const offline = RecipeAccess.decideLeave(s, { preloaded: true, online: false, destination: "list" }, BASE + 6 * MIN);
  assert.equal(offline.reason, "not_ready_or_offline");
  assert.equal(offline.forgive, false);

  // Ready & deliberate tap -> show #1!
  const dec1 = RecipeAccess.decideLeave(s, { preloaded: true, online: true, deliberateTabTap: true, destination: "list" }, BASE + 6 * MIN);
  assert.equal(dec1.show, true);
  assert.equal(dec1.reason, "expired_leave");

  // Record shown #1 -> banks 5m quiet period without burning outside Recipes.
  s = RecipeAccess.recordInterstitialShown(s, BASE + 6 * MIN);
  assert.equal(s.interstitialsToday, 1);
  assert.equal(s.debtArmed, false);
  assert.equal(s.bankedMs, 5 * MIN);

  // Immediate re-decide is blocked (already shown / no debt).
  assert.equal(
    RecipeAccess.decideLeave(s, { preloaded: true, online: true, destination: "list" }, BASE + 6 * MIN).show,
    false
  );

  // Re-enter Recipes immediately -> banked +5 activates.
  const t2 = BASE + 6 * MIN;
  s = RecipeAccess.enterRecipes(s, t2);
  assert.equal(s.bankedMs, 0);
  assert.equal(s.remainingMs, 5 * MIN);

  // Armed debt only 4m after interstitial #1 -> blocked by 5m min_gap without forgiving debt.
  const debtAt4m = { ...s, remainingMs: 0, debtArmed: true, shownForExpiry: false, entryElapsedMs: 25 * 1000 };
  const gapDec = RecipeAccess.decideLeave(debtAt4m, { preloaded: true, online: true, destination: "list" }, t2 + 4 * MIN);
  assert.equal(gapDec.reason, "min_gap");
  assert.equal(gapDec.forgive, false);

  // After 5m elapses, interstitial #2 is allowed immediately.
  s = RecipeAccess.advance(s, 2 * MIN, t2 + 2 * MIN);
  s = RecipeAccess.advance(s, 2 * MIN, t2 + 4 * MIN);
  s = RecipeAccess.advance(s, 1 * MIN, t2 + 5 * MIN);
  const dec2 = RecipeAccess.decideLeave(s, { preloaded: true, online: true, destination: "list" }, t2 + 5 * MIN);
  assert.equal(dec2.show, true);
  s = RecipeAccess.recordInterstitialShown(s, t2 + 5 * MIN);
  assert.equal(s.interstitialsToday, 2);

  // Hopping out in < 20s after entering already-expired skips temporarily (grace_hop) without wiping debtArmed.
  const t3 = t2 + 12 * MIN;
  s = RecipeAccess.enterRecipes(s, t3);
  s = RecipeAccess.advance(s, 2 * MIN, t3 + 2 * MIN);
  s = RecipeAccess.advance(s, 2 * MIN, t3 + 4 * MIN);
  s = RecipeAccess.advance(s, 1 * MIN, t3 + 5 * MIN);
  s = RecipeAccess.leaveRecipesState(s, t3 + 5 * MIN);
  s = RecipeAccess.enterRecipes(s, t3 + 6 * MIN);
  s = RecipeAccess.advance(s, 10 * 1000, t3 + 6 * MIN + 10 * 1000);
  const hop = RecipeAccess.decideLeave(s, { preloaded: true, online: true, destination: "list" }, t3 + 6 * MIN + 10 * 1000);
  assert.equal(hop.reason, "grace_hop");
  assert.equal(hop.forgive, false);

  // Recent full-screen ad within 5m blocks interstitial without wiping debt.
  s = RecipeAccess.recordFullScreenAd(s, t3 + 3 * MIN);
  s = RecipeAccess.advance(s, 15 * 1000, t3 + 6 * MIN + 25 * 1000);
  const fsGap = RecipeAccess.decideLeave(s, { preloaded: true, online: true, destination: "list" }, t3 + 6 * MIN + 25 * 1000);
  assert.equal(fsGap.reason, "fullscreen_gap");
  assert.equal(fsGap.forgive, false);

  // After the 5m fullscreen gap passes, interstitial #3 is allowed.
  const t4 = t3 + 8 * MIN + 1000;
  const dec3 = RecipeAccess.decideLeave(s, { preloaded: true, online: true, destination: "list" }, t4);
  assert.equal(dec3.show, true);
  s = RecipeAccess.recordInterstitialShown(s, t4);
  assert.equal(s.interstitialsToday, 3);
});

test("banked reward starts on next Recipes entry and does not burn while shopping", () => {
  let s = RecipeAccess.defaultState(BASE);
  s = RecipeAccess.grant(s, 5 * MIN, BASE, { bankOnly: true });
  assert.equal(s.bankedMs, 5 * MIN);
  assert.equal(s.remainingMs, 0);

  // Time spent outside Recipes never consumes banked time.
  s = RecipeAccess.advance(s, 2 * MIN, BASE + 2 * MIN);
  assert.equal(s.bankedMs, 5 * MIN);

  // Entering Recipes activates banked time.
  s = RecipeAccess.enterRecipes(s, BASE + 30 * MIN);
  assert.equal(s.bankedMs, 0);
  assert.equal(s.remainingMs, 5 * MIN);
});

test("no repeat free auto-grant, permanent debt across restarts, no 12h decline suppress, first add bonus, and clock safety", () => {
  let s = RecipeAccess.ensureFirstOpen(null, BASE, { existingUser: false });
  s = RecipeAccess.clearDebtOnLaunch(s, BASE + MIN);
  s = RecipeAccess.enterRecipes(s, BASE + MIN);
  s = RecipeAccess.advance(s, 2 * MIN, BASE + 3 * MIN);
  s = RecipeAccess.advance(s, 2 * MIN, BASE + 5 * MIN);
  s = RecipeAccess.advance(s, 1 * MIN, BASE + 6 * MIN);
  assert.equal(s.debtArmed, true);
  assert.equal(RecipeAccess.shouldOfferRewarded(s, BASE + 6 * MIN, { online: true }), true);

  // Declining does NOT suppress the offer on subsequent Recipes visits.
  s = RecipeAccess.markRewardedDeclined(s, BASE + 6 * MIN);
  assert.equal(RecipeAccess.shouldOfferRewarded(s, BASE + 7 * MIN, { online: true }), true);

  // Force-close / restart carries debtArmed forward and grants no new free window even 24h later.
  s = RecipeAccess.clearDebtOnLaunch(s, BASE + 24 * HOUR);
  assert.equal(s.debtArmed, true);
  assert.equal(s.remainingMs, 0);
  s = RecipeAccess.enterRecipes(s, BASE + 24 * HOUR);
  assert.equal(s.remainingMs, 0);
  assert.equal(s.debtArmed, true);

  // No free auto-grant even with debtArmed = false and 48h elapsed.
  const noDebt = { ...s, debtArmed: false, shownForExpiry: true, remainingMs: 0, bankedMs: 0 };
  const afterReenter = RecipeAccess.enterRecipes(noDebt, BASE + 48 * HOUR);
  assert.equal(afterReenter.remainingMs, 0);

  // First recipe add grants +5m once only.
  const r1 = RecipeAccess.recordFirstRecipeAdd(s, BASE + 24 * HOUR + MIN);
  assert.equal(r1.granted, true);
  assert.equal(r1.state.remainingMs, 5 * MIN);
  const r2 = RecipeAccess.recordFirstRecipeAdd(r1.state, BASE + 24 * HOUR + 2 * MIN);
  assert.equal(r2.granted, false);
  assert.equal(r2.state.remainingMs, 4 * MIN);

  // Negative tick (clock rollback) does not corrupt remainingMs.
  const afterBack = RecipeAccess.advance(r2.state, -3 * MIN, BASE + 24 * HOUR);
  assert.equal(afterBack.remainingMs, 4 * MIN);

  // A long elapsed interval expires the wall-clock window.
  const afterJump = RecipeAccess.advance(r2.state, 10 * MIN, BASE + 24 * HOUR + 20 * MIN);
  assert.equal(afterJump.remainingMs, 0);
  assert.equal(afterJump.debtArmed, true);

  // Countdown timer formatting for the Recipes tab (m:ss).
  assert.equal(RecipeAccess.formatTimer(5 * MIN), "5:00");
  assert.equal(RecipeAccess.formatTimer(4 * MIN + 59 * 1000), "4:59");
  assert.equal(RecipeAccess.formatTimer(61 * 1000), "1:01");
  assert.equal(RecipeAccess.formatTimer(900), "0:01");
  assert.equal(RecipeAccess.formatTimer(0), "0:00");
});

test("What's for dinner grants 3 free suggestions, counts only genuinely new picks, allows unlimited +3 top-ups, grants +3 once/day on no-fill, and bypasses when adFree", () => {
  const store = makeMemoryStorage();
  assert.equal(RecipeAccess.TEA_FREE_LIMIT, 3);
  assert.equal(RecipeAccess.TEA_TOP_UP_AMOUNT, 3);
  assert.equal(RecipeAccess.TEA_STORAGE_KEY, "aislemate-tea-credits-v2");

  let tea = RecipeAccess.loadTeaState(store);
  assert.deepEqual(tea, { version: 1, credits: 3, noFillGrantDay: "" });
  assert.equal(RecipeAccess.shouldShowTeaPopup(tea, false), false);

  // Duplicates, errors, reopens, back, and add-to-list do NOT count as new suggestions.
  const ignored = RecipeAccess.consumeTeaCreditOnNewSuggestion(tea, { adFree: false, isGenuinelyNew: false });
  assert.equal(ignored.consumed, false);
  assert.equal(ignored.state.credits, 3);

  // 3 genuinely new dinner suggestions spend 3 -> 2 -> 1 -> 0 credits; popup STILL not shown at 0 until pressed again.
  for (let remaining = 2; remaining >= 0; remaining--) {
    const res = RecipeAccess.consumeTeaCreditOnNewSuggestion(tea, { adFree: false, isGenuinelyNew: true });
    assert.equal(res.consumed, true);
    assert.equal(res.state.credits, remaining);
    tea = RecipeAccess.saveTeaState(res.state, store);
  }
  assert.equal(RecipeAccess.loadTeaState(store).credits, 0);
  assert.equal(RecipeAccess.shouldShowTeaPopup(tea, false), true);

  // Watching rewarded advert grants +3 top-up; can be repeated unlimited times whenever credits hit 0.
  const topUp1 = RecipeAccess.grantTeaTopUp(tea, 3);
  assert.equal(topUp1.granted, 3);
  assert.equal(topUp1.state.credits, 3);
  tea = RecipeAccess.saveTeaState(topUp1.state, store);
  assert.equal(RecipeAccess.shouldShowTeaPopup(tea, false), false);

  // Serve 1 -> 2 -> 3 from top-up until credits hit 0 again.
  for (let i = 0; i < 3; i++) {
    tea = RecipeAccess.consumeTeaCreditOnNewSuggestion(tea, { adFree: false, isGenuinelyNew: true }).state;
  }
  assert.equal(tea.credits, 0);
  assert.equal(RecipeAccess.shouldShowTeaPopup(tea, false), true);

  // Second top-up works identically (unlimited top-ups).
  const topUp2 = RecipeAccess.grantTeaTopUp(tea, 3);
  assert.equal(topUp2.state.credits, 3);

  // Online rewarded no-fill grants +3 once per calendar day, then refuses repeat on same day, resets next day.
  const nf1 = RecipeAccess.grantTeaNoFillOnce({ version: 1, credits: 0, noFillGrantDay: "" }, BASE);
  assert.equal(nf1.granted, true);
  assert.equal(nf1.state.credits, 3);
  assert.equal(nf1.state.noFillGrantDay, RecipeAccess.localDayKey(BASE));

  const zeroAgainSameDay = { ...nf1.state, credits: 0 };
  const nf2 = RecipeAccess.grantTeaNoFillOnce(zeroAgainSameDay, BASE + 2 * HOUR);
  assert.equal(nf2.granted, false);
  assert.equal(nf2.reason, "already_granted_today");
  assert.equal(nf2.state.credits, 0);

  const nfNextDay = RecipeAccess.grantTeaNoFillOnce(zeroAgainSameDay, BASE + 24 * HOUR);
  assert.equal(nfNextDay.granted, true);
  assert.equal(nfNextDay.state.credits, 3);

  // Ad-free (£1.49/month) subscribers: unlimited, never blocked, never spend credits.
  assert.equal(RecipeAccess.shouldShowTeaPopup(zeroAgainSameDay, true), false);
  const adFreeStep = RecipeAccess.consumeTeaCreditOnNewSuggestion(tea, { adFree: true, isGenuinelyNew: true });
  assert.equal(adFreeStep.consumed, false);
  assert.equal(adFreeStep.state.credits, 0);
});

test("clock runs across all tabs and grants stack with elapsed time deducted", () => {
  let s = RecipeAccess.ensureFirstOpen(null, BASE);
  assert.equal(s.remainingMs, 5 * MIN);

  // Even outside Recipes (inRecipes: false), foreground advance counts down the clock
  s = RecipeAccess.leaveRecipesState(s, BASE);
  assert.equal(s.inRecipes, false);
  s = RecipeAccess.advance(s, 39 * 1000, BASE + 39 * 1000, { foreground: true });
  assert.equal(s.remainingMs, 5 * MIN - 39 * 1000); // 4:21 remaining!
  assert.equal(RecipeAccess.formatTimer(s.remainingMs), "4:21");

  // Granting rewarded time outside Recipes stacks directly to remainingMs
  s = RecipeAccess.grant(s, 5 * MIN, BASE + 40 * 1000);
  assert.equal(s.remainingMs, 10 * MIN - 40 * 1000);
  assert.equal(RecipeAccess.formatTimer(s.remainingMs), "9:20");

  // Clock continues to run
  s = RecipeAccess.advance(s, 21 * 1000, BASE + 61 * 1000, { foreground: true });
  assert.equal(RecipeAccess.formatTimer(s.remainingMs), "8:59");
});

test("active time elapses while backgrounded or closed; banked time survives until Recipes", () => {
  const store = makeMemoryStorage();
  let s = RecipeAccess.ensureFirstOpen(null, BASE);
  s = RecipeAccess.advance(s, MIN, BASE + MIN, { foreground: false });
  assert.equal(s.remainingMs, 4 * MIN);
  s = RecipeAccess.save(s, store, BASE + MIN);
  s = RecipeAccess.load(store, BASE + 3 * MIN);
  assert.equal(s.remainingMs, 2 * MIN);
  s = RecipeAccess.load(store, BASE + 20 * MIN);
  assert.equal(s.remainingMs, 0);
  assert.equal(s.debtArmed, true);
  assert.equal(s.lastExpiryAt, BASE + 5 * MIN);
  s = RecipeAccess.recordInterstitialShown(s, BASE + 20 * MIN);
  s = RecipeAccess.save(s, store, BASE + 20 * MIN);
  s = RecipeAccess.load(store, BASE + 24 * HOUR);
  assert.equal(s.bankedMs, 5 * MIN);
  assert.equal(s.debtArmed, false);
  s = RecipeAccess.enterRecipes(s, BASE + 24 * HOUR);
  assert.equal(s.bankedMs, 0);
  assert.equal(s.remainingMs, 5 * MIN);
  s = RecipeAccess.advance(s, MIN, BASE + 24 * HOUR + MIN, { foreground: false });
  assert.equal(s.remainingMs, 4 * MIN);
});

test("legacy timer migration preserves saved active and banked time", () => {
  const store = makeMemoryStorage();
  store.setItem(RecipeAccess.STORAGE_KEY, JSON.stringify({
    version: 1, firstOpenedAt: BASE, remainingMs: 2 * MIN,
    bankedMs: 5 * MIN, lastClockSeenAt: BASE,
  }));
  let s = RecipeAccess.load(store, BASE + HOUR);
  assert.equal(s.remainingMs, 2 * MIN);
  assert.equal(s.bankedMs, 5 * MIN);
  s = RecipeAccess.save(s, store, BASE + HOUR);
  s = RecipeAccess.load(store, BASE + HOUR + MIN);
  assert.equal(s.remainingMs, MIN);
  assert.equal(s.bankedMs, 5 * MIN);
});


