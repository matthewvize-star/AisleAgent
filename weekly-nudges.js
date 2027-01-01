(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WeeklyNudges = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PREFS_KEY = "aislemate-weekly-nudges-v1";
  const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const PLAN_COPY = [
    "What's for dinner this week? Worth a look before the big shop.",
    "Sunday morning. A quiet moment to plan the week's dinners.",
    "The weekly shop is easier with a few dinners in mind.",
    "If you've a minute, jot down the week's dinners.",
    "Plan dinner for the week before the trolley fills up.",
    "A short dinner list now saves a wander round the shop later.",
    "Sunday. Time to think about the week's dinners, if you fancy it.",
  ];

  const COOK_COPY = [
    "There's still food in from the shop. Worth making dinner this weekend.",
    "Friday. Something from the last shop might do for dinner.",
    "If takeaway can wait, there's probably a dinner in the cupboard.",
    "Before the weekend shop, last shop's ingredients may still cover dinner.",
    "The fridge still has last shop's ingredients. A home-cooked dinner is an option.",
    "You've already got the makings of dinner from the last shop.",
    "Friday morning. See what last shop can still make for dinner.",
  ];

  const COPY = { plan: PLAN_COPY, cook: COOK_COPY };

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function defaultNudge(kind) {
    if (kind === "cook") {
      return { enabled: true, userDisabled: false, weekday: 5, hour: 10, minute: 0 };
    }
    return { enabled: true, userDisabled: false, weekday: 0, hour: 10, minute: 0 };
  }

  function defaultPrefs() {
    return {
      firstShopDone: false,
      permissionPrompted: false,
      plan: defaultNudge("plan"),
      cook: defaultNudge("cook"),
      lastPlanLine: "",
      lastCookLine: "",
    };
  }

  function normalizeNudge(raw, kind) {
    const base = defaultNudge(kind);
    const src = raw && typeof raw === "object" ? raw : {};
    const userDisabled = Boolean(src.userDisabled);
    const enabled = userDisabled ? false : src.enabled !== false;
    return {
      enabled,
      userDisabled,
      weekday: clampInt(src.weekday, 0, 6, base.weekday),
      hour: clampInt(src.hour, 0, 23, base.hour),
      minute: clampInt(src.minute, 0, 59, base.minute),
    };
  }

  function normalizePrefs(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      firstShopDone: Boolean(src.firstShopDone),
      permissionPrompted: Boolean(src.permissionPrompted),
      plan: normalizeNudge(src.plan, "plan"),
      cook: normalizeNudge(src.cook, "cook"),
      lastPlanLine: typeof src.lastPlanLine === "string" ? src.lastPlanLine : "",
      lastCookLine: typeof src.lastCookLine === "string" ? src.lastCookLine : "",
    };
  }

  function readPrefs(storage) {
    try {
      const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
      if (!store) return defaultPrefs();
      return normalizePrefs(JSON.parse(store.getItem(PREFS_KEY) || "null"));
    } catch {
      return defaultPrefs();
    }
  }

  function writePrefs(prefs, storage) {
    const next = normalizePrefs(prefs);
    try {
      const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
      if (store) store.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {}
    return next;
  }

  function pickRotatingLine(kind, lastLine, randomFn) {
    const pool = COPY[kind] || [];
    if (!pool.length) return "";
    const last = String(lastLine || "");
    const choices = pool.filter((line) => line !== last);
    const bag = choices.length ? choices : pool;
    const rnd = typeof randomFn === "function" ? randomFn : Math.random;
    const idx = Math.min(bag.length - 1, Math.max(0, Math.floor(rnd() * bag.length)));
    return bag[idx];
  }

  function partsInZone(ms, timeZone) {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || "UTC",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const map = {};
    for (const part of dtf.formatToParts(new Date(ms))) {
      if (part.type !== "literal") map[part.type] = part.value;
    }
    return {
      weekday: WEEKDAY_SHORT.indexOf(map.weekday),
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: Number(map.hour),
      minute: Number(map.minute),
      second: Number(map.second),
    };
  }

  function offsetMs(ms, timeZone) {
    const p = partsInZone(ms, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - ms;
  }

  function zonedLocalToUtc(year, month, day, hour, minute, timeZone) {
    let utc = Date.UTC(year, month - 1, day, hour, minute, 0);
    for (let i = 0; i < 4; i++) {
      const off = offsetMs(utc, timeZone);
      utc = Date.UTC(year, month - 1, day, hour, minute, 0) - off;
    }
    const got = partsInZone(utc, timeZone);
    if (got.year === year && got.month === month && got.day === day && got.hour === hour && got.minute === minute) {
      return utc;
    }
    // Spring-forward gap: requested local time does not exist. Walk forward to the next valid minute.
    for (let step = 1; step <= 180; step++) {
      const probe = utc + step * 60000;
      const p = partsInZone(probe, timeZone);
      if (p.year === year && p.month === month && p.day === day && (p.hour > hour || (p.hour === hour && p.minute >= minute))) {
        return probe;
      }
    }
    return utc;
  }

  function addLocalDays(year, month, day, days, timeZone) {
    const noon = zonedLocalToUtc(year, month, day, 12, 0, timeZone);
    const next = partsInZone(noon + days * 26 * 3600 * 1000, timeZone);
    return { year: next.year, month: next.month, day: next.day, weekday: next.weekday };
  }

  function nextWeeklyFire(options) {
    const opts = options || {};
    const timeZone = opts.timeZone || (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC");
    const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const weekday = clampInt(opts.weekday, 0, 6, 0);
    const hour = clampInt(opts.hour, 0, 23, 10);
    const minute = clampInt(opts.minute, 0, 59, 0);
    const now = partsInZone(nowMs, timeZone);
    let cursor = { year: now.year, month: now.month, day: now.day, weekday: now.weekday };
    for (let i = 0; i < 8; i++) {
      if (cursor.weekday === weekday) {
        const fire = zonedLocalToUtc(cursor.year, cursor.month, cursor.day, hour, minute, timeZone);
        if (fire > nowMs) return fire;
      }
      cursor = addLocalDays(cursor.year, cursor.month, cursor.day, 1, timeZone);
    }
    return null;
  }

  function nativeSchedulerAvailable(nativeNotify) {
    const bridge = nativeNotify || (typeof window !== "undefined" ? window.NativeNotify : null);
    return Boolean(
      bridge &&
        typeof bridge.scheduleWeeklyNudges === "function" &&
        typeof bridge.isSupported === "function" &&
        bridge.isSupported()
    );
  }

  function shouldAutoEnable(permission) {
    return String(permission || "") === "granted";
  }

  function shouldAskPermissionPrompt(state) {
    const s = state || {};
    if (!s.nativeSupported) return false;
    if (!s.firstShopDone) return false;
    if (s.permissionPrompted) return false;
    const perm = String(s.permission || "default");
    if (perm === "granted" || perm === "denied" || perm === "unsupported") return false;
    return perm === "default";
  }

  function applyPermissionGrant(prefs) {
    const next = normalizePrefs(prefs);
    if (!next.plan.userDisabled) next.plan.enabled = true;
    if (!next.cook.userDisabled) next.cook.enabled = true;
    return next;
  }

  function markFirstShopDone(prefs) {
    const next = normalizePrefs(prefs);
    next.firstShopDone = true;
    return next;
  }

  function markPermissionPrompted(prefs) {
    const next = normalizePrefs(prefs);
    next.permissionPrompted = true;
    return next;
  }

  function setNudgeEnabled(prefs, kind, enabled) {
    const next = normalizePrefs(prefs);
    const key = kind === "cook" ? "cook" : "plan";
    next[key].enabled = Boolean(enabled);
    next[key].userDisabled = !enabled;
    return next;
  }

  function setNudgeSchedule(prefs, kind, patch) {
    const next = normalizePrefs(prefs);
    const key = kind === "cook" ? "cook" : "plan";
    const src = patch && typeof patch === "object" ? patch : {};
    if (src.weekday != null) next[key].weekday = clampInt(src.weekday, 0, 6, next[key].weekday);
    if (src.hour != null) next[key].hour = clampInt(src.hour, 0, 23, next[key].hour);
    if (src.minute != null) next[key].minute = clampInt(src.minute, 0, 59, next[key].minute);
    return next;
  }

  function formatNudgeWhen(nudge) {
    const n = normalizeNudge(nudge, "plan");
    const hh = String(n.hour).padStart(2, "0");
    const mm = String(n.minute).padStart(2, "0");
    return `${WEEKDAY_LABELS[n.weekday]} ${hh}:${mm}`;
  }

  function schedulePayload(prefs) {
    const p = normalizePrefs(prefs);
    return {
      plan: { ...p.plan },
      cook: { ...p.cook },
      lastPlanLine: p.lastPlanLine,
      lastCookLine: p.lastCookLine,
    };
  }

  function lastShopSearchHint(history, normalizeName) {
    const trips = Array.isArray(history) ? history : [];
    const last = trips[trips.length - 1];
    if (!last) return "";
    const names = Array.isArray(last.names) && last.names.length
      ? last.names
      : (Array.isArray(last.items) ? last.items.map((it) => it && it.name) : []);
    const staples = /^(salt|pepper|oil|olive oil|vegetable oil|water|sugar|flour|butter)$/i;
    const norm = typeof normalizeName === "function" ? normalizeName : (v) => String(v || "").trim().toLowerCase();
    for (const name of names) {
      const clean = String(name || "").trim();
      if (clean.length < 3) continue;
      if (staples.test(clean) || staples.test(norm(clean))) continue;
      return clean;
    }
    return "";
  }

  return {
    PREFS_KEY,
    WEEKDAY_LABELS,
    PLAN_COPY,
    COOK_COPY,
    COPY,
    defaultPrefs,
    normalizePrefs,
    readPrefs,
    writePrefs,
    pickRotatingLine,
    partsInZone,
    nextWeeklyFire,
    nativeSchedulerAvailable,
    shouldAutoEnable,
    shouldAskPermissionPrompt,
    applyPermissionGrant,
    markFirstShopDone,
    markPermissionPrompted,
    setNudgeEnabled,
    setNudgeSchedule,
    formatNudgeWhen,
    schedulePayload,
    lastShopSearchHint,
  };
});
