(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RecipeAccess = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "aislemate-recipe-access-v1";
  const WINDOW_MS = 5 * 60 * 1000;
  const REWARD_MS = 5 * 60 * 1000;
  const GRACE_MS = 20 * 1000;
  const MIN_GAP_MS = 5 * 60 * 1000;
  const FULLSCREEN_GAP_MS = 5 * 60 * 1000;
  const AUTO_GRANT_COOLDOWN_MS = 0; // No repeat free auto-grant after the first window
  const OFFER_SUPPRESS_MS = 0; // No decline suppression; offer again on next Recipes visit when expired
  const MAX_SINGLE_TICK_MS = 2 * 60 * 1000;
  const MAX_BANK_MS = 60 * 60 * 1000;
  const TEA_STORAGE_KEY = "aislemate-tea-credits-v2";
  const TEA_FREE_LIMIT = 3;
  const TEA_TOP_UP_AMOUNT = 3;

  function localDayKey(ts) {
    const d = new Date(Number.isFinite(ts) ? ts : Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function defaultState(now = Date.now()) {
    return {
      version: 2,
      firstOpenedAt: 0,
      isFirstSession: false,
      migrationGracePending: false,
      remainingMs: 0,
      bankedMs: 0,
      inRecipes: false,
      entryAt: 0,
      entryElapsedMs: 0,
      debtArmed: false,
      shownForExpiry: false,
      lastExpiryAt: 0,
      lastAutoGrantAt: 0,
      lastInterstitialAt: 0,
      lastFullScreenAdAt: 0,
      interstitialDay: localDayKey(now),
      interstitialsToday: 0,
      rewardedDeclinedAt: 0,
      firstRecipeAddUsed: false,
      lastForgiveReason: "",
      lastClockSeenAt: now,
    };
  }

  function normalizeState(raw, now = Date.now()) {
    const base = defaultState(now);
    if (!raw || typeof raw !== "object") return base;
    const dayNow = localDayKey(now);
    const sameDay = raw.interstitialDay === dayNow;
    const safeNow = Math.max(0, Number(now) || Date.now());
    const clampPast = (v) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return n > safeNow ? safeNow : n;
    };
    const previousClock = Number(raw.lastClockSeenAt);
    const hasWallClock = raw.version === 2 && Number.isFinite(previousClock) && previousClock > 0;
    const elapsed = hasWallClock ? Math.max(0, safeNow - previousClock) : 0;
    const previousRemaining = clampNum(raw.remainingMs, 0, MAX_BANK_MS, 0);
    const remaining = Math.max(0, previousRemaining - elapsed);
    const expired = previousRemaining > 0 && remaining === 0;
    return {
      version: 2,
      firstOpenedAt: clampPast(raw.firstOpenedAt),
      isFirstSession: false,
      migrationGracePending: false,
      remainingMs: remaining,
      bankedMs: clampNum(raw.bankedMs, 0, MAX_BANK_MS, 0),
      inRecipes: Boolean(raw.inRecipes),
      entryAt: clampPast(raw.entryAt),
      entryElapsedMs: clampNum(raw.entryElapsedMs, 0, MAX_BANK_MS, 0),
      debtArmed: expired || Boolean(raw.debtArmed),
      shownForExpiry: expired ? false : Boolean(raw.shownForExpiry),
      lastExpiryAt: expired ? previousClock + previousRemaining : clampPast(raw.lastExpiryAt),
      lastAutoGrantAt: clampPast(raw.lastAutoGrantAt),
      lastInterstitialAt: clampPast(raw.lastInterstitialAt),
      lastFullScreenAdAt: clampPast(raw.lastFullScreenAdAt),
      interstitialDay: dayNow,
      interstitialsToday: sameDay ? Math.floor(clampNum(raw.interstitialsToday, 0, 100, 0)) : 0,
      rewardedDeclinedAt: clampPast(raw.rewardedDeclinedAt),
      firstRecipeAddUsed: Boolean(raw.firstRecipeAddUsed),
      lastForgiveReason: typeof raw.lastForgiveReason === "string" ? raw.lastForgiveReason.slice(0, 64) : "",
      lastClockSeenAt: hasWallClock ? Math.max(safeNow, previousClock) : safeNow,
    };
  }

  function safeStorage(storage) {
    if (storage && typeof storage.getItem === "function" && typeof storage.setItem === "function") {
      return storage;
    }
    try {
      if (typeof localStorage !== "undefined" && localStorage) return localStorage;
    } catch {}
    return null;
  }

  function load(storage, now = Date.now()) {
    const store = safeStorage(storage);
    if (!store) return defaultState(now);
    try {
      const text = store.getItem(STORAGE_KEY);
      if (!text) return defaultState(now);
      return normalizeState(JSON.parse(text), now);
    } catch {
      return defaultState(now);
    }
  }

  function save(state, storage, now = Date.now()) {
    const norm = normalizeState(state, now);
    const store = safeStorage(storage);
    if (store) {
      try {
        store.setItem(STORAGE_KEY, JSON.stringify(norm));
      } catch {}
    }
    return norm;
  }

  function ensureDay(state, now) {
    const dayNow = localDayKey(now);
    if (state.interstitialDay !== dayNow) {
      state.interstitialDay = dayNow;
      state.interstitialsToday = 0;
    }
  }

  function ensureFirstOpen(state, now = Date.now(), opts = {}) {
    const s = normalizeState(state, now);
    if (!s.firstOpenedAt) {
      s.firstOpenedAt = now;
      s.isFirstSession = false;
      s.migrationGracePending = false;
      s.remainingMs = Math.max(s.remainingMs, WINDOW_MS);
      s.lastAutoGrantAt = now;
      s.debtArmed = false;
      s.shownForExpiry = false;
    }
    return s;
  }

  function clearDebtOnLaunch(state, now = Date.now()) {
    const s = normalizeState(state, now);
    s.inRecipes = false;
    s.entryAt = 0;
    s.entryElapsedMs = 0;
    // Carry debtArmed across restarts so force-closing does not dodge an owed Recipes-exit ad.
    s.isFirstSession = false;
    return s;
  }

  function grant(state, ms, now = Date.now(), opts = {}) {
    const s = normalizeState(state, now);
    const amount = clampNum(ms, 0, MAX_BANK_MS, 0);
    if (amount <= 0) return s;
    const bankOnly = Boolean(opts && opts.bankOnly);
    if (bankOnly) {
      s.bankedMs = clampNum(s.bankedMs + amount, 0, MAX_BANK_MS, s.bankedMs);
    } else {
      s.remainingMs = clampNum(s.remainingMs + amount, 0, MAX_BANK_MS, s.remainingMs);
    }
    // A newly granted window clears any stale debt so it can expire cleanly once.
    s.debtArmed = false;
    s.shownForExpiry = false;
    return s;
  }

  function enterRecipes(state, now = Date.now()) {
    const s = normalizeState(state, now);
    ensureDay(s, now);
    s.inRecipes = true;
    s.entryAt = now;
    s.entryElapsedMs = 0;

    // Activate any banked quiet period on entry (never burns while shopping).
    // No repeat free auto-grant after the initial window (plus one-time first-recipe-add bonus).
    if (s.bankedMs > 0) {
      s.remainingMs = clampNum(s.remainingMs + s.bankedMs, 0, MAX_BANK_MS, s.remainingMs);
      s.bankedMs = 0;
      s.debtArmed = false;
      s.shownForExpiry = false;
    }
    return s;
  }

  function leaveRecipesState(state, now = Date.now()) {
    const s = normalizeState(state, now);
    s.inRecipes = false;
    s.entryAt = 0;
    s.entryElapsedMs = 0;
    return s;
  }

  function forgive(state, reason = "skipped", now = Date.now()) {
    const s = normalizeState(state, now);
    s.debtArmed = false;
    s.shownForExpiry = true;
    s.lastForgiveReason = String(reason || "skipped").slice(0, 64);
    if (reason === "migration_grace") {
      s.migrationGracePending = false;
    }
    return s;
  }

  function advance(state, elapsedMs, now = Date.now(), opts = {}) {
    const s = normalizeState(state, now);
    const foreground = opts.foreground !== false;
    const adFree = Boolean(opts.adFree);
    if (!foreground || adFree) return s;

    const rawElapsed = Number(elapsedMs);
    if (!Number.isFinite(rawElapsed) || rawElapsed <= 0) {
      // Clock rollback or zero tick: never advance negatively, never invent debt.
      return s;
    }
    if (rawElapsed > MAX_SINGLE_TICK_MS) {
      // Do not count a suspended session towards the foreground hop grace.
      return s;
    }

    if (s.inRecipes) {
      s.entryElapsedMs = clampNum(s.entryElapsedMs + rawElapsed, 0, MAX_BANK_MS, s.entryElapsedMs);
    }

    return s;
  }

  function decideLeave(state, opts = {}, now = Date.now()) {
    const s = normalizeState(state, now);
    ensureDay(s, now);

    const adFree = Boolean(opts.adFree);
    const killSwitchOn = opts.recipesInterstitialEnabled !== false;
    const online = opts.online !== false;
    const preloaded = Boolean(opts.preloaded);
    const deliberateTabTap = opts.deliberateTabTap !== false;
    const destination = String(opts.destination || "");
    const expiredBeforeThisVisit = s.entryAt <= 0 || (s.lastExpiryAt > 0 && s.lastExpiryAt < s.entryAt);
    const isGraceHop = s.entryElapsedMs < GRACE_MS && expiredBeforeThisVisit;

    const skip = (reason, shouldForgive = true) => ({
      show: false,
      forgive: shouldForgive,
      reason,
      destination,
    });

    if (adFree) return skip("ad_free", true);
    if (!killSwitchOn) return skip("kill_switch_off", true);
    if (!deliberateTabTap) return skip("non_deliberate_nav", false);
    if (s.remainingMs > 0) return skip("window_remaining", false);
    if (!s.debtArmed) return skip("no_debt", false);
    if (s.shownForExpiry) return skip("already_shown_for_expiry", false);
    // Temporary skips keep debtArmed so accidental hops / offline / cooldowns don't wipe an owed exit ad.
    if (isGraceHop) return skip("grace_hop", false);
    if (s.lastInterstitialAt > 0 && (now - s.lastInterstitialAt) < MIN_GAP_MS) {
      return skip("min_gap", false);
    }
    if (s.lastFullScreenAdAt > 0 && (now - s.lastFullScreenAdAt) < FULLSCREEN_GAP_MS) {
      return skip("fullscreen_gap", false);
    }
    if (!online || !preloaded) return skip("not_ready_or_offline", false);

    return {
      show: true,
      forgive: false,
      reason: "expired_leave",
      destination,
    };
  }

  function recordInterstitialShown(state, now = Date.now()) {
    const s = normalizeState(state, now);
    ensureDay(s, now);
    s.interstitialsToday += 1;
    s.lastInterstitialAt = now;
    s.lastFullScreenAdAt = now;
    s.debtArmed = false;
    s.shownForExpiry = true;
    s.inRecipes = false;
    s.entryAt = 0;
    s.entryElapsedMs = 0;
    s.migrationGracePending = false;
    // Internal quiet period starts on the next Recipes entry (never promised as a reward).
    s.bankedMs = Math.max(s.bankedMs, WINDOW_MS);
    return s;
  }

  function recordFullScreenAd(state, now = Date.now()) {
    const s = normalizeState(state, now);
    s.lastFullScreenAdAt = now;
    return s;
  }

  function shouldOfferRewarded(state, now = Date.now(), opts = {}) {
    const s = normalizeState(state, now);
    if (opts.adFree) return false;
    if (opts.online === false) return false;
    if (s.remainingMs > 0 || s.bankedMs > 0) return false;
    if (OFFER_SUPPRESS_MS > 0 && s.rewardedDeclinedAt > 0 && (now - s.rewardedDeclinedAt) < OFFER_SUPPRESS_MS) {
      return false;
    }
    return true;
  }

  function markRewardedDeclined(state, now = Date.now()) {
    const s = normalizeState(state, now);
    s.rewardedDeclinedAt = now;
    return s;
  }

  function recordFirstRecipeAdd(state, now = Date.now()) {
    const s = normalizeState(state, now);
    if (s.firstRecipeAddUsed) {
      return { state: s, granted: false };
    }
    s.firstRecipeAddUsed = true;
    const next = grant(s, WINDOW_MS, now);
    return { state: next, granted: true };
  }

  function formatMinutesLeft(remainingMs) {
    const ms = Math.max(0, Number(remainingMs) || 0);
    if (ms <= 0) return 0;
    return Math.max(1, Math.ceil(ms / 60000));
  }

  function formatTimer(remainingMs) {
    const ms = Math.max(0, Number(remainingMs) || 0);
    if (ms <= 0) return "0:00";
    const totalSecs = Math.ceil(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  function defaultTeaState() {
    return {
      version: 1,
      credits: TEA_FREE_LIMIT,
      noFillGrantDay: "",
    };
  }

  function normalizeTeaState(raw) {
    const base = defaultTeaState();
    if (!raw || typeof raw !== "object") return base;
    const credits = Math.floor(clampNum(raw.credits, 0, 999, TEA_FREE_LIMIT));
    const day = typeof raw.noFillGrantDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.noFillGrantDay)
      ? raw.noFillGrantDay
      : "";
    return {
      version: 1,
      credits,
      noFillGrantDay: day,
    };
  }

  function loadTeaState(storage) {
    const store = safeStorage(storage);
    if (!store) return defaultTeaState();
    try {
      const text = store.getItem(TEA_STORAGE_KEY);
      if (!text) return defaultTeaState();
      return normalizeTeaState(JSON.parse(text));
    } catch {
      return defaultTeaState();
    }
  }

  function saveTeaState(state, storage) {
    const norm = normalizeTeaState(state);
    const store = safeStorage(storage);
    if (store) {
      try {
        store.setItem(TEA_STORAGE_KEY, JSON.stringify(norm));
      } catch {}
    }
    return norm;
  }

  function shouldShowTeaPopup(state, adFree = false) {
    if (adFree) return false;
    return normalizeTeaState(state).credits <= 0;
  }

  function consumeTeaCreditOnNewSuggestion(state, opts = {}) {
    const s = normalizeTeaState(state);
    const adFree = Boolean(opts && opts.adFree);
    const isGenuinelyNew = opts && opts.isGenuinelyNew !== false;
    if (adFree || !isGenuinelyNew || s.credits <= 0) {
      return { state: s, consumed: false };
    }
    return {
      state: {
        ...s,
        credits: s.credits - 1,
      },
      consumed: true,
    };
  }

  function grantTeaTopUp(state, amount = TEA_TOP_UP_AMOUNT) {
    const s = normalizeTeaState(state);
    const add = Math.max(0, Math.floor(clampNum(amount, 0, 999, TEA_TOP_UP_AMOUNT)));
    const next = {
      ...s,
      credits: Math.min(999, s.credits + add),
    };
    return { state: next, granted: add };
  }

  function grantTeaNoFillOnce(state, now = Date.now(), amount = TEA_TOP_UP_AMOUNT) {
    const s = normalizeTeaState(state);
    const day = localDayKey(now);
    if (s.noFillGrantDay === day) {
      return { state: s, granted: false, reason: "already_granted_today" };
    }
    const add = Math.max(0, Math.floor(clampNum(amount, 0, 999, TEA_TOP_UP_AMOUNT)));
    return {
      state: {
        ...s,
        credits: Math.min(999, s.credits + add),
        noFillGrantDay: day,
      },
      granted: true,
      reason: "no_fill_daily_grace",
    };
  }

  return {
    STORAGE_KEY,
    WINDOW_MS,
    REWARD_MS,
    GRACE_MS,
    MIN_GAP_MS,
    FULLSCREEN_GAP_MS,
    AUTO_GRANT_COOLDOWN_MS,
    OFFER_SUPPRESS_MS,
    TEA_STORAGE_KEY,
    TEA_FREE_LIMIT,
    TEA_TOP_UP_AMOUNT,
    localDayKey,
    defaultState,
    normalizeState,
    load,
    save,
    ensureFirstOpen,
    clearDebtOnLaunch,
    enterRecipes,
    leaveRecipesState,
    advance,
    grant,
    forgive,
    decideLeave,
    recordInterstitialShown,
    recordFullScreenAd,
    shouldOfferRewarded,
    markRewardedDeclined,
    recordFirstRecipeAdd,
    formatMinutesLeft,
    formatTimer,
    defaultTeaState,
    normalizeTeaState,
    loadTeaState,
    saveTeaState,
    shouldShowTeaPopup,
    consumeTeaCreditOnNewSuggestion,
    grantTeaTopUp,
    grantTeaNoFillOnce,
  };
});
