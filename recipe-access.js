(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.RecipeAccess = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  // Recipes access: first 10 minutes from first app open are free; after that a
  // rewarded ad grants +10 minutes (stacking). List/Shop/scanner/Settings are
  // never gated. Offline is generous: cached recipes stay browsable.
  const FREE_MS = 10 * 60 * 1000;
  const REWARD_MS = 10 * 60 * 1000;
  const STORAGE_KEY = "aislemate-recipe-access-v1";

  function num(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }

  function normalize(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      firstOpenAt: num(src.firstOpenAt),
      accessUntil: num(src.accessUntil),
      lastSeenAt: num(src.lastSeenAt),
      nudgeDismissed: Boolean(src.nudgeDismissed),
      recipesVisited: Boolean(src.recipesVisited),
    };
  }

  // Clock-rollback guard: never let a backwards clock extend access.
  function effectiveNow(state, now) {
    return Math.max(num(now) || Date.now(), state.lastSeenAt || 0, state.firstOpenAt || 0);
  }

  function ensureFirstOpen(raw, now) {
    const state = normalize(raw);
    const eff = effectiveNow(state, now);
    if (!state.firstOpenAt) {
      state.firstOpenAt = eff;
      state.accessUntil = Math.max(state.accessUntil, eff + FREE_MS);
    }
    state.lastSeenAt = Math.max(state.lastSeenAt, eff);
    return state;
  }

  function grant(raw, now, grantMs) {
    const state = ensureFirstOpen(raw, now);
    const eff = effectiveNow(state, now);
    const add = num(grantMs) || REWARD_MS;
    state.accessUntil = Math.max(state.accessUntil, eff) + add; // stacks
    state.lastSeenAt = Math.max(state.lastSeenAt, eff);
    return state;
  }

  function adoptExternalUntil(raw, externalUntil, now) {
    const state = ensureFirstOpen(raw, now);
    // Native rewarded grant is authoritative when later (it stacks natively).
    if (num(externalUntil) > state.accessUntil) state.accessUntil = num(externalUntil);
    state.lastSeenAt = Math.max(state.lastSeenAt, effectiveNow(state, now));
    return state;
  }

  function status(raw, now, opts) {
    const o = opts || {};
    const state = ensureFirstOpen(raw, now);
    const eff = effectiveNow(state, now);
    const remainingMs = Math.max(0, state.accessUntil - eff);
    const inFreeWindow = eff < state.firstOpenAt + FREE_MS;
    const allowed = Boolean(o.adFree) || remainingMs > 0 || o.online === false;
    return {
      state, effectiveNow: eff, remainingMs, inFreeWindow, allowed,
      expired: !o.adFree && remainingMs <= 0,
      offlineGrace: !o.adFree && remainingMs <= 0 && o.online === false,
    };
  }

  function formatRemaining(ms) {
    const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m left`;
    if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s left`;
    return `${s}s left`;
  }

  return { FREE_MS, REWARD_MS, STORAGE_KEY, normalize, effectiveNow, ensureFirstOpen, grant, adoptExternalUntil, status, formatRemaining };
});
