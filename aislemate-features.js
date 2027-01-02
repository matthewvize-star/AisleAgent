/* AisleAgent feature layer: custom shops & full per-shop aisle editor,
 * live camera barcode scanning, voice entry, structured handwriting review,
 * budget tracker, quick add, favourites, search, compact mode, collapsible
 * aisles, recipe serving scaler, list rename, unified confirmations, and Exit dialog.
 */
(function () {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const make = (tag, props = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null) continue;
      if (k === "style" && typeof v === "string") el.style.cssText = v;
      else if (k === "ariaExpanded") el.setAttribute("aria-expanded", String(v));
      else if (k === "ariaLabel") el.setAttribute("aria-label", String(v));
      else el[k] = v;
    }
    for (const c of children) if (c != null && c !== false) el.append(c);
    return el;
  };
  const btn = (text, onclick, className = "list-btn", attrs = {}) => {
    const b = make("button", { type: "button", textContent: text, onclick, className });
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    return b;
  };
  const native = window.NativeTts || {};
  const canSaveAndShare = () => (
    window.AisleHouseholdSync?.canSaveAndShare
      ? Boolean(window.AisleHouseholdSync.canSaveAndShare())
      : true
  );
  // Minimal, consent-respecting funnel analytics (no PII, no barcodes, no list contents).
  const ANALYTICS_ONCE_KEY = "aislemate_analytics_once_v1";
  const ANALYTICS_LOG_KEY = "aislemate_analytics_events_v1";
  const ANALYTICS_ALLOWED_EVENTS = new Set([
    "onboarding_started",
    "onboarding_skipped",
    "onboarding_finished",
    "first_list_created",
    "first_barcode_scan",
    "shop_finished",
    "paywall_seen",
    "subscription_started",
    "scanner_error",
  ]);
  const ANALYTICS_ONCE_EVENTS = new Set([
    "onboarding_finished",
    "first_list_created",
    "first_barcode_scan",
  ]);
  function isAnalyticsConsentGranted() {
    if (window.AisleHouseholdSync?.getScanSharingPref) {
      return Boolean(window.AisleHouseholdSync.getScanSharingPref());
    }
    try { return localStorage.getItem("aislemate-scan-sharing-v1") !== "0"; } catch { return true; }
  }
  function trackAnalyticsEvent(name, meta) {
    const ev = String(name || "").trim();
    if (!ANALYTICS_ALLOWED_EVENTS.has(ev)) return false;
    if (!isAnalyticsConsentGranted()) return false;
    if (ANALYTICS_ONCE_EVENTS.has(ev)) {
      try {
        const seen = JSON.parse(localStorage.getItem(ANALYTICS_ONCE_KEY) || "{}");
        if (seen[ev]) return false;
        seen[ev] = Date.now();
        localStorage.setItem(ANALYTICS_ONCE_KEY, JSON.stringify(seen));
      } catch {}
    }
    const cleanMeta = {};
    if (ev === "scanner_error" && meta && typeof meta.reason === "string") {
      cleanMeta.reason = meta.reason.replace(/[^a-z0-9_]/gi, "").slice(0, 32) || "unknown";
    }
    const entry = { event: ev, ts: Date.now(), ...(Object.keys(cleanMeta).length ? { meta: cleanMeta } : {}) };
    try {
      const log = JSON.parse(localStorage.getItem(ANALYTICS_LOG_KEY) || "[]");
      const next = Array.isArray(log) ? log.slice(-49) : [];
      next.push(entry);
      localStorage.setItem(ANALYTICS_LOG_KEY, JSON.stringify(next));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent("aislemate-analytics", { detail: entry }));
    } catch {}
    return true;
  }
  window.AisleAnalytics = {
    track: trackAnalyticsEvent,
    isEnabled: isAnalyticsConsentGranted,
    getEvents: () => {
      try {
        const log = JSON.parse(localStorage.getItem(ANALYTICS_LOG_KEY) || "[]");
        return Array.isArray(log) ? log : [];
      } catch {
        return [];
      }
    },
  };
  const requireSignInForFeature = (title, message) => {
    if (window.AisleHouseholdSync?.promptSignInForFeature) {
      window.AisleHouseholdSync.promptSignInForFeature(title, message);
    } else {
      window.AisleHouseholdSync?.openSignInGate?.();
    }
  };
  const makeGuestLockCard = (title, desc, btnText = "Sign in with Google") => make(
    "div",
    { className: "am-guest-lock-card" },
    make("strong", { textContent: title }),
    make("p", { textContent: desc }),
    btn(btnText, () => requireSignInForFeature(title, desc), "add-btn")
  );
  const UNITS = [
    "each", "pack", "tin", "bottle", "bag", "box", "jar", "carton",
    "pint", "loaf", "bunch", "roll", "tub", "tray", "punnet", "g", "kg", "ml", "l",
  ];
  const BASE_STORES = [
    { id: "tesco", name: "Tesco", tags: ["tesco"], builtIn: true },
    { id: "asda", name: "Asda", tags: ["asda"], builtIn: true },
    { id: "sainsburys", name: "Sainsbury’s", tags: ["sainsbury-s", "sainsburys", "sainsbury"], builtIn: true },
    { id: "morrisons", name: "Morrisons", tags: ["morrisons"], builtIn: true },
    { id: "aldi", name: "Aldi", tags: ["aldi"], builtIn: true },
    { id: "lidl", name: "Lidl", tags: ["lidl"], builtIn: true },
    { id: "waitrose", name: "Waitrose", tags: ["waitrose"], builtIn: true },
    { id: "marks-and-spencer", name: "M&S Food", tags: ["marks-and-spencer", "marks-spencer", "m-s"], builtIn: true },
    { id: "coop", name: "Co-op", tags: ["co-op", "coop"], builtIn: true },
    { id: "iceland", name: "Iceland", tags: ["iceland"], builtIn: true },
    { id: "supervalu", name: "SuperValu", tags: ["supervalu", "super-valu"], builtIn: true, regionNote: "Northern Ireland only" },
    { id: "centra", name: "Centra", tags: ["centra"], builtIn: true, regionNote: "Northern Ireland only" },
  ];
  const BASE_STORE_IDS = new Set(BASE_STORES.map((s) => s.id));
  const SIMILAR_STOPWORDS = new Set([
    "the", "and", "for", "with", "fresh", "organic", "large", "medium", "small", "big", "mini",
    "pack", "packs", "tin", "tins", "tinned", "can", "cans", "canned", "bag", "bags", "bottle",
    "bottles", "jar", "jars", "box", "boxes", "roll", "rolls", "free", "range", "semi", "skimmed",
    "whole", "sliced", "diced", "chopped", "grated", "british", "uk", "extra", "low", "fat",
    "reduced", "light", "dark", "white", "brown", "red", "green", "sweet", "salted", "unsalted",
    "added", "sugar", "plain", "self", "raising", "raw", "frozen", "chilled", "dried", "smoked",
    "lean", "baby", "new", "old", "best", "value", "own", "brand", "finest", "taste", "pure",
    "natural", "original", "classic", "mixed", "soft", "hard", "strong", "ripe", "each", "bunch",
  ]);
  function extractSimilarKeyword(name) {
    const tokens = ShoppingCore.normalizeName(name)
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !SIMILAR_STOPWORDS.has(w));
    return tokens.length ? tokens[tokens.length - 1] : "";
  }

  // Safe store extensions (never deletes existing user data)
  store.aisleOverrides = store.aisleOverrides && typeof store.aisleOverrides === "object" ? store.aisleOverrides : {};
  store.aisleKeywordOverrides = store.aisleKeywordOverrides && typeof store.aisleKeywordOverrides === "object" ? store.aisleKeywordOverrides : {};
  store.aisleItemOrder = store.aisleItemOrder && typeof store.aisleItemOrder === "object" ? store.aisleItemOrder : {};
  store.useLearnedOrder = store.useLearnedOrder && typeof store.useLearnedOrder === "object" ? store.useLearnedOrder : {};
  store.storeLayouts = store.storeLayouts && typeof store.storeLayouts === "object" ? store.storeLayouts : {};
  store.storeAisles = store.storeAisles && typeof store.storeAisles === "object" ? store.storeAisles : {};
  store.shelfSpots = store.shelfSpots && typeof store.shelfSpots === "object" ? store.shelfSpots : {};
  store.customStores = Array.isArray(store.customStores) ? store.customStores : [];
  store.favourites = Array.isArray(store.favourites) ? store.favourites : [];
  store.barcodes = store.barcodes && typeof store.barcodes === "object" ? store.barcodes : {};
  store.barcodeItemLinks = store.barcodeItemLinks && typeof store.barcodeItemLinks === "object" ? store.barcodeItemLinks : {};
  store.budgets = store.budgets && typeof store.budgets === "object" ? store.budgets : {};

  let autoSkipTimer = null;
  let lastSummaryListKey = "";
  let endOfShopStep = 1;
  let endOfShopStepListId = "";
  let endOfShopFocusStep = false;
  let allowBrowseFinishedAisles = false;
  const POST_COOK_STORAGE_KEY = "aislemate-post-cook-meals-v1";
  const BOUGHT_COOK_STORAGE_KEY = "aislemate-bought-meals-v1";
  const POST_COOK_TTL_MS = 24 * 60 * 60 * 1000;
  const BOUGHT_COOK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  function compactCookMeal(m) {
    if (!m || typeof m !== "object" || !m.name) return null;
    return {
      id: m.id || m.recipeId || "",
      recipeId: m.recipeId || m.id || "",
      name: String(m.name),
      cuisine: m.cuisine || "",
      servings: m.servings || 4,
      prepTimeMins: m.prepTimeMins || 0,
      cookTimeMins: m.cookTimeMins || 0,
      totalTimeMins: m.totalTimeMins || 0,
      thumbnail: m.thumbnail || "",
      ingredients: Array.isArray(m.ingredients) ? m.ingredients.slice(0, 60) : [],
      instructions: String(m.instructions || ""),
    };
  }
  function mealIdentityKeys(m) {
    const out = [];
    if (m?.id) out.push(`id:${String(m.id)}`);
    if (m?.recipeId) out.push(`rid:${String(m.recipeId)}`);
    if (m?.name) out.push(`name:${String(m.name).trim().toLowerCase()}`);
    return out;
  }
  function sameCookMeal(a, b) {
    if (!a || !b) return false;
    const ka = mealIdentityKeys(a);
    const kb = new Set(mealIdentityKeys(b));
    return ka.some((k) => kb.has(k));
  }
  function readStoredCookMeals(key, ttlMs) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.meals)) return [];
      if (parsed.savedAt && Date.now() - Number(parsed.savedAt) > ttlMs) {
        localStorage.removeItem(key);
        return [];
      }
      return parsed.meals.map(compactCookMeal).filter(Boolean);
    } catch { return []; }
  }
  function writeStoredCookMeals(key, meals) {
    try {
      const clean = (Array.isArray(meals) ? meals : []).map(compactCookMeal).filter(Boolean);
      if (!clean.length) {
        localStorage.removeItem(key);
        return;
      }
      localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), meals: clean }));
    } catch {}
  }
  let postShopCookMeals = [];
  postShopCookMeals = readStoredCookMeals(POST_COOK_STORAGE_KEY, POST_COOK_TTL_MS);
  let boughtCookMeals = readStoredCookMeals(BOUGHT_COOK_STORAGE_KEY, BOUGHT_COOK_TTL_MS);
  function setPostShopCookMeals(meals) {
    postShopCookMeals = (Array.isArray(meals) ? meals : []).map(compactCookMeal).filter(Boolean);
    writeStoredCookMeals(POST_COOK_STORAGE_KEY, postShopCookMeals);
  }
  function mergeIntoBoughtCookMeals(meals) {
    const incoming = (Array.isArray(meals) ? meals : []).map(compactCookMeal).filter(Boolean);
    if (!incoming.length) return;
    const next = [...boughtCookMeals];
    incoming.forEach((m) => {
      if (!next.some((x) => sameCookMeal(x, m))) next.push(m);
    });
    boughtCookMeals = next;
    writeStoredCookMeals(BOUGHT_COOK_STORAGE_KEY, boughtCookMeals);
  }
  function removeBoughtCookMeal(meal) {
    if (!meal) return;
    boughtCookMeals = boughtCookMeals.filter((m) => !sameCookMeal(m, meal));
    writeStoredCookMeals(BOUGHT_COOK_STORAGE_KEY, boughtCookMeals);
  }
  const tickSeqByList = new Map();
  function clearAutoSkip() {
    if (autoSkipTimer) { clearTimeout(autoSkipTimer); autoSkipTimer = null; }
  }

  let listFilterQuery = "";
  let showOnlyRemaining = false;
  let hideAisles = (() => { try { return canSaveAndShare() && localStorage.getItem("aislemate-hide-aisles") === "1"; } catch { return false; } })();
  let aisleEditorOpen = false;
  let budgetEditing = false;
  let addPanelOpen = false;
  let addDrawer = null;

  // ---------- STORES & PER-SHOP CUSTOM AISLES ----------
  function defaultAisleDefs(storeId = "") {
    if (window.ShoppingCore?.getDefaultStoreAisles) {
      return window.ShoppingCore.getDefaultStoreAisles(storeId, AISLE_TEMPLATE);
    }
    return AISLE_TEMPLATE.map((a) => ({ id: a.id, title: a.title, tip: a.tip || "" }));
  }

  function storeLayoutHint(storeId) {
    return window.ShoppingCore?.getStoreLayoutSummary
      ? window.ShoppingCore.getStoreLayoutSummary(storeId)
      : "";
  }

  function hasCustomStoreOrder(storeId) {
    return Boolean(
      (Array.isArray(store.storeAisles?.[storeId]) && store.storeAisles[storeId].length)
      || (Array.isArray(store.storeLayouts?.[storeId]) && store.storeLayouts[storeId].length)
    );
  }

  function allStores() {
    const customs = store.customStores
      .filter((s) => s && s.id && s.name && !BASE_STORE_IDS.has(s.id))
      .map((s) => ({ ...s, tags: Array.isArray(s.tags) ? s.tags : [], builtIn: false }));
    return [...BASE_STORES, ...customs];
  }

  function isCustomStore(id) {
    return Boolean(id) && !BASE_STORE_IDS.has(id) && store.customStores.some((s) => s && s.id === id);
  }

  function registerCustomStoresInRetailers() {
    for (const cs of store.customStores) {
      if (cs && cs.id && cs.name && !BASE_STORE_IDS.has(cs.id)) {
        RETAILERS[cs.id] = { name: cs.name, tags: [] };
      }
    }
  }
  registerCustomStoresInRetailers();

  function activeStoreId() {
    const list = activeList();
    const candidate = list?.storeId || selectedSupermarket || "tesco";
    return allStores().some((s) => s.id === candidate) ? candidate : "tesco";
  }

  function activeStoreName(id = activeStoreId()) {
    return allStores().find((s) => s.id === id)?.name || "Tesco";
  }

  function storeRegionNote(id = activeStoreId()) {
    return allStores().find((s) => s.id === id)?.regionNote || "";
  }

  function storePickerLabel(store) {
    if (!store) return "Tesco";
    return store.regionNote ? `${store.name} · ${store.regionNote}` : store.name;
  }

  function getStoreAisles(storeId = activeStoreId()) {
    const saved = store.storeAisles?.[storeId];
    if (Array.isArray(saved) && saved.length) {
      return saved
        .filter((a) => a && a.id && a.title)
        .map((a) => ({ id: String(a.id), title: String(a.title), tip: String(a.tip || "") }));
    }
    // Seamlessly upgrade any earlier reorder-only storeLayouts[storeId]
    const base = defaultAisleDefs(storeId);
    const layout = store.storeLayouts?.[storeId];
    if (Array.isArray(layout) && layout.length) {
      const rank = (a) => {
        const i = layout.indexOf(a.id);
        return i >= 0 ? i : 999;
      };
      base.sort((a, b) => rank(a) - rank(b));
    }
    return base;
  }

  function saveStoreAisles(storeId, aisles) {
    if (!canSaveAndShare()) return;
    const clean = aisles
      .filter((a) => a && a.id && a.title)
      .map((a) => ({ id: String(a.id), title: String(a.title).trim(), tip: String(a.tip || "").trim() }));
    store.storeAisles[storeId] = clean;
    store.storeLayouts[storeId] = clean.map((a) => a.id);
    saveStore();
  }

  function aisleTitleFor(id, storeId = activeStoreId()) {
    return getStoreAisles(storeId).find((a) => a.id === id)?.title
      || activeList().sections.find((s) => s.id === id)?.title
      || AISLE_TEMPLATE.find((a) => a.id === id)?.title
      || "Other";
  }
  window._amAisleTitleFor = (id, storeId) => aisleTitleFor(id, storeId);

  function hydrateListSectionsForStore(list, storeId = list.storeId || activeStoreId(), { reApplyOverrides = false } = {}) {
    const defs = getStoreAisles(storeId);
    if (!defs.length) return;
    const validIds = new Set(defs.map((d) => d.id));
    const fallbackId = validIds.has("other") ? "other" : defs[defs.length - 1].id;
    const done = list._done instanceof Set ? list._done : new Set(list.done || []);
    const newDone = new Set();
    const buckets = new Map(defs.map((d) => [d.id, { id: d.id, title: d.title, tip: d.tip, items: [] }]));

    for (const sec of list.sections || []) {
      for (const it of sec.items || []) {
        let destId = sec.id;
        let verified = Boolean(it.aisleVerified);
        if (reApplyOverrides) {
          const norm = ShoppingCore.normalizeName(it.name);
          const exactId = store.aisleOverrides?.[storeId]?.[norm];
          const kw = extractSimilarKeyword(it.name);
          const kwId = kw ? store.aisleKeywordOverrides?.[storeId]?.[kw] : "";
          if (exactId && validIds.has(exactId)) {
            destId = exactId;
            verified = true;
          } else if (kwId && validIds.has(kwId)) {
            destId = kwId;
            verified = true;
          } else {
            const res = ShoppingCore.resolveAisleForStore(it.name, it.categories_tags || [], storeId, store.aisleOverrides);
            if (res.verified && validIds.has(res.aisleId)) {
              destId = res.aisleId;
              verified = true;
            } else {
              verified = Boolean(exactId && validIds.has(destId));
            }
          }
        }
        if (!validIds.has(destId)) {
          destId = fallbackId;
          verified = false;
        }
        if (done.has(itemKey(sec.id, it.name))) newDone.add(itemKey(destId, it.name));
        buckets.get(destId).items.push({ ...it, aisleId: destId, aisleVerified: verified });
      }
    }

    list.sections = defs.map((d) => buckets.get(d.id));
    list.done = [...newDone];
    list._done = newDone;
    if (aisleIndex > list.sections.length) aisleIndex = list.sections.length;
  }

  function syncStoreSelects() {
    const stores = allStores();
    const current = activeStoreId();
    for (const sel of [supermarketSelect, $("#newListStore"), $("#chooserNewListStore")]) {
      if (!sel) continue;
      const prev = sel.value;
      const opts = stores.map((s) => new Option(storePickerLabel(s) + (s.builtIn ? "" : " (custom)"), s.id));
      if (sel === supermarketSelect) {
        opts.push(new Option("Manage shops & aisles…", "__manage__"));
      }
      sel.replaceChildren(...opts);
      if (sel === supermarketSelect) {
        if (stores.some((s) => s.id === current)) sel.value = current;
      } else if (prev && stores.some((s) => s.id === prev)) {
        sel.value = prev;
      } else if (stores.some((s) => s.id === current)) {
        sel.value = current;
      }
    }
  }

  function syncAisleDropdowns() {
    const defs = getStoreAisles(activeStoreId());
    const manualAisle = $("#manualAisle");
    if (manualAisle) {
      const prev = manualAisle.value;
      manualAisle.replaceChildren(
        new Option("Auto aisle", ""),
        ...defs.map((a) => new Option(a.title, a.id))
      );
      if (prev && defs.some((a) => a.id === prev)) manualAisle.value = prev;
      else manualAisle.value = "";
    }
  }

  function switchActiveStore(nextId, { silent = false } = {}) {
    if (!allStores().some((s) => s.id === nextId)) return;
    const list = activeList();
    list.storeId = nextId;
    selectedSupermarket = nextId;
    if (typeof syncPricesForLabel === "function") syncPricesForLabel();
    if (canSaveAndShare()) {
      try { localStorage.setItem(window.AisleMateKeys?.SHOP_KEY || "aislemate-store-id", nextId); } catch {}
    }
    hydrateListSectionsForStore(list, nextId, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
    redrawAll();
    renderStorePanel();
    if (typeof renderListsManager === "function") renderListsManager();
    if (productSearch?.value?.trim()) window._amBrowseAddWidget?.search(true);
    if (!silent) toast(`Switched to ${activeStoreName(nextId)}`);
  }

  window._amSwitchStoreFromSelect = (nextId) => {
    if (nextId === "__manage__") {
      syncStoreSelects();
      showView("lists");
      const sd = $("#amStoreDetails");
      if (sd) sd.open = true;
      setTimeout(() => (sd || $("#amStorePanel"))?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      return;
    }
    switchActiveStore(nextId);
  };

  // Ensure initial active list uses its saved store's customised aisles
  {
    const initSid = activeStoreId();
    activeList().storeId = initSid;
    selectedSupermarket = initSid;
    hydrateListSectionsForStore(activeList(), initSid, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
  }

  // Toast helper (supports optional Undo or custom action button, renders above open <dialog> modals)
  let toastTimer;
  function toast(text, action, actionLabel = "Undo") {
    let box = $("#toast");
    if (!box) {
      box = make("div", { id: "toast", hidden: true, role: "status" });
      document.body.append(box);
    }
    const hasPopover = typeof box.showPopover === "function";
    const openDlg = document.querySelector("dialog[open]");
    if (hasPopover) {
      if (box.parentElement !== document.body) document.body.append(box);
      box.setAttribute("popover", "manual");
    } else {
      const targetParent = openDlg || document.body;
      if (box.parentElement !== targetParent) targetParent.append(box);
    }
    const hideToast = () => {
      if (hasPopover) { try { box.hidePopover(); } catch {} }
      box.hidden = true;
      if (box.parentElement !== document.body) document.body.append(box);
    };
    box.replaceChildren(
      make("span", { textContent: text }),
      ...(action ? [btn(actionLabel, () => { action(); hideToast(); }, "")] : [])
    );
    box.hidden = false;
    if (hasPopover) {
      try { box.hidePopover(); } catch {}
      try { box.showPopover(); } catch {}
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6500 : 4800);
  }
  window._amShowToast = toast;
  window.toast = toast;

  let _amAudioCtx=null;
  function scanSoundsOn(){try{return localStorage.getItem(
    "aislemate-scanner-sounds-v1")!=="0"}catch{return true}}
  function primeScanAudio(){try{
    _amAudioCtx=_amAudioCtx||new (window.AudioContext||
      window.webkitAudioContext)();
    if(_amAudioCtx.state==="suspended")_amAudioCtx.resume();
  }catch{}}
  function tone(freq,startMs,durMs){const t=_amAudioCtx.currentTime
    +startMs/1000;const o=_amAudioCtx.createOscillator();
    const g=_amAudioCtx.createGain();o.type="triangle";
    o.frequency.value=freq;g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.24,t+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001,t+durMs/1000);
    o.connect(g).connect(_amAudioCtx.destination);
    o.start(t);o.stop(t+durMs/1000+0.02);}
  function playScanSound(kind,force){ // kind: success|new|alert
    if(!force&&!scanSoundsOn())return; primeScanAudio();
    if(!_amAudioCtx)return;
    try{
      if(kind==="success"){tone(740,0,95);tone(988,105,155);
        navigator.vibrate?.(40);}
      else if(kind==="new"){tone(660,0,90);tone(880,110,90);tone(1175,220,150);
        navigator.vibrate?.([40,40,40]);}
      else if(kind==="alert"){tone(554,0,135);tone(415,165,190);
        navigator.vibrate?.([60,40,60]);}
    }catch{}}
  window._amPlayScanSound=playScanSound;
  let _amWakeLock=null;
  async function setKeepAwake(on){try{
    if(on&&navigator.wakeLock&&!_amWakeLock){
      _amWakeLock=await navigator.wakeLock.request("screen");
      _amWakeLock.addEventListener("release",
        ()=>{_amWakeLock=null;});}
    else if(!on&&_amWakeLock){await _amWakeLock.release();
      _amWakeLock=null;}}catch{}}
  function keepAwakeWanted(){
    try{if(localStorage.getItem("aislemate-keep-awake-v1")==="0")return false;}catch{}
    if(document.hidden)return false;
    const shopping=(!viewTour?.hidden)||(!viewList?.hidden)||barcodeDialog?.open;
    return Boolean(shopping);
  }
  function syncKeepAwake(){
    const on=keepAwakeWanted();
    try{window.NativeTts?.keepAwake?.(on && (!viewTour?.hidden || barcodeDialog?.open));}catch{}
    setKeepAwake(on);
  }
  window._amSetKeepAwake=setKeepAwake;
  window._amSyncKeepAwake=syncKeepAwake;
  document.addEventListener("visibilitychange",()=>syncKeepAwake());
  const _amLastScan={code:"",at:0};
  function enqueueScanOutcome(cleanCode, found, productName, aisleId){
    window.AisleScanLog?.enqueue({
      barcode:cleanCode,
      productName:productName||found?.name||"",
      brand:found?.brand||"",
      category:found?.categories?.[0]||"",
      aisle:aisleId||found?.aisleId||"",
      store:typeof activeStoreId==="function"?activeStoreId():""
    });
  }

  // Unified non-blocking confirmation modal (replaces all native browser confirm() popups)
  const confirmDialog = make("dialog", { id: "amConfirmDialog", className: "am-dialog" });
  confirmDialog.setAttribute("aria-labelledby", "amConfirmTitle");
  document.body.append(confirmDialog);

  function showConfirm(title, message, confirmLabel, onConfirm, danger = false, cancelLabel = "Cancel", onCancel) {
    confirmDialog.replaceChildren(
      make("h3", { id: "amConfirmTitle", textContent: title }),
      make("p", { className: "catalog-status", textContent: message, style: "font-size:.92rem;color:var(--ink)" }),
      make("div", { className: "am-exit-actions" },
        btn(cancelLabel || "Cancel", () => { confirmDialog.close(); onCancel?.(); }, "list-btn"),
        btn(confirmLabel || "Confirm", () => {
          confirmDialog.close();
          onConfirm?.();
        }, danger ? "list-btn danger-solid" : "add-btn")
      )
    );
    confirmDialog.showModal();
  }
  window._amConfirm = showConfirm;
  // List change log modal (ⓘ next to the list name, shared lists only).
  const changeLogDialog = make("dialog", { id: "amChangeLogDialog", className: "am-dialog am-changelog-dialog" });
  changeLogDialog.setAttribute("aria-labelledby", "amChangeLogTitle");
  document.body.append(changeLogDialog);
  function changeLogWhen(at) {
    const d = new Date(at);
    const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today - day) / 86400000);
    if (diffDays === 0) return `Today ${time}`;
    if (diffDays === 1) return `Yesterday ${time}`;
    return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${time}`;
  }
  function openListChangeLog() {
    const list = activeList();
    const entries = ShoppingCore.normalizeChangeLog(list?.changeLog);
    let ownName = "";
    try { ownName = window.AisleHouseholdSync?.getState?.()?.user?.displayName || ""; } catch {}
    const rows = entries.length
      ? entries.map((entry) => make("li", { className: "am-changelog-row" },
          make("span", { className: "am-changelog-text", textContent: entry.text }),
          make("span", { className: "am-changelog-meta", textContent: `${entry.actor === "You" || (ownName && entry.actor === ownName) ? "You" : entry.actor} · ${changeLogWhen(entry.at)}` })
        ))
      : [make("li", { className: "am-changelog-empty", textContent: "No changes yet. Adds, ticks and quantity changes on this shared list will show up here." })];
    changeLogDialog.replaceChildren(
      make("h3", { id: "amChangeLogTitle", textContent: "Change log" }),
      make("p", { className: "catalog-status", textContent: list?.name ? `Recent changes to “${list.name}”, newest first.` : "Recent changes, newest first." }),
      make("ul", { className: "am-changelog-list" }, ...rows),
      make("div", { className: "am-exit-actions" },
        btn("Close", () => changeLogDialog.close(), "add-btn")
      )
    );
    if (!changeLogDialog.open) changeLogDialog.showModal();
    changeLogDialog.querySelector(".am-exit-actions button")?.focus();
  }
  window._amOpenListChangeLog = openListChangeLog;
  document.getElementById("listChangeLogBtn")?.addEventListener("click", openListChangeLog);

  window._amDeleteList = (list) => {
    window._amPreloadDeleteInterstitial?.();
    const count = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);
    showConfirm(
      `Delete “${list.name}”?`,
      count
        ? `This permanently deletes this list and its ${count} item${count === 1 ? "" : "s"}. Your other lists will not be affected.`
        : "This permanently deletes this empty list. Your other lists will not be affected.",
      "Delete list",
      () => {
        const snapshot = JSON.stringify(store.lists);
        const prevActive = store.activeId;
        const prevNoList = Boolean(store.noListSelected);
        store.lists = store.lists.filter((l) => l.id !== list.id);
        if (!store.lists.length) {
          store.activeId = "";
          store.noListSelected = true;
        } else if (store.activeId === list.id) {
          store.activeId = store.lists[0].id;
        }
        aisleIndex = -1;
        saveStore();
        syncStoreSelects();
        syncAisleDropdowns();
        renderListsManager();
        if (typeof renderListChooser === "function" && $("#listChooser")?.open) renderListChooser();
        redrawAll();
        toast(`Deleted “${list.name}”`, () => {
          store.lists = JSON.parse(snapshot);
          store.activeId = prevActive;
          store.noListSelected = prevNoList;
          saveStore();
          syncStoreSelects();
          syncAisleDropdowns();
          renderListsManager();
          if (typeof renderListChooser === "function" && $("#listChooser")?.open) renderListChooser();
          redrawAll();
        });
        setTimeout(() => window._amTriggerDeleteInterstitial?.("list"), 250);
      },
      true
    );
  };

  // Price estimator (honest GBP estimates — never presented as live prices)
  const REPORTED_PRICES = window.PRICES?.items || {};
  const PRICE_GUESS = [
    [/foil|toilet|washing|cleaner|\bbin /, 2], [/\bwater\b/, 0], [/stock|gravy|bouillon/, 1.2],
    [/olive oil/, 4.5], [/\boil\b/, 2.2], [/saffron/, 3.5], [/vanilla/, 2],
    [/salt\b|peppercorn|black pepper|spices?\b|powder|paprika|cumin|cinnamon|nutmeg|turmeric|oregano|thyme|basil|rosemary|bay lea|masala|flake/, 1],
    [/coconut milk/, 1.2], [/peanut butter/, 2], [/mince|beef mince/, 3.5], [/steak|beef|lamb|venison/, 6],
    [/chicken breast|chicken thigh/, 4], [/chicken|turkey|duck/, 4.5], [/sausage/, 2.5],
    [/bacon|pancetta|chorizo|ham\b|gammon/, 2.5], [/pork/, 4], [/prawn|salmon|seafood|squid|mussel/, 4],
    [/fish|cod|haddock|tuna/, 3.5], [/parmesan|feta|mozzarella|mascarpone/, 2.2], [/cheese|cheddar/, 2.8],
    [/butter/, 2], [/cream|creme|yogh?urt/, 1.4], [/milk/, 1.65], [/egg/, 2],
    [/spaghetti|pasta|penne|macaroni|noodle/, 1], [/rice/, 1.5], [/flour|sugar/, 1.2],
    [/bread|bun|roll|naan|pitta|wrap|tortilla/, 1.3], [/pastry/, 1.6], [/sauce|paste|passata|curry/, 1.4],
    [/\btin(?:ned|s)?\b|chopped tomato|bean|chickpea|lentil/, 0.8],
    [/honey|syrup|jam|mustard|vinegar|ketchup|mayonnaise/, 1.5],
    [/onion|potato|carrot/, 1], [/garlic|ginger|lemon|lime|chill?i/, 0.7],
    [/wine|beer|cider/, 6], [/\brum\b|vodka|\bgin\b|whisk|brandy|sherry/, 16],
    [/pizza/, 3], [/chocolate|biscuit|crisp|sweet|quality street|celebrations/, 2.5],
    [/gateau|cheesecake/, 3],
  ];
  const AISLE_PRICE_DEFAULT = {
    fruit: 1.1, meat: 4, dairy: 2, bakery: 1.4, cupboard: 1.3, breakfast: 1.8,
    hotdrinks: 2.5, treats: 2, drinks: 1.6, alcohol: 9, frozen: 2.5, chilled: 2.5,
    house: 2, health: 2.5, baby: 3, pets: 3, other: 1.5,
  };
  function estimatePrice(item) {
    if (typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0) {
      return { unit: item.price, source: "custom" };
    }
    if (typeof item._estPrice === "number" && Number.isFinite(item._estPrice) && item._estPrice > 0) {
      return { unit: item._estPrice, source: "estimate" };
    }
    // Baby formula is £11–£13.70 a tub, never generic milk (£1.65) or the
    // baby-aisle default (£3) — owner device test 31 Dec 2026. Size/brand
    // may be in the name, note ("Medium · Cow & Gate") or quantity.
    const FORMULA_RE = /\b(?:baby formula|infant (?:milk|formula)|follow[- ]on milk|growing[- ]up milk|cow\s*(?:&|and)\s*gate|aptamil|sma (?:first|follow|growing)|hipp (?:organic )?(?:first|follow|growing))\b/i;
    const formulaText = `${item.name || ""} ${item.note || ""} ${item.quantity || ""}`;
    if (FORMULA_RE.test(formulaText)) {
      const unit = /\blarge\b/i.test(formulaText) ? 13.7
        : /\baptamil\b/i.test(formulaText) ? 13.5
        : /\b(?:cow\s*(?:&|and)\s*gate|sma)\b/i.test(formulaText) ? 11
        : 12;
      return { unit, source: "estimate" };
    }
    const key = ShoppingCore.normalizeName(item.name);
    const rep = REPORTED_PRICES[key];
    if (rep && rep.count >= 2) return { unit: rep.price, source: "reported" };
    const low = String(item.name || "").toLowerCase();
    const hit = PRICE_GUESS.find(([rx]) => rx.test(low));
    const fallback = hit ? hit[1] : AISLE_PRICE_DEFAULT[item.aisleId || ShoppingCore.assignAisle(item.name)] || 1.5;
    return { unit: fallback, source: "estimate" };
  }
  window.AisleMateEstimatePrice = (item) => estimatePrice(item);
  function packCount(item) {
    if (window.ShoppingCore?.calculatePackCount) {
      return window.ShoppingCore.calculatePackCount(item, REPORTED_PRICES);
    }
    const u = String(item.unit || "each").toLowerCase();
    return ["g", "ml", "pinch"].includes(u) ? 1 : Math.max(1, Math.ceil(Number(item.qty) || 1));
  }
  function itemTotalCost(item) {
    const p = estimatePrice(item);
    return { total: p.unit * packCount(item), source: p.source };
  }
  function missingSet(list = activeList()) {
    if (!list) return new Set();
    if (!(list._missing instanceof Set)) list._missing = new Set(list.missing || []);
    return list._missing;
  }
  function persistMissing(list = activeList()) {
    if (!list || list._isPlaceholder) return;
    list.missing = [...missingSet(list)];
    saveStore();
  }
  function isItemMissing(sec, it, list = activeList()) {
    if (!sec || !it || !list) return false;
    return missingSet(list).has(itemKey(sec.id, it.name));
  }
  function getMissingEntries(list = activeList()) {
    if (!list) return [];
    const done = list._done instanceof Set ? list._done : new Set(list.done || []);
    const missing = missingSet(list);
    const out = [];
    for (const sec of (list.sections || [])) {
      for (const it of (sec.items || [])) {
        const key = itemKey(sec.id, it.name);
        if (missing.has(key) && !done.has(key)) out.push({ sec, it, key });
      }
    }
    return out;
  }
  function basketTotal() {
    return sections().flatMap((s) => s.items.filter((it) => !isItemMissing(s, it)).map((it) => ({ ...it, aisleId: s.id })))
      .reduce((sum, it) => sum + itemTotalCost(it).total, 0);
  }
  function isAisleVerified(itemName, storeId = activeStoreId()) {
    const norm = ShoppingCore.normalizeName(itemName);
    const defs = getStoreAisles(storeId);
    const validIds = new Set(defs.map((a) => a.id));
    const exactId = store.aisleOverrides?.[storeId]?.[norm];
    if (exactId && validIds.has(exactId)) return true;
    const kw = extractSimilarKeyword(itemName);
    const kwId = kw ? store.aisleKeywordOverrides?.[storeId]?.[kw] : "";
    return Boolean(kwId && validIds.has(kwId));
  }
  function resolveAisle(name, categories = [], storeId = activeStoreId(), unit = "") {
    const defs = getStoreAisles(storeId);
    const validIds = new Set(defs.map((a) => a.id));
    const norm = ShoppingCore.normalizeName(name);
    const exactId = store.aisleOverrides?.[storeId]?.[norm];
    if (exactId && validIds.has(exactId)) return { aisleId: exactId, verified: true };
    const kw = extractSimilarKeyword(name);
    const kwId = kw ? store.aisleKeywordOverrides?.[storeId]?.[kw] : "";
    if (kwId && validIds.has(kwId)) return { aisleId: kwId, verified: true };
    const res = ShoppingCore.resolveAisleForStore(name, categories, storeId, store.aisleOverrides, unit);
    if (validIds.has(res.aisleId)) return res;
    const fallback = validIds.has("other") ? "other" : defs[defs.length - 1]?.id || "other";
    return { aisleId: fallback, verified: false };
  }
  window._amResolveAisle = (name, cats, sid, unit) => resolveAisle(name, cats, sid, unit);
  function applyKeywordToMatchingItems(keyword, destId, storeId) {
    if (!keyword || !destId) return 0;
    const list = activeList();
    const dest = list.sections.find((s) => s.id === destId);
    if (!dest) return 0;
    const done = doneSet();
    let moved = 0;
    for (const sec of list.sections) {
      if (sec.id === destId) continue;
      const keep = [];
      for (const it of sec.items) {
        const norm = ShoppingCore.normalizeName(it.name);
        const hasExact = Boolean(store.aisleOverrides?.[storeId]?.[norm]);
        if (!hasExact && extractSimilarKeyword(it.name) === keyword) {
          if (done.delete(itemKey(sec.id, it.name))) done.add(itemKey(destId, it.name));
          dest.items.push({ ...it, aisleId: destId, aisleVerified: true });
          moved++;
        } else {
          keep.push(it);
        }
      }
      sec.items = keep;
    }
    if (moved) persistDone();
    return moved;
  }

  // Quiet local learning of within-aisle ticking order (100% on-device)
  function seqKeyFor(listId, aisleId) { return `${listId}:${aisleId}`; }
  function trackTickOrder(sec, itemName, checked) {
    const key = seqKeyFor(activeList().id, sec.id);
    const seq = tickSeqByList.get(key) || [];
    const norm = ShoppingCore.normalizeName(itemName);
    const idx = seq.indexOf(norm);
    if (checked) {
      if (idx < 0) seq.push(norm);
      else return;
    } else if (idx >= 0) {
      seq.splice(idx, 1);
    }
    tickSeqByList.set(key, seq);
  }
  function recordAisleOrder(sec, storeId = activeStoreId()) {
    if (!sec || sec.items.length < 2) return;
    const key = seqKeyFor(activeList().id, sec.id);
    const seq = tickSeqByList.get(key);
    if (!seq || seq.length < 2) return;
    store.aisleItemOrder[storeId] = store.aisleItemOrder[storeId] || {};
    const bucket = store.aisleItemOrder[storeId][sec.id] || {};
    seq.forEach((norm, idx) => {
      const prev = bucket[norm] || { avg: idx, count: 0 };
      const count = prev.count + 1;
      bucket[norm] = { avg: Math.round(((prev.avg * prev.count + idx) / count) * 100) / 100, count };
    });
    store.aisleItemOrder[storeId][sec.id] = bucket;
    tickSeqByList.delete(key);
    saveStore();
  }
  function hasLearnedOrderDiff(sec, storeId = activeStoreId()) {
    const bucket = store.aisleItemOrder?.[storeId]?.[sec.id];
    if (!bucket || sec.items.length < 2) return false;
    const ranked = sec.items
      .map((it, idx) => ({ idx, rec: bucket[ShoppingCore.normalizeName(it.name)] }))
      .filter((x) => x.rec && x.rec.count >= 2);
    if (ranked.length < 2) return false;
    const sorted = [...ranked].sort((a, b) => a.rec.avg - b.rec.avg);
    return sorted.some((x, i) => x.idx !== ranked[i].idx);
  }
  function orderedAisleItems(sec, storeId = activeStoreId()) {
    if (!store.useLearnedOrder?.[storeId] || !hasLearnedOrderDiff(sec, storeId)) return sec.items;
    const bucket = store.aisleItemOrder?.[storeId]?.[sec.id] || {};
    return sec.items
      .map((it, idx) => {
        const rec = bucket[ShoppingCore.normalizeName(it.name)];
        return { it, idx, rank: rec && rec.count >= 2 ? rec.avg : 1000 + idx };
      })
      .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
      .map((x) => x.it);
  }
  function isAddDrawerVisible() {
    return !store.noListSelected && store.lists.length > 0;
  }
  let activeListSubtab = "list";
  try {
    const savedListSub = sessionStorage.getItem("aislemate-active-list-subtab-v1");
    if (savedListSub === "list" || savedListSub === "add") activeListSubtab = savedListSub;
  } catch {}
  function syncAddDrawer() {
    if (!addDrawer) return;
    addDrawer.hidden = activeListSubtab !== "add" || !isAddDrawerVisible();
  }
  function addSmartItems(entries) {
    const list = activeList();
    if (list._isPlaceholder) {
      toast("Create or select a list first.");
      return false;
    }
    if (!viewList.hidden && addDrawer && !addDrawer.hidden) addPanelOpen = true;
    const sid = activeStoreId();
    const defs = getStoreAisles(sid);
    const validIds = new Set(defs.map((a) => a.id));
    const fallback = validIds.has("other") ? "other" : defs[defs.length - 1]?.id || "other";
    const prepared = entries.map((e) => {
      const resolved = e.aisleId && validIds.has(e.aisleId)
        ? { aisleId: e.aisleId, verified: Boolean(e.verified) }
        : resolveAisle(e.name, [], sid, e.unit || "");
      return {
        qty: 1,
        unit: "each",
        ...e,
        aisleId: validIds.has(resolved.aisleId) ? resolved.aisleId : fallback,
        aisleVerified: resolved.verified,
      };
    });
    mergeIntoList(list, prepared);
    persistDone();
    prepared.forEach((e) => rememberRecentItem(e.name));
    redrawAll();
    return true;
  }
  window._amAddSmartItems = addSmartItems;
  function findDuplicateOnActiveList(name, code = "") {
    const list = activeList();
    if (!list || list._isPlaceholder) return null;
    if (typeof window._amFindDuplicateInList === "function") {
      return window._amFindDuplicateInList(list, name, code);
    }
    const cleanCode = String(code || "").trim();
    const hasRealCode = Boolean(cleanCode && !/^(?:price-\d+|offline-\d+|manual:|recipe:|usage:)/.test(cleanCode));
    const norm = ShoppingCore.normalizeName(name);
    for (const sec of list.sections || []) {
      for (const it of sec.items || []) {
        if (hasRealCode && it.productCode && ProductCatalog?.productKey?.(it.productCode) === ProductCatalog?.productKey?.(cleanCode)) {
          return { sec, item: it };
        }
        if (norm && ShoppingCore.normalizeName(it.name) === norm) {
          return { sec, item: it };
        }
      }
    }
    return null;
  }
  function addCatalogProductToList(product, name, opts = {}) {
    if (typeof addProductToList === "function") {
      return addProductToList(product, name);
    }
    const cleanName = String(name || product?.product_name || product?.product_name_en || "").trim();
    if (!cleanName) return false;
    const dup = findDuplicateOnActiveList(cleanName, product?.code);
    if (dup) {
      const msg = `“${dup.item.name}” is already in ${dup.sec.title}.`;
      if (opts.statusEl) opts.statusEl.textContent = msg;
      toast(msg);
      return false;
    }
    const ok = addSmartItems([{
      name: cleanName,
      qty: Number(opts.qty) || 1,
      unit: opts.unit || "each",
      aisleId: product?.aisleId || resolveAisle(cleanName, product?.categories_tags || [], activeStoreId()).aisleId,
      productCode: String(product?.code || ""),
      verified: isAisleVerified(cleanName),
      price: typeof product?._livePrice === "number" ? product._livePrice : opts.price,
    }]);
    if (!ok) return false;
    const dest = resolveAisle(cleanName, product?.categories_tags || [], activeStoreId()).aisleId;
    toast(`Added “${cleanName}” → ${aisleTitleFor(dest)}`);
    return true;
  }
  function addCustomOrParsedToList(rawText, opts = {}) {
    const typed = String(rawText || "").trim();
    if (!typed) return false;
    const list = activeList();
    if (list._isPlaceholder) {
      toast("Create or select a list first.");
      if (opts.statusEl) opts.statusEl.textContent = "Create or select a list first.";
      return false;
    }
    const hasMulti = /[,;\n]/.test(typed);
    const parsed = hasMulti && ShoppingCore.parseVoiceInput
      ? ShoppingCore.parseVoiceInput(typed)
      : [(ShoppingCore.parseIngredient ? ShoppingCore.parseIngredient(typed) : { name: typed, qty: 1, unit: "each" })];
    const items = (parsed && parsed.length ? parsed : [{ name: typed, qty: 1, unit: "each" }])
      .map((it) => ({
        name: String(it?.name || "").trim(),
        qty: it?.qty > 0 ? it.qty : 1,
        unit: it?.unit || "each",
      }))
      .filter((it) => it.name);
    if (!items.length) return false;

    const toAdd = [];
    const duplicates = [];
    for (const it of items) {
      const dup = findDuplicateOnActiveList(it.name);
      if (dup) {
        duplicates.push(dup);
        continue;
      }
      if (toAdd.some((x) => ShoppingCore.normalizeName(x.name) === ShoppingCore.normalizeName(it.name))) {
        continue;
      }
      toAdd.push({
        ...it,
        verified: isAisleVerified(it.name),
        ...(opts.source ? { source: { ...opts.source, qty: it.qty, unit: it.unit } } : {}),
      });
    }
    if (!toAdd.length) {
      const firstDup = duplicates[0];
      if (firstDup) {
        showConfirm(
          "Already on list — add another?",
          `“${firstDup.item.name}” is already on your list.`,
          "Add another",
          () => {
            const prevQty = firstDup.item.qty;
            firstDup.item.qty = (Number(firstDup.item.qty) || 1) + 1;
            ShoppingCore.untickIfQtyIncreased?.(activeList(), firstDup.sec.id, firstDup.item.name, prevQty, firstDup.item.unit, firstDup.item.qty, firstDup.item.unit);
            persistDone();
            redrawAll();
          }
        );
        return false;
      }
      const msg = `“${typed}” is already on your list.`;
      if (opts.statusEl) opts.statusEl.textContent = msg;
      toast(msg);
      return false;
    }
    if (toAdd.length === 1 && typeof window._amAddCustomToActiveList === "function") {
      const ok = window._amAddCustomToActiveList(toAdd[0].name, {
        qty: toAdd[0].qty,
        unit: toAdd[0].unit,
        statusEl: opts.statusEl,
      });
      if (!ok) return false;
    } else {
      if (!addSmartItems(toAdd)) return false;
      const firstAisle = resolveAisle(toAdd[0].name, [], activeStoreId(), toAdd[0].unit).aisleId;
      const msg = toAdd.length === 1
        ? `Added “${toAdd[0].name}” → ${aisleTitleFor(firstAisle)}`
        : `Added ${toAdd.length} items${duplicates.length ? ` (${duplicates.length} duplicate${duplicates.length === 1 ? "" : "s"} skipped)` : ""}`;
      if (opts.statusEl) opts.statusEl.textContent = msg;
      toast(msg);
    }
    return { added: toAdd, skipped: duplicates };
  }
  function renameListItem(oldAisleId, oldName, newName, preferredAisleId = "") {
    const list = activeList();
    if (!list || !oldName || !newName) return false;
    const oldNorm = ShoppingCore.normalizeName(oldName);
    let srcSec = list.sections.find((s) => s.id === oldAisleId && s.items.some((i) => ShoppingCore.normalizeName(i.name) === oldNorm))
      || list.sections.find((s) => s.items.some((i) => ShoppingCore.normalizeName(i.name) === oldNorm));
    if (!srcSec) return false;
    const idx = srcSec.items.findIndex((i) => ShoppingCore.normalizeName(i.name) === oldNorm);
    if (idx < 0) return false;
    const item = srcSec.items[idx];
    const done = doneSet();
    const wasDone = done.delete(itemKey(srcSec.id, item.name));
    srcSec.items.splice(idx, 1);
    const sid = list.storeId || activeStoreId();
    const resolved = preferredAisleId
      ? { aisleId: preferredAisleId, verified: Boolean(item.aisleVerified) }
      : resolveAisle(newName, [], sid, item.unit || "");
    const updated = {
      ...item,
      name: newName,
      aisleId: resolved.aisleId,
      aisleVerified: Boolean(resolved.verified),
    };
    mergeIntoList(list, [updated]);
    if (wasDone) done.add(itemKey(updated.aisleId, newName));
    persistDone();
    redrawAll();
    return true;
  }
  window._amRenameListItem = renameListItem;
  function ensureBottomDock() {
    let dock = document.getElementById("amBottomDock");
    if (!dock) {
      dock = make("div", { id: "amBottomDock" });
      const appEl = document.getElementById("app");
      if (appEl && appEl.parentElement) appEl.after(dock);
      else document.body.append(dock);
    }
    const desired = [
      document.getElementById("amStickyTotal"),
      document.getElementById("amAdSlot"),
      document.getElementById("tabs"),
    ].filter(Boolean);
    const sameOrder =
      dock.children.length === desired.length &&
      desired.every((el, i) => dock.children[i] === el);
    if (!sameOrder) {
      for (const el of desired) dock.append(el);
    }
    return dock;
  }
  function updateStickyTotalBar() {
    let bar = document.getElementById("amStickyTotal");
    const dock = ensureBottomDock();
    if (!bar) {
      bar = make("div", { id: "amStickyTotal" });
      bar.style.cssText = "padding:.5rem .9rem;background:var(--card);border-top:1px solid var(--line);color:var(--ink);font-size:.86rem;font-weight:750;text-align:center;box-shadow:0 -4px 14px rgba(17,30,23,.06);font-variant-numeric:tabular-nums";
      dock.prepend(bar);
    }
    ensureBottomDock();
    const onShop = !viewTour?.hidden && !document.body.classList.contains("in-end-of-shop");
    const totalN = typeof totalItems === "function" ? totalItems() : 0;
    const show = Boolean(onShop && totalN > 0);
    bar.hidden = !show;
    document.body.classList.toggle("am-has-sticky-total", show);
    if (show) {
      const ticked = typeof doneCount === "function" ? doneCount() : 0;
      const est = typeof basketTotal === "function" ? basketTotal() : 0;
      bar.textContent = `${ticked}/${totalN} ticked · Est. £${est.toFixed(2)}`;
    }
    if (typeof syncChromeVars === "function") syncChromeVars();
  }
  window._amUpdateStickyTotalBar = updateStickyTotalBar;
  window._amListTotals = () => ({
    total: typeof totalItems === "function" ? totalItems() : 0,
    ticked: typeof doneCount === "function" ? doneCount() : 0,
    est: basketTotal(),
  });
  function rememberRecentItem(name) {
    const clean = String(name || "").trim();
    if (!clean) return;
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem("aislemate-recent-items-v1") || "[]"); } catch { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    const norm = ShoppingCore.normalizeName(clean);
    arr = [clean, ...arr.filter((n) => ShoppingCore.normalizeName(n) !== norm)].slice(0, 10);
    try { localStorage.setItem("aislemate-recent-items-v1", JSON.stringify(arr)); } catch {}
    renderRecentItemsRow();
  }
  function getRecentItemsList() {
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem("aislemate-recent-items-v1") || "[]"); } catch { arr = []; }
    return Array.isArray(arr) ? arr.filter((n) => typeof n === "string" && n.trim()) : [];
  }
  function renderRecentItemsRow() {
    const stale = document.getElementById("amRecentItems");
    if (stale) { stale.hidden = true; stale.replaceChildren(); }
    if (typeof renderUsualsCard === "function") renderUsualsCard({ force: true });
  }
  function redrawAll() {
    saveStore();
    updateHeader();
    syncAddDrawer();
    renderBudgetBar();
    renderUsualsCard();
    renderFavouritesBar();
    renderFullList();
    refreshCurrent();
    updateStickyTotalBar();
    renderRecentItemsRow();
    syncKeepAwake();
  }

  // Material 3 adaptive Light & Dark theme — Emerald Forest / Soft Mint / Warm Amber / Soft Off-White
  const style = make("style", {
    textContent: `
      :root{
        color-scheme:light dark;
        --bg:#FBFDFA;--card:#FFFFFF;--paper:#EFF4F0;--ink:#111E17;--muted:#55645C;--line:#DCE5DE;
        --primary:#146B46;--primary-ink:#FFFFFF;--head:#146B46;--leaf:#146B46;--good:#146B46;
        --primary-btn:#146B46;--primary-btn-fg:#FFFFFF;
        --mint:#D2ECD9;--on-mint:#093622;--accent:#D2ECD9;--lime:#B86800;
        --amber:#B86800;--amber-soft:#FBEAD2;--on-amber-soft:#6C3B00;
        --red:#BA1A1A;--danger-bg:#FDE7E7;
        --hero-bg:#FFFFFF;--hero-border:#DCE5DE;--hero-fg:#111E17;--hero-muted:#55645C;
        --toast-bg:#146B46;--toast-fg:#FFFFFF;--toast-accent:#FBDCA9;
        --shadow:0 6px 24px rgba(17,30,23,.06);
      }
      @media(prefers-color-scheme:dark){
        :root{
          --bg:#0E1612;--card:#16211C;--paper:#1E2B25;--ink:#EDF3EF;--muted:#9FB0A6;--line:#2A3932;
          --primary:#7BD8AB;--primary-ink:#093622;--head:#7BD8AB;--leaf:#7BD8AB;--good:#7BD8AB;
          --primary-btn:#146B46;--primary-btn-fg:#FFFFFF;
          --mint:#1C4433;--on-mint:#D2ECD9;--accent:#1C4433;--lime:#F2B463;
          --amber:#F2B463;--amber-soft:#4A2F0A;--on-amber-soft:#FBDCA9;
          --red:#FFB4AB;--danger-bg:#531D1A;
          --hero-bg:#16211C;--hero-border:#2A3932;--hero-fg:#EDF3EF;--hero-muted:#9FB0A6;
          --toast-bg:#1C4433;--toast-fg:#EDF3EF;--toast-accent:#F2B463;
          --shadow:0 8px 28px rgba(0,0,0,.32);
        }
      }

      [hidden]{display:none!important}
      html{height:auto!important;min-height:100%!important;overflow-x:clip!important;scroll-padding-top:calc(var(--am-header-h,132px) + .65rem);scroll-padding-bottom:calc(var(--am-dock-h,4.45rem) + 1.25rem)}
      html body{height:auto!important;min-height:100dvh!important;display:flex!important;flex-direction:column!important;overflow-x:clip!important;padding-bottom:0!important;background:var(--bg)!important;color:var(--ink)!important;font-family:Figtree,system-ui,-apple-system,sans-serif}
      #app{flex:1 0 auto!important;width:100%!important;padding-bottom:calc(var(--am-dock-h,4.45rem) + 1.5rem)!important;box-sizing:border-box}
      #amBottomDock{position:sticky;bottom:0;left:0;right:0;width:100%;margin-top:auto;flex:none;display:flex;flex-direction:column;z-index:30;background:transparent}
      #amBottomDock>:is(#amStickyTotal,.am-ad-slot,#tabs){position:static!important;bottom:auto!important;left:auto!important;right:auto!important;width:100%!important;z-index:auto!important}
      header{position:sticky!important;top:0!important;z-index:26!important;padding:.52rem 1rem .55rem!important;background:color-mix(in srgb,var(--bg) 94%,var(--card))!important;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:var(--ink)!important;border-bottom:1px solid color-mix(in srgb,var(--line) 75%,transparent)!important}
      @media(max-width:420px){header{padding:.5rem .85rem .52rem!important}}
      header .header-inner{display:flex;flex-wrap:wrap!important;align-items:center;justify-content:space-between;gap:.18rem .55rem!important;max-width:34rem!important;margin:0 auto!important}
      header .header-top{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:.5rem!important;flex:1 1 100%!important;min-width:0!important;flex-wrap:nowrap!important}
      header .header-brand{display:flex!important;align-items:center!important;gap:.4rem!important;min-width:0!important;flex:0 1 auto!important}
      header h1{margin:0!important;flex:0 1 auto!important;min-width:0!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;color:var(--muted)!important;font-size:.82rem!important;font-weight:750!important;letter-spacing:-.01em!important;line-height:1.15!important}
      header .header-copy{flex:1 1 100%!important;min-width:0!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;gap:.14rem!important}
      header .header-meta-row{order:2!important;margin-left:0!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;flex-wrap:wrap!important;gap:.28rem .5rem!important;min-width:0!important;flex:1 1 auto!important;width:100%!important}
      header .header-list-label{flex:0 1 auto!important;min-width:0!important;color:var(--muted)!important;font-size:.7rem!important;font-weight:750!important;white-space:nowrap!important;letter-spacing:0!important}
      header .header-list-label:not(.shared){display:none!important}
      header .header-progress{flex:0 1 auto!important;min-width:0!important;max-width:100%!important}
      header #count{text-align:left!important;font-size:.78rem!important;font-weight:650!important;color:var(--muted)!important;line-height:1.25!important;white-space:normal!important;font-variant-numeric:tabular-nums}
      #listName,.list-switch{order:0!important;position:relative!important;width:auto!important;max-width:100%!important;flex:1 1 auto!important;display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;text-align:left!important;gap:.42rem!important;min-width:0!important;background:transparent!important;border:0!important;border-radius:10px!important;padding:.14rem .4rem .14rem 0!important;margin:0!important;color:var(--ink)!important;font-size:1.22rem!important;font-weight:800!important;letter-spacing:-.025em!important;line-height:1.2!important;box-shadow:none!important;min-height:40px!important;height:auto!important;white-space:normal!important;overflow:visible!important;text-overflow:clip!important;overflow-wrap:break-word!important}
      #listName::before,.list-switch::before{content:""!important;display:block!important;flex:none!important;width:1.05rem!important;height:1.05rem!important;background:var(--primary)!important;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'/%3E%3C/svg%3E") center/contain no-repeat!important;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'/%3E%3C/svg%3E") center/contain no-repeat!important}
      #listName::after,.list-switch::after{background:var(--muted)!important;width:.86rem!important;height:.86rem!important;margin-left:.08rem!important}
      #listName.shared,.list-switch.shared{padding:.14rem .4rem .14rem 0!important;margin:0!important;background:transparent!important;color:var(--ink)!important;border:0!important}
      #listName.shared::before,.list-switch.shared::before{background:var(--amber)!important}
      #listName.shared::after,.list-switch.shared::after{background:var(--muted)!important}
      .list-switch:hover,.list-switch:focus-visible{color:var(--primary)!important;background:color-mix(in srgb,var(--mint) 42%,transparent)!important;padding-left:.35rem!important;margin-left:-.35rem!important}
      @media(max-width:420px){header h1{font-size:.8rem!important}#listName,.list-switch{font-size:1.15rem!important}}
      header .progress-row{position:absolute!important;left:0!important;right:0!important;bottom:-1px!important;display:flex!important;align-items:center!important;margin:0!important;padding:0!important;pointer-events:none!important}
      header .progress-row[hidden]{display:none!important}
      header .progress{flex:1 1 auto!important;height:2.5px!important;margin:0!important;background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;overflow:hidden!important}
      header .progress>*{background:var(--primary)!important;border-radius:0 999px 999px 0!important}

      .am-list-switch-row{order:1!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:.6rem!important;min-width:0!important;flex:1 1 100%!important;width:100%!important}
      .am-list-switch-row #listName{flex:0 1 auto!important}
      #amListLogBtn{order:1!important;margin-left:0!important;flex:none!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;border-radius:12px!important;border:1px solid var(--line)!important;background:var(--paper)!important;color:var(--muted)!important;font:800 1.05rem/1 Inter,system-ui,sans-serif!important;display:grid!important;place-items:center!important;cursor:pointer!important;box-shadow:none!important;padding:0!important;transition:background .15s ease,color .15s ease,border-color .15s ease}
      #amListLogBtn[hidden]{display:none!important}
      #amListLogBtn:hover,#amListLogBtn:focus-visible{border-color:color-mix(in srgb,var(--primary) 45%,var(--line))!important;background:var(--mint)!important;color:var(--on-mint)!important}
      .am-log-list{display:flex;flex-direction:column;gap:.45rem;max-height:58vh;overflow-y:auto;padding:.2rem 0 calc(var(--am-dock-h,4.45rem) + 1rem);margin:.5rem 0}
      .am-log-row{padding:.55rem .7rem;border:1px solid var(--line);border-radius:12px;background:var(--paper);display:grid;gap:.16rem}
      .am-log-text{font-size:.88rem;font-weight:650;color:var(--ink);line-height:1.35}
      .am-log-meta{font-size:.76rem;color:var(--muted)}
      .am-missing-badge{display:inline-block;margin-left:.35rem;font-size:.76rem;font-weight:700;color:var(--amber)}
      label.item,.am-dialog,.am-dialog button,.am-dialog h3{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}
      .am-dialog input,.am-dialog textarea,.am-dialog select{-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}
      #amItemActionDialog .am-actions button,#amItemActionDialog .am-item-action-list button{min-height:48px!important;width:100%!important}
      #amSupportCard{display:grid!important}
      #amSupportCard[hidden]{display:grid!important}
      #amSupportCard .am-support-row a{text-decoration:none!important;white-space:nowrap!important}
      .am-support-card{margin:0 0 .9rem;padding:1.15rem 1rem 1.25rem;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);display:grid;gap:1.15rem;scroll-margin-top:calc(var(--am-header-h,132px) + .65rem)}
      .am-support-card h3{margin:0;font-size:1.05rem;font-weight:800;line-height:1.25;color:var(--ink)}
      .am-support-card .am-pro-note{margin:0;line-height:1.42}
      .am-support-actions{display:flex;flex-direction:column;gap:.6rem;margin-top:0}
      .am-support-actions .add-btn{width:100%;min-height:52px;padding:.7rem 1rem;border-radius:14px;font:800 .95rem Nunito,system-ui,sans-serif;justify-content:center;text-decoration:none}
      .am-support-row{display:grid;grid-template-columns:1fr 1fr;gap:.7rem;margin-top:0}
      .am-support-row .list-btn{width:100%;min-height:50px;padding:.6rem .8rem;border-radius:14px;font:750 .88rem Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-support-timer-row{display:flex;align-items:center;gap:.45rem;margin:.05rem 0 .2rem}
      .am-support-timer-row .am-tab-timer{display:inline-flex;align-items:center;gap:.35rem;font-size:.84rem;font-weight:800;padding:.26rem .75rem;border-radius:999px;background:var(--mint);color:var(--on-mint);line-height:1.2}
      #tabs button{align-content:start!important;padding-top:.28rem!important;padding-bottom:.24rem!important}
      .am-tab-timer{display:block;font-size:.64rem;font-weight:750;line-height:1.05;letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:var(--primary);margin-top:-.08rem}
      .am-tab-timer.is-due{color:var(--amber)}
      .am-tab-timer[hidden]{display:none!important}
      .am-recipe-leave-actions{display:grid;grid-template-columns:1fr 1fr;gap:.55rem;margin-top:.75rem}
      .am-recipe-leave-actions button{min-height:48px!important;border-radius:12px!important;font-weight:750!important}
      #app :is(.add-panel,.section-card,.lists-panel){background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important;box-shadow:var(--shadow)!important}
      #app :is(input:not([type=checkbox]),select,textarea){background:var(--paper)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
      #app :is(.add-btn,.nav-btn){background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border:0!important;min-height:48px!important;display:inline-flex;align-items:center;justify-content:center;text-align:center}
      #app :is(.list-btn,.chips button),#app .nav-btn.secondary{background:var(--card)!important;color:var(--primary)!important;border:1.5px solid var(--line)!important;min-height:48px!important;display:inline-flex;align-items:center;justify-content:center;text-align:center}
      #app .list-btn.primary{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:var(--primary-btn)!important}
      #app .list-btn.danger{color:var(--red)!important;border-color:color-mix(in srgb,var(--red) 45%,transparent)!important;background:var(--card)!important}
      #app .ghost-btn{color:var(--muted)!important;border-color:var(--line)!important;min-height:48px!important;display:inline-flex;align-items:center;justify-content:center;text-align:center}
      #app .camera-btn{background:var(--card)!important;color:var(--ink)!important;border:1.5px solid var(--line)!important;min-height:48px!important}
      #app .qty-btn{background:var(--paper)!important;color:var(--ink)!important}
      .item-name .qty{background:var(--mint)!important;color:var(--on-mint)!important}
      label.item{border-color:var(--line)!important;min-height:3.35rem;gap:.45rem!important}
      label.item input[type=checkbox]{margin:0 -6px 0 -13px!important}
      input[type=checkbox]{width:48px!important;height:48px!important;min-width:48px!important;min-height:48px!important;border:0!important;background:transparent!important}
      input[type=checkbox]::before{border-color:var(--muted)!important;background:transparent!important}
      input[type=checkbox]:checked::before{border-color:var(--primary-btn)!important;background:var(--primary-btn)!important}
      .catalog-result,.preference-category{background:var(--paper)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
      .meal-search-row{display:flex;gap:.5rem;margin-bottom:.85rem}
      .meal-search-row input{min-height:48px!important;padding:.45rem .85rem!important;border-radius:12px!important}
      .meal-search-row button{min-height:48px!important;padding:0 .95rem!important;border-radius:12px!important}
      #mealResults{display:grid;grid-template-columns:1fr;gap:1.1rem;margin-top:.35rem}
      @media(min-width:600px){#mealResults{grid-template-columns:repeat(2,minmax(0,1fr));gap:1.1rem}}
      #app .meal-card{display:flex;flex-direction:column;overflow:hidden;padding:0;border-radius:18px;background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important;box-shadow:0 3px 14px rgba(0,0,0,.055);transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}
      @media(hover:hover){#app .meal-card:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(0,0,0,.1);border-color:color-mix(in srgb,var(--primary) 38%,var(--line))!important}}
      #app .meal-card-media{position:relative;width:100%!important;height:auto!important;aspect-ratio:16/10;overflow:hidden;background:var(--paper);flex:none;display:block;border-radius:18px 18px 0 0!important}
      #app .meal-card-media::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.28) 0%,rgba(0,0,0,0) 45%);pointer-events:none}
      #app .meal-card-open{display:block;width:100%;height:100%;padding:0;margin:0;border:0;background:transparent;cursor:pointer;border-radius:18px 18px 0 0}
      #app .meal-card-open:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}
      #app .meal-card-media img{width:100%!important;height:100%!important;object-fit:cover;display:block;border-radius:18px 18px 0 0!important;transition:transform .35s ease}
      @media(hover:hover){#app .meal-card:hover .meal-card-media img{transform:scale(1.03)}}
      #app .meal-card-media .meal-placeholder{width:100%!important;height:100%!important;display:grid;place-items:center;font-size:2.6rem;background:var(--paper)!important;color:var(--muted)!important;border-radius:0!important}
      #app .meal-card-media .meal-card-fav{position:absolute;top:.65rem;right:.65rem;z-index:2;width:48px;height:48px;min-width:48px;min-height:48px;border-radius:999px;border:1px solid rgba(255,255,255,.38);background:rgba(15,23,18,.56);color:#fff;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 2px 10px rgba(0,0,0,.22)}
      #app .meal-card-media .meal-card-fav:hover{background:rgba(15,23,18,.76);color:#fff;border-color:rgba(255,255,255,.65)}
      #app .meal-card-media .meal-card-fav.on{background:var(--amber);color:var(--primary-ink);border-color:rgba(255,255,255,.65)}
      #app .meal-card-media .meal-selection{position:absolute;top:.65rem;left:.65rem;z-index:2;display:inline-flex;align-items:center;justify-content:center;min-width:1.8rem;height:1.8rem;padding:0 .55rem;border-radius:999px;background:var(--primary-btn);color:var(--primary-btn-fg);font-size:.76rem;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,.24)}
      #app .meal-card-body{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:.8rem;padding:.95rem 1.05rem 1rem}
      #app .meal-card-copy{min-width:0}
      #app .meal-card-name{font-weight:800;font-size:1.06rem;line-height:1.25;letter-spacing:-.015em;color:var(--ink)!important;cursor:pointer;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
      #app .meal-card-name:hover{color:var(--primary)!important}
      #app .meal-card-meta{margin-top:.3rem;color:var(--muted)!important;font-size:.82rem;line-height:1.4;font-weight:550}
      #app .meal-card-note{margin-top:.24rem;color:var(--primary)!important;font-size:.78rem;font-weight:650;line-height:1.35}
      #app .meal-card-footer{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:.7rem;padding-top:.75rem;border-top:1px solid color-mix(in srgb,var(--line) 80%,transparent)}
      #app .meal-card-stats{display:flex;flex-direction:column;gap:.2rem;min-width:0;width:100%}
      #app .meal-card-price{font-size:1.04rem;font-weight:800;color:var(--ink)!important;font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:break-word;line-height:1.25}
      #app .meal-card-price small{font-size:.74rem;font-weight:600;color:var(--muted)!important;margin-left:.22rem}
      #app .meal-card-time{display:inline-flex;align-items:center;gap:.28rem;font-size:.78rem;font-weight:650;color:var(--muted)!important;white-space:normal;line-height:1.2;max-width:100%}
      #app .meal-card-time svg{flex:none;opacity:.85}
      #app .meal-card-actions{display:flex;align-items:stretch;justify-content:stretch;flex-wrap:wrap;gap:.45rem;width:100%}
      #app .meal-card-actions :is(.add-btn,.list-btn){min-height:48px!important;min-width:48px!important;flex:1 1 7.5rem;padding:.45rem 1rem!important;font-size:.86rem!important;font-weight:750!important;border-radius:12px!important;white-space:nowrap;margin-left:0!important}
      @media(prefers-reduced-motion:reduce){#app .meal-card,#app .meal-card-media img{transition:none!important}}
      .catalog-result{display:grid;grid-template-columns:3.25rem minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;gap:.38rem .72rem;padding:.75rem;border-radius:14px}
      .catalog-result>img,.catalog-result>.catalog-image-placeholder{grid-column:1;grid-row:1/3;align-self:center;width:3.25rem;height:3.25rem;border-radius:10px;object-fit:contain}
      .catalog-result-copy{grid-column:2;grid-row:1;min-width:0;width:100%}
      .catalog-result-name,.preference-category summary,.preference-ingredient label{color:var(--ink)!important}
      .catalog-result-meta{color:var(--muted)!important}
      .catalog-result>.add-btn{grid-column:3;grid-row:2;justify-self:end;margin-left:0}
      .catalog-result>.price{grid-column:2;grid-row:2;justify-self:start;margin-left:0!important;font-size:.86rem}
      .catalog-result .add-btn{min-height:48px!important;padding:.35rem .95rem!important}
      .catalog-image-placeholder{background:var(--card)!important;color:var(--muted)!important}
      #preferenceCategories{display:grid;gap:.45rem}
      .preference-category{border-radius:12px;padding:.65rem .8rem}
      .preference-category summary{min-height:48px}
      .preference-ingredient{display:grid;grid-template-columns:repeat(auto-fit,minmax(3.4rem,1fr));gap:.35rem;padding:.55rem 0}
      .preference-ingredient label{grid-column:1/-1;font-size:.84rem}
      .preference-ingredient button{background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:8px;min-height:48px;font-size:.74rem}
      .preference-ingredient button.active{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:var(--primary-btn)!important}
      .list-choice,#listChooser .list-choice{background:var(--card)!important;color:var(--ink)!important;border-color:var(--line)!important;min-height:48px}
      #listChoices .list-choice.current{background:var(--mint)!important;border-color:var(--primary)!important;color:var(--on-mint)!important}
      #voiceSettings{background:var(--card)!important;border-color:var(--line)!important}
      .voice-controls button,.meal-search-row button,.retry-btn{background:var(--paper)!important;color:var(--ink)!important;border-color:var(--line)!important;min-height:48px}
      .section-card h2{color:var(--ink)!important}
      .am-badge{display:inline-flex;align-items:center;gap:.2rem;margin-left:.4rem;font-size:.7rem;font-weight:700;vertical-align:baseline}
      .am-badge.verified{color:var(--primary)}
      .am-badge.est{color:var(--muted);font-weight:600}
      .am-badge.warn{padding:.08rem .46rem;border-radius:999px;background:var(--amber-soft);color:var(--on-amber-soft)}
      .am-badge.bad{padding:.08rem .46rem;border-radius:999px;background:var(--danger-bg);color:var(--red)}
      #app .item-actions{gap:.28rem;flex:none}
      #app .qty-btn{width:48px!important;height:48px!important;min-width:48px!important;min-height:48px!important;font-size:1rem!important}
      #app :is(.add-panel,.section-card,.lists-panel){padding:1.05rem 1.1rem!important;margin-bottom:.8rem!important;border-radius:20px!important}
      #app .add-panel>h3,#app .lists-panel>h3{margin:0 0 .7rem!important;font-size:1.05rem!important;line-height:1.25!important}
      #app .list-row{display:flex;gap:.5rem;align-items:center;flex-wrap:nowrap}
      #app .list-row input[type=text]{flex:1;min-width:0;min-height:48px!important;padding:.55rem .85rem!important}
      #app .list-row button{flex:none;min-height:48px!important;padding:0 1.05rem!important}
      .am-photo-list-actions{display:grid;grid-template-columns:1fr 1fr;gap:.55rem;margin-top:.7rem}
      .am-photo-list-actions .list-btn{width:100%;min-height:48px!important;padding:.45rem .65rem!important;font-size:.82rem!important;text-align:center}
      .list-item{min-height:3.5rem;padding:.65rem 0;gap:.45rem .55rem;flex-wrap:wrap;align-items:center}
      .list-item .name{flex:1 1 9rem;min-width:0;font-size:.94rem;line-height:1.25}
      .list-item .meta{display:block;margin-top:.12rem;font-size:.76rem;color:var(--muted)}
      #toast{bottom:calc(var(--am-dock-h,4.45rem) + .75rem)!important;max-width:38rem;margin:0 auto}
      #scanPanel{bottom:calc(var(--am-dock-h,4.45rem) + .6rem)!important}

      #tabs{background:var(--card)!important;border-top:1px solid var(--line)!important}
      #tabs button{color:var(--muted)!important}
      #tabs button.on{color:var(--primary)!important;box-shadow:none!important}
      #tabs button.on svg{background:var(--mint)!important;color:var(--on-mint)!important}

      dialog,#recipeDialog,#pairingDialog,.photo-dialog,#listChooser,#amEditDialog,.am-dialog{background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:22px!important;width:calc(100% - 1.75rem);max-width:32rem;max-height:calc(100dvh - 3.5rem);margin:auto;padding:1.25rem;box-sizing:border-box}
      #recipeDialog,#week,#teaDialog{max-width:34rem}
      div.photo-dialog{top:50%;left:50%;transform:translate(-50%,-50%);inset:auto;margin:0;overflow-y:auto}
      #recipeDialog :is(input:not([type=checkbox]),select,textarea){background:var(--paper)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:12px!important;min-height:48px!important;padding:.45rem .8rem!important;font:600 .92rem Figtree,system-ui,sans-serif!important;box-sizing:border-box;outline:none!important;appearance:auto}
      #recipeDialog :is(input:not([type=checkbox]),select,textarea):focus{border-color:var(--primary)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--mint) 65%,transparent)!important}
      #recipeDialog select{width:auto;min-width:8.75rem;margin:0}
      #recipeDialog .am-recipe-head-fav.on{background:var(--amber);color:var(--primary-ink);border-color:var(--amber)}
      #recipeDialog #amRecipeControls{padding:.95rem!important;border-radius:16px!important;background:var(--paper)!important;box-shadow:none!important;display:grid;gap:.75rem}
      #recipeDialog .am-recipe-top-bar{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
      #recipeDialog .am-recipe-top-bar h4{margin:0;font-size:1rem;font-weight:800}
      #recipeDialog .am-recipe-helper{margin:0;font-size:.82rem;color:var(--muted);line-height:1.35}
      #recipeDialog .am-recipe-subbar{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;padding-bottom:.45rem;border-bottom:1px solid var(--line)}
      #recipeDialog .am-recipe-count{font-size:.8rem;font-weight:750;color:var(--ink);font-variant-numeric:tabular-nums}
      #recipeDialog .am-recipe-staples-btn{min-height:48px!important;padding:.35rem .9rem!important;border-radius:999px!important;font-size:.8rem!important;font-weight:700!important;background:var(--card)!important;color:var(--primary)!important;border:1px solid var(--line)!important;cursor:pointer}
      #recipeDialog .am-recipe-staples-btn:hover{border-color:var(--primary)!important}
      #recipeDialog #amRecipeControls .am-review-list{margin:0;gap:0}
      #recipeDialog .am-checkline{display:flex;align-items:center;gap:.42rem;min-height:48px;padding:.24rem 0;border-bottom:1px solid color-mix(in srgb,var(--line) 80%,transparent);font-weight:600;font-size:.9rem;cursor:pointer}
      #recipeDialog .am-checkline:last-child{border-bottom:0}
      #recipeDialog .am-checkline.is-have .am-checkline-text{color:var(--muted);text-decoration:line-through;opacity:.78}
      #recipeDialog .am-checkline-text{flex:1;min-width:0;line-height:1.3;overflow-wrap:anywhere}
      #recipeDialog .am-ing-icon-btn{width:48px!important;height:48px!important;min-width:48px!important;min-height:48px!important;padding:0!important;border-radius:12px!important;flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:.9rem}
      #recipeDialog .am-recipe-add-box{padding:.85rem;border:1px solid var(--line);border-radius:14px;background:var(--card);display:grid;gap:.55rem}
      #recipeDialog .am-recipe-add-title{font-size:.84rem;font-weight:750;color:var(--ink)}
      #recipeDialog .am-recipe-add-grid{display:grid;gap:.5rem}
      #recipeDialog .am-recipe-add-row{display:flex;gap:.5rem;align-items:center}
      #recipeDialog .am-add-qty{width:4.5rem!important;flex:none;text-align:center}
      #recipeDialog .am-add-unit{flex:1 1 0!important;width:auto!important;min-width:0!important}
      #recipeDialog .am-recipe-extras{display:grid;gap:.45rem}
      #recipeDialog .am-recipe-extras-label{font-size:.76rem;font-weight:750;color:var(--muted);text-transform:uppercase;letter-spacing:.03em}
      #recipeDialog .am-recipe-extras-chips{display:flex;flex-wrap:wrap;gap:.45rem}
      #recipeDialog .am-extra-chip{min-height:48px!important;padding:.35rem .9rem!important;border-radius:999px!important;font-size:.82rem!important;font-weight:650!important;background:var(--card)!important}
      #recipeDialog .am-extra-chip.added{background:var(--mint)!important;color:var(--on-mint)!important;border-color:color-mix(in srgb,var(--primary) 30%,transparent)!important}
      #recipeDialog .am-recipe-sticky-footer{position:sticky;bottom:-1.25rem;margin:.75rem -1.25rem -1.25rem;padding:.75rem 1.25rem 1rem;background:var(--card);border-top:1px solid var(--line);box-shadow:0 -6px 18px rgba(17,30,23,.08);z-index:4}
      #recipeDialog #recipeAdd{width:100%!important;margin:0!important;min-height:50px!important}
      #recipeDialog .list-btn:focus-visible,#recipeDialog .add-btn:focus-visible,#recipeDialog .am-bookmark-btn:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      dialog::backdrop{background:rgba(10,18,14,.58)!important}
      #photoDialog textarea{background:var(--paper)!important;color:var(--ink)!important;border-color:var(--line)!important}
      #guide:not(.shout):not(.gentle){background:var(--card)!important;color:var(--ink)!important;border-color:var(--line)!important}
      #guide.shout{background:var(--card)!important;border-color:var(--line)!important;color:var(--ink)!important;animation:none!important}
      #guide.gentle{border-color:var(--amber)!important}
      .am-shout-overlay{position:fixed;inset:0;z-index:65;display:grid;place-items:center;padding:1.1rem;background:rgba(10,18,14,.52);backdrop-filter:blur(3px)}
      .am-shout-card{width:min(100%,26rem);padding:1.15rem 1.2rem;border-radius:22px;background:var(--danger-bg);border:2px solid var(--red);color:var(--ink);box-shadow:0 18px 50px rgba(0,0,0,.4);display:grid;gap:.75rem}
      .am-shout-card.anim{animation:amShoutPopShake .48s cubic-bezier(.22,1,.36,1)}
      @keyframes amShoutPopShake{
        0%{opacity:0;transform:scale(.86) translateX(0)}
        22%{opacity:1;transform:scale(1.03) translateX(-10px)}
        42%{transform:scale(1.01) translateX(9px)}
        62%{transform:scale(1) translateX(-6px)}
        80%{transform:scale(1) translateX(4px)}
        100%{opacity:1;transform:scale(1) translateX(0)}
      }
      @media(prefers-reduced-motion:reduce){.am-shout-card.anim{animation:none}}
      .am-shout-head{display:flex;align-items:center;justify-content:space-between;gap:.6rem}
      .am-shout-title{margin:0;font-size:1.08rem;font-weight:850;color:var(--red);line-height:1.25}
      .am-shout-close{width:48px;height:48px;flex:none;border-radius:999px;border:1px solid color-mix(in srgb,var(--red) 45%,transparent);background:transparent;color:var(--red);font-size:1.25rem;line-height:1;display:grid;place-content:center;cursor:pointer}
      .am-shout-msg{margin:0;font-size:.98rem;font-weight:700;color:var(--ink);line-height:1.4}
      .am-shout-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.15rem}
      .am-shout-actions button{flex:1;min-width:7.5rem;min-height:48px;padding:.45rem .9rem;border-radius:999px;font-weight:800;font-size:.88rem;cursor:pointer}
      .am-shout-dismiss{border:0;background:var(--red);color:#fff}
      .am-shout-all{border:1.5px solid color-mix(in srgb,var(--red) 45%,transparent);background:var(--card);color:var(--ink)}
      @media(prefers-color-scheme:dark){.am-shout-dismiss{color:#2A0605}}
      #route{background:var(--hero-bg)!important;color:var(--hero-fg)!important;border:1px solid var(--hero-border)!important;box-shadow:var(--shadow)!important;padding:0 0 1.05rem!important;overflow:hidden;border-radius:20px!important}
      #route:has(.am-no-list-card){background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;overflow:visible!important;border-radius:0!important}
      .am-no-list-card{padding:1.5rem 1.25rem;margin:0;border-radius:20px;background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);text-align:center}
      #route .am-no-list-card button::after{display:none!important;content:none!important}
      #route .am-no-list-card button:not(.list-choice){position:relative!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;min-height:48px!important;padding:.55rem 1.15rem!important;border-radius:999px!important;transform:none!important}
      #route .am-no-list-card .am-no-list-form button[type=submit]{width:100%!important}
      #route .am-no-list-card .am-no-list-alts button{width:100%!important;min-width:0!important;padding:.5rem .75rem!important;margin:0!important}
      .am-no-list-actions{display:flex;flex-direction:column;gap:.55rem;max-width:22rem;margin:0 auto}
      #route .am-no-list-card .am-no-list-actions button{width:100%!important}
      #route .am-post-cook-card .am-ready-cook{max-width:22rem;margin:.85rem auto .55rem;gap:.55rem}
      #route .am-post-cook-card .am-ready-cook-kicker{display:none}
      #route .am-post-cook-card .am-ready-cook button{width:100%!important;font-weight:750!important;font-size:.88rem!important;border:1px solid var(--line)!important;background:var(--paper)!important;color:var(--ink)!important}
      #route .am-post-cook-card .am-ready-cook button.primary{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:transparent!important}
      #route .am-post-cook-card .am-no-list-actions .ghost-btn{background:transparent!important;color:var(--muted)!important;border:1px solid var(--line)!important}
      .am-no-list-existing .list-choice,#route .am-no-list-existing .list-choice{width:100%!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:.65rem!important;min-height:52px!important;padding:.7rem .95rem!important;border:1px solid var(--line)!important;border-radius:14px!important;background:var(--paper)!important;color:var(--ink)!important;text-align:left!important;font:650 .92rem Inter,system-ui,sans-serif!important;margin:0!important}
      body:not(.in-aisle) #route{margin-bottom:.8rem!important}
      body:not(.in-aisle) #viewTour .nav-row{position:static!important;bottom:auto!important;margin:.25rem 0 .25rem!important;box-shadow:none!important}
      body.in-aisle #viewTour{padding-bottom:1.25rem}
      body.in-aisle:not(:has(#viewTour[hidden])) #guide{padding:.55rem .9rem!important;margin:0 0 .7rem!important;border-radius:14px!important}
      body.in-aisle:not(:has(#viewTour[hidden])) #guide[data-redundant="1"]:not(.shout):not(.gentle){display:none!important}
      #app .camera-btn{display:inline-flex!important;align-items:center;justify-content:center;gap:.42rem}
      #app .camera-btn svg{width:1.05rem;height:1.05rem;flex:none;color:var(--primary)}
      #app .camera-btn.active{border-color:var(--primary)!important;background:var(--mint)!important;color:var(--on-mint)!important}
      #app .camera-btn.active svg{color:var(--on-mint)}
      .am-route-hero{position:relative;width:100%;aspect-ratio:16/8.2;overflow:hidden;background:var(--paper);border-bottom:1px solid var(--line)}
      .am-route-hero img{width:100%;height:100%;object-fit:cover;display:block}
      @media(prefers-color-scheme:dark){.am-route-hero img{opacity:.82;filter:saturate(.9) brightness(.86)}}
      .am-route-body{padding:1rem 1.1rem .25rem}
      .am-route-tagline{font-size:.7rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--amber);margin:0 0 .2rem}
      #route .big{color:var(--primary)!important;font-size:3.25rem!important;line-height:.95!important;margin-top:.12rem;font-variant-numeric:tabular-nums}
      #route p{color:var(--hero-muted)!important;margin:.28rem 0 .68rem!important;font-size:.94rem!important}
      #route>button{margin:0 1.1rem;width:calc(100% - 2.2rem)!important;min-height:48px;color:var(--hero-fg)!important;border-bottom:1px solid var(--line)!important;padding:.78rem 0!important;transition:transform .14s cubic-bezier(.16,1,.3,1),opacity .14s ease}
      #route>button:hover{transform:translateX(2px)}
      #route>button:active{transform:scale(.99)}
      #route>button:last-child{border-bottom:0!important}
      #route>button i{background:var(--hero-bg)!important;border-color:var(--amber)!important;transition:transform .14s ease,border-color .14s ease,background-color .14s ease}
      #route>button.next-up span{font-weight:750;color:var(--ink)!important}
      #route>button.next-up i{border-color:var(--primary)!important;box-shadow:0 0 0 4px color-mix(in srgb,var(--primary) 16%,transparent)}
      #route>button.next-up small{color:var(--primary)!important;font-weight:750}
      #route>button:not(:last-child)::after{left:6px!important;width:2px!important;background:var(--line)!important}
      #route>button small{color:var(--muted)!important;font-variant-numeric:tabular-nums;white-space:nowrap}
      #route>button.done{opacity:.72}
      #route>button.done i{background:var(--primary)!important;border-color:var(--primary)!important}
      #route>button.done span{color:var(--muted)!important}
      #secTitle{text-wrap:balance}
      .am-aisle-num,#count,.price,.am-route-progress{font-variant-numeric:tabular-nums}
      .am-route-progress{display:block;font-size:.76rem;color:var(--muted);font-weight:600;margin-top:.12rem}
      #route .am-route-hint{margin:0!important;font-size:.74rem!important;color:var(--muted)!important;line-height:1.35!important}
      @keyframes amGentleIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
      .am-fsd-shell:not([hidden]),body.in-aisle #viewTour .section-card{animation:amGentleIn .18s cubic-bezier(.16,1,.3,1)}
      @media(prefers-reduced-motion:reduce){.am-fsd-shell:not([hidden]),body.in-aisle #viewTour .section-card,.am-achievement-banner{animation:none!important}#route>button,#route>button:hover,#route>button:active,.am-item-popped,label.item,.am-capture-btn,.am-photo-option{transform:none!important;transition:none!important}.am-budget-bar>i,.am-voice-switch::before,.am-voice-switch::after{transition:none!important}}

      #route .am-route-body button,#route .am-fsd-shell button{position:relative!important;width:auto!important;flex:none!important;justify-content:center!important;text-align:center!important}
      #route .am-route-body button::after,#route .am-fsd-shell button::after{display:none!important;content:none!important}
      .am-route-top{display:flex;align-items:center;justify-content:space-between;gap:.45rem;flex-wrap:wrap;margin:0 0 .55rem;padding-bottom:.55rem;border-bottom:1px solid var(--line)}
      .am-route-top>span{font-size:.82rem;color:var(--muted);font-weight:650;min-width:0}
      .am-route-top strong{color:var(--ink)}
      #route .am-route-top button{padding:.35rem .9rem;min-height:48px;border-radius:999px;border:1px solid var(--line);background:var(--mint);color:var(--on-mint);font-size:.78rem;font-weight:750;cursor:pointer;white-space:nowrap;transition:transform .14s ease,filter .14s ease}
      #route .am-route-top button:active{transform:scale(.97)}

      .am-hero-card{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:.5rem .85rem;margin-bottom:.55rem;display:grid;gap:.35rem;box-shadow:var(--shadow);font-variant-numeric:tabular-nums}
      .am-hero-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:nowrap;width:100%}
      .am-hero-top strong{font-size:.98rem;letter-spacing:-.015em;color:var(--ink);white-space:nowrap}
      .am-hero-top small{color:var(--muted);font-size:.72rem;display:inline-block;margin-left:.35rem}
      .am-price-row{display:flex;align-items:center;gap:.18rem;min-width:0;flex:1 1 auto}
      .am-budget-money-icon{font-size:.95rem;margin-right:.25rem;flex:none;line-height:1}
      .am-budget-cost-label{font-size:.82rem;font-weight:700;color:var(--muted);white-space:nowrap;margin-right:.2rem}
      .am-info-btn{width:24px;height:24px;min-height:24px;padding:0;border-radius:999px;border:1px solid var(--line);background:var(--paper);color:var(--primary);font-weight:800;font-size:.75rem;line-height:1;display:inline-grid;place-content:center;cursor:pointer;flex:none}
      .am-info-btn.sm{width:24px;height:24px;min-height:24px;font-size:.75rem;margin:0 0 0 .25rem}
      .am-budget-actions{display:flex;align-items:center;gap:.45rem;flex:none}
      .am-budget-status{font-size:.75rem;color:var(--muted);font-weight:650;white-space:nowrap}
      .am-budget-pill{font-size:.74rem;font-weight:750;color:var(--muted);padding:.12rem .45rem;border-radius:999px;background:var(--paper);white-space:nowrap}
      .am-budget-pill.over{color:var(--on-amber-soft);background:var(--amber-soft)}
      .am-hero-actions{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
      .am-budget-bar{height:4px;border-radius:999px;background:var(--paper);overflow:hidden;margin-top:.05rem}
      .am-budget-bar>i{display:block;height:100%;background:var(--primary);transition:width .25s}
      .am-budget-bar.over>i{background:var(--amber)}
      .am-budget-meta{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap;font-size:.76rem;color:var(--muted)}
      .am-link-btn{background:none;border:0;color:var(--primary);font-weight:750;font-size:.8rem;min-height:34px;padding:.15rem .35rem;cursor:pointer;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}
      .am-budget-edit{display:flex;gap:.4rem;align-items:center;margin-top:.1rem}
      .am-budget-edit input{flex:1;max-width:8.5rem;min-height:40px;padding:.35rem .65rem;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink)!important}
      .am-budget-edit button{min-height:40px;padding:0 .85rem;border-radius:999px;border:0;background:var(--primary-btn);color:#fff;font-weight:800;font-size:.8rem;cursor:pointer}
      .am-budget-edit button.ghost{background:var(--paper);color:var(--ink)}

      .am-add-drawer{display:grid;grid-template-columns:minmax(0,1fr);gap:.55rem;margin-bottom:.65rem;min-width:0;max-width:100%}
      .am-add-drawer>.am-add-hub,.am-add-drawer>.am-usuals-card,.am-add-drawer>.add-panel,.am-add-drawer>details.am-collapse{margin-bottom:0!important;min-width:0;max-width:100%}
      .am-session-review h3{margin:0 0 .25rem}
      .am-session-review>.catalog-status{margin:0 0 .45rem}
      .am-fav-empty{padding:.05rem .15rem;margin:0;text-align:left}
      .am-fav-empty .catalog-note{margin:0;font-size:.74rem;color:var(--muted)}
      .am-add-hub,.section-card,.am-search-row,#amBrowseWrap,.am-filter-row{scroll-margin-top:calc(var(--am-header-h,132px) + .65rem)}
      .am-add-hub{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:1.05rem 1.1rem;margin-bottom:.8rem;display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem;box-shadow:var(--shadow);min-width:0;max-width:100%}
      .am-add-hub-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.35rem .65rem;min-width:0}
      .am-add-hub-head h3{margin:0!important;font-size:1.02rem!important;font-weight:800;color:var(--ink)}
      #amBrowseWrap{border:2px solid var(--primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--primary) 18%,transparent),var(--shadow)}
      #amBrowseWrap .am-add-hub-head h3{font-size:1.25rem!important}
      .am-add-search-row{display:flex;align-items:stretch;gap:.5rem;min-width:0;margin-top:.1rem}
      .am-add-search-icon{flex:none;width:56px;min-height:56px;display:flex;align-items:center;justify-content:center;border-radius:14px;background:var(--primary-btn);color:#fff}
      .am-add-search-icon svg{width:24px;height:24px}
      .am-add-first-hint{display:flex;gap:.75rem;align-items:center;justify-content:space-between;flex-wrap:nowrap;margin:0 0 .9rem;padding:.75rem .9rem;border-radius:14px;background:var(--mint);color:var(--on-mint);font-size:.88rem;line-height:1.35;font-weight:700;overflow-wrap:break-word}
      .am-add-first-hint>span{flex:1 1 auto;min-width:0}
      .am-add-first-hint[hidden]{display:none!important}
      .am-add-first-hint button{min-height:48px;padding:.35rem .95rem;border:0;border-radius:999px;background:var(--primary-btn);color:#fff;font-weight:800;font-size:.86rem;cursor:pointer;flex:none;white-space:nowrap}
      .am-empty-add-cta{width:100%;min-height:60px;font-size:1.05rem!important}
      @media (prefers-reduced-motion:reduce){#amBrowseWrap{box-shadow:var(--shadow)}}
      .am-details-toggle{display:inline-flex;align-items:center;gap:.3rem;min-height:48px;padding:.25rem .55rem;margin:-.35rem -.45rem -.35rem 0;border:0;border-radius:10px;background:transparent;color:var(--primary);font-size:.84rem;font-weight:700;cursor:pointer;white-space:nowrap;flex:none;transition:background-color .16s ease,color .16s ease}
      .am-details-toggle:hover,.am-details-toggle:focus-visible{background:color-mix(in srgb,var(--mint) 65%,transparent);outline:none}
      .am-details-toggle svg{width:.95rem;height:.95rem;transition:transform .2s cubic-bezier(.16,1,.3,1)}
      .am-details-toggle[aria-expanded="true"] svg{transform:rotate(180deg)}
      .am-quick-add{display:flex;gap:.5rem;align-items:center;margin:0}
      .am-quick-add input{flex:1;min-width:0;min-height:48px!important;padding:.55rem .85rem;border-radius:12px!important;border:1px solid var(--line)!important;background:var(--paper)!important;color:var(--ink)!important;font-size:.94rem!important}
      .am-quick-add button{min-height:48px;padding:0 1.25rem;border-radius:999px;border:0;background:var(--primary-btn);color:#fff;font-weight:750;font-size:.9rem;white-space:nowrap;cursor:pointer;transition:transform .14s ease,opacity .14s ease}
      .am-quick-add button:active{transform:scale(.97)}
      .am-typo-hint{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.35rem .75rem;border-radius:12px;border:1px solid var(--amber);background:var(--amber-soft);color:var(--on-amber-soft);font-size:.84rem;font-weight:650}
      .am-typo-hint[hidden]{display:none!important}
      .am-capture-caption{font-size:.76rem;font-weight:750;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin:.85rem 0 .4rem}
      .am-capture-bar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem;margin:.25rem 0 .75rem}
      .am-capture-btn{min-height:2.6rem;padding:.4rem .65rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);color:var(--ink);font-weight:700;font-size:.75rem;line-height:1.1;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.28rem;transition:transform .14s ease,background-color .16s ease,border-color .16s ease;white-space:nowrap}
      .am-capture-btn svg{width:1.15rem;height:1.15rem;flex:none;color:var(--primary)}
      .am-capture-btn:hover,.am-capture-btn:focus-visible{border-color:color-mix(in srgb,var(--primary) 45%,var(--line));background:color-mix(in srgb,var(--mint) 38%,var(--paper));outline:none}
      .am-capture-btn:active{transform:scale(.96)}
      .am-capture-btn.primary{background:var(--mint);color:var(--on-mint);border-color:transparent}
      .am-capture-btn.primary svg{color:var(--on-mint)}
      .am-toolbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem;margin:0}
      @media(min-width:560px){.am-toolbar{grid-template-columns:repeat(4,minmax(0,1fr))}}
      .am-toolbar button{min-height:48px;padding:.45rem .7rem;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);font-weight:700;font-size:.84rem;cursor:pointer;white-space:nowrap}
      .am-toolbar button.primary{background:var(--mint);color:var(--on-mint);border-color:transparent}
      .am-toolbar button.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      #app .catalog-controls{display:grid;grid-template-columns:minmax(0,1fr);gap:.55rem;align-items:center;margin-bottom:.3rem}
      #app #productSearch{grid-column:1/-1;flex:1;min-width:0;width:100%;min-height:56px!important;padding:.7rem .95rem;font-size:1rem!important;font-weight:650;border:2px solid var(--primary)!important;border-radius:14px!important;background:var(--paper)!important;color:var(--ink)!important;outline:none!important;scroll-margin-top:calc(var(--am-header-h,132px) + .65rem);scroll-margin-bottom:calc(var(--am-dock-h,4.45rem) + 1rem);transition:box-shadow .16s ease}
      #app #productSearch:focus,#app #productSearch:focus-visible{outline:none!important;border-color:var(--primary)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--primary) 26%,transparent)!important}
      #app #supermarketSelect{grid-column:1/-1;width:100%;min-height:48px!important;padding:.45rem .75rem;font-size:.86rem}
      #app .am-unified-add .am-capture-bar{grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem;margin:.25rem 0 .8rem}
      #app .am-unified-add .am-capture-btn{min-height:38px;flex-direction:row;padding:.4rem .65rem;border-radius:999px;font-size:.74rem;gap:.35rem}
      #app .am-unified-add .am-capture-btn svg{width:1.05rem;height:1.05rem}
      #app .am-unified-add>.add-panel,#app .am-unified-add-panel{margin:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;border-radius:0!important}
      #app .am-unified-add,#app .am-unified-add>#amBrowseWrap,#app .am-unified-add-panel,#app .am-unified-add #productResults,#app .am-unified-add .am-ap-results,#app .am-unified-add .am-ap-list,#app .am-unified-add .am-ap-copy{min-width:0!important;max-width:100%!important}
      #app .am-unified-add #productResults,#app .am-unified-add .am-ap-results,#app .am-unified-add .am-ap-list,#app .am-unified-add .am-ap-results>*{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;max-height:none;overflow:visible}
      #app .am-unified-add .am-ap-show-all{width:100%}
      #app .am-unified-add .am-ap-cat{white-space:normal;overflow:visible;text-overflow:unset}
      #app .am-unified-add .am-ap-row,#app .am-unified-add .catalog-result{max-width:100%;min-width:0;display:grid;grid-template-columns:52px minmax(0,1fr) auto;grid-template-rows:auto;align-items:center;gap:.75rem;padding:.75rem 2px;border:0!important;border-bottom:1px solid var(--line)!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}
      #app .am-unified-add .am-ap-thumb{width:52px;height:52px;border-radius:12px}
      #app .am-unified-add .am-ap-row>.am-ap-thumb{grid-column:1}
      #app .am-unified-add .am-ap-row>.am-ap-copy{grid-column:2;min-width:0;width:100%;justify-items:start}
      #app .am-unified-add .am-ap-row>.am-ap-plus-btn{grid-column:3;justify-self:end}
      #app .am-unified-add .am-ap-name{overflow-wrap:break-word;word-break:normal;min-width:0;max-width:100%}
      #app .am-unified-add .am-ap-cat{justify-self:start;max-width:100%}
      #app .am-unified-add .am-ap-meta{overflow-wrap:break-word;min-width:0}
      #app .am-capture-bar,#app .catalog-controls,#app #productSearch,#app .am-ap-results{scroll-margin-top:calc(var(--am-header-h,132px) + .65rem)}
      #amRecentItems{scroll-margin-bottom:calc(var(--am-dock-h,4.45rem) + 1rem)}
      #app .am-unified-add .am-ap-plus-btn{width:48px;height:48px;min-width:48px;min-height:48px}
      #app .am-unified-add .catalog-note{text-align:center;margin:.65rem 0 .75rem}
      #app .am-unified-add .am-ap-copy .price{grid-column:auto;justify-self:start}
      #tabs{max-width:100%;overflow:hidden}
      #tabs button{min-width:0;font-size:clamp(11px,3.3vw,13px)!important;line-height:1.15!important}
      #tabs svg{width:min(3.4rem,100%);max-width:100%}
      .catalog-status:empty{display:none!important;margin:0!important}
      .am-browse-fallback{margin-top:.45rem;padding:.45rem .72rem;border-radius:12px;border:1px dashed var(--line);background:var(--paper);display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;font-size:.8rem;color:var(--muted)}
      .am-info-list{display:grid;gap:.5rem;margin:.55rem 0}
      .am-info-row{padding:.55rem .72rem;border-radius:12px;background:var(--paper);border:1px solid var(--line);font-size:.84rem;line-height:1.4;color:var(--ink)}
      .am-info-row strong{display:block;font-size:.86rem;color:var(--primary);margin-bottom:.1rem}
      .am-hub-details{border-top:1px solid var(--line);padding-top:.85rem}
      .am-hub-details[hidden]{display:none}
      #app .am-hub-details>.add-panel{margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important;border-radius:0!important}
      #app .am-hub-details #manualForm{margin-top:0!important}
      #app .am-hub-details .add-panel>.list-btn{width:100%!important;margin-top:.55rem!important}
      .am-offline-bar{margin:0 0 .6rem;padding:.5rem .85rem;border-radius:12px;border:1px solid var(--amber);background:var(--amber-soft);color:var(--ink);font-size:.8rem;font-weight:650;text-align:center}
      .am-offline-bar[hidden]{display:none}
      .am-review-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:.35rem 0 .15rem;font-size:.78rem;color:var(--muted)}
      .am-tour-toprow{display:flex;align-items:center;justify-content:space-between;gap:.45rem;margin-bottom:.65rem;flex-wrap:wrap}
      .am-tour-toprow .list-btn{margin:0!important;min-height:48px;padding:.35rem .85rem;font-size:.84rem;display:inline-flex;align-items:center;gap:.36rem}
      .am-tour-toprow .list-btn svg{width:1rem;height:1rem;flex:none}
      .am-tour-top-right{display:flex;align-items:center;gap:.35rem}
      .am-forgot-bar{display:flex;gap:.45rem;margin-top:.8rem;padding-top:.75rem;border-top:1px solid var(--line)}
      .am-forgot-btn{flex:1;min-height:48px;padding:.45rem .9rem;border-radius:999px;border:1.5px solid var(--line);background:var(--mint);color:var(--on-mint);font-weight:750;font-size:.88rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:.35rem}
      .am-forgot-btn.quiet{flex:none;background:var(--paper);color:var(--ink);font-weight:700}
      .am-route-empty-actions{display:flex;gap:.5rem;flex-wrap:wrap;margin:.35rem 0 .7rem}
      .am-route-empty-actions button,#route .am-route-empty-actions button{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:auto!important;flex:none!important;min-height:48px!important;padding:0 1.05rem!important;border-radius:999px!important;border:1.5px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-weight:750!important;font-size:.86rem!important;text-align:center!important;cursor:pointer}
      #route .am-route-empty-actions button::after{display:none!important;content:none!important}
      .am-route-empty-actions button.primary,#route .am-route-empty-actions button.primary{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:transparent!important}

      .am-usuals-card{background:transparent;border:0;border-top:1px solid color-mix(in srgb,var(--line) 75%,transparent);border-radius:0;padding:.65rem 0 .05rem;margin:.2rem 0 0;display:grid;gap:.35rem;box-shadow:none;min-width:0;overflow:hidden}
      .am-usuals-card[hidden]{display:none}
      .am-usuals-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;min-height:24px}
      .am-usuals-head h3{margin:0!important;font-size:.74rem!important;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}
      .am-usuals-head .am-link-btn{min-height:32px;font-size:.78rem;padding:.1rem .25rem}
      .am-usual-chips{display:flex;flex-wrap:nowrap;gap:.42rem;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;margin:0;padding:.08rem 0 .12rem;scroll-padding-inline:.25rem;scrollbar-width:none;-ms-overflow-style:none}
      .am-usual-chips::-webkit-scrollbar{display:none}
      .am-usual-chip{flex:0 0 auto;min-height:38px;padding:.22rem .78rem;border-radius:999px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.8rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:.3rem}
      .am-usual-chip.due{border-color:color-mix(in srgb,var(--amber) 55%,var(--line));background:var(--amber-soft);color:var(--on-amber-soft)}
      .am-usual-low{font-size:.66rem;font-weight:800;color:var(--amber);text-transform:uppercase;letter-spacing:.04em}
      .am-usual-chip.due .am-usual-low{color:var(--on-amber-soft);opacity:.88}
      #amRecentItems{display:none!important}

      .am-order-bar{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:.15rem 0 .45rem;font-size:.78rem;color:var(--muted)}
      .am-order-bar button{background:none;border:0;color:var(--primary);font-weight:750;font-size:.8rem;min-height:48px;padding:.2rem 0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}

      .am-summary{display:grid;gap:.75rem;font-variant-numeric:tabular-nums}
      .am-summary-prompt{margin:0;font-size:1.05rem;font-weight:750;color:var(--ink)}
      .am-summary-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
      .am-summary-stat{padding:.75rem .85rem;border-radius:14px;background:var(--paper);border:1px solid var(--line);display:grid;gap:.12rem}
      .am-summary-stat small{font-size:.72rem;font-weight:700;color:var(--muted)}
      .am-summary-stat strong{font-size:1.18rem;font-weight:800;color:var(--ink);letter-spacing:-.01em}
      .am-summary-stat.over strong{color:var(--amber)}
      .am-summary-leftovers{display:grid;gap:.35rem;border-top:1px solid var(--line);padding-top:.65rem}
      .am-summary-leftovers h4{margin:0;font-size:.86rem;font-weight:750;color:var(--ink)}
      .am-summary-missing{display:grid;gap:.5rem;padding:.8rem .9rem;border-radius:16px;border:1px solid color-mix(in srgb,var(--amber) 45%,var(--line));background:color-mix(in srgb,var(--amber-soft) 55%,var(--card))}
      .am-summary-missing h4{margin:0;font-size:.88rem;font-weight:800;color:var(--on-amber-soft)}
      .am-summary-missing-note{margin:0;font-size:.8rem;line-height:1.35;color:var(--muted)}
      .am-missing-list{display:grid;gap:.35rem}
      .am-missing-row{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.35rem 0;border-bottom:1px solid color-mix(in srgb,var(--line) 65%,transparent)}
      .am-missing-row:last-child{border-bottom:0}
      .am-missing-copy{min-width:0;display:grid;gap:.05rem}
      .am-missing-copy strong{font-size:.88rem;font-weight:700;color:var(--ink);overflow-wrap:break-word}
      .am-missing-copy small{font-size:.75rem;color:var(--muted)}
      .am-missing-chip-btn{flex:none;min-height:48px;padding:.3rem .72rem;border-radius:999px;border:1px solid var(--line);background:var(--paper);color:var(--muted);font-size:.76rem;font-weight:750;cursor:pointer;white-space:nowrap}
      .am-missing-chip-btn:hover,.am-missing-chip-btn:focus-visible{border-color:var(--amber);color:var(--on-amber-soft);background:var(--amber-soft);outline:none}
      .am-missing-chip-btn.is-active{border-color:color-mix(in srgb,var(--amber) 55%,var(--line));background:var(--amber-soft);color:var(--on-amber-soft)}
      label.item.am-item-missing .item-name{opacity:.68}
      label.item.am-item-missing .item-body{color:var(--muted)}
      .am-missing-badge{display:inline-block;margin-left:.4rem;font-size:.72rem;font-weight:800;color:var(--amber)}
      .am-lr-row.is-missing .am-lr-name{opacity:.65}
      .am-finish-missing{padding:.75rem .85rem;border-radius:14px;border:1px solid color-mix(in srgb,var(--amber) 45%,var(--line));background:color-mix(in srgb,var(--amber-soft) 50%,var(--card));display:grid;gap:.45rem;margin-top:.55rem}
      .am-finish-missing h4{margin:0;font-size:.88rem;font-weight:800;color:var(--on-amber-soft)}
      .am-finish-missing p{margin:0;font-size:.8rem;line-height:1.35;color:var(--ink)}
      .am-summary-actions{display:flex;gap:.5rem;flex-wrap:wrap;padding-top:.35rem}
      .am-summary-actions.is-final{flex-direction:column;gap:.55rem;padding-top:.2rem}
      .am-summary-actions button{flex:1;min-height:48px;min-width:8.5rem;padding:.5rem 1rem;border-radius:999px;font-weight:750;font-size:.86rem;cursor:pointer;border:1px solid var(--line);background:var(--paper);color:var(--ink);display:inline-flex;align-items:center;justify-content:center;text-align:center}
      .am-summary-actions.is-final>button{flex:none;width:100%}
      .am-summary-actions button.primary{background:var(--primary-btn);color:var(--primary-btn-fg);border-color:transparent}
      .am-summary-actions button.danger{color:var(--red);border-color:color-mix(in srgb,var(--red) 45%,transparent);background:transparent}
      .am-summary-actions button.am-summary-back{background:transparent;color:var(--muted)}
      .am-summary{animation:amSummaryFlow .18s ease-out}
      @keyframes amSummaryFlow{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
      @media (prefers-reduced-motion:reduce){.am-summary{animation:none}}
      .am-summary-prompt:focus-visible{outline:3px solid var(--primary);outline-offset:3px;border-radius:6px}
      .am-summary-actions,.am-review-trigger-card,.am-loyalty-card{scroll-margin-bottom:calc(var(--am-dock-h,4.45rem) + 1rem)}

      .am-forgot-tools{display:grid;grid-template-columns:1fr 1fr;gap:.45rem;margin:.55rem 0}
      .am-forgot-tools button{min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-weight:750;font-size:.88rem;cursor:pointer}
      .am-forgot-tools button.primary{background:var(--mint);color:var(--on-mint);border-color:transparent}
      .am-forgot-usuals{margin-top:.6rem;display:grid;gap:.38rem}
      .am-forgot-usuals small{font-size:.75rem;font-weight:700;color:var(--muted)}

      .am-search-row{display:grid;grid-template-columns:minmax(0,1fr);gap:.45rem;margin-bottom:.75rem;min-width:0;max-width:100%}
      .am-search-subrow{display:flex;align-items:center;gap:.45rem;width:100%;min-width:0}
      .am-search-wrap{position:relative;width:100%;min-width:0;flex:1 1 auto;display:flex;align-items:center}
      .am-search-wrap[hidden]{display:none!important}
      .am-filter-search-btn{display:none!important;flex:0 0 auto;width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
      .am-filter-search-btn.active{background:var(--mint);color:var(--on-mint);border-color:color-mix(in srgb,var(--primary) 35%,transparent)}
      .am-search-wrap input{width:100%;min-width:0;min-height:42px!important;height:42px;padding:.4rem 2.4rem .4rem .9rem;border-radius:12px!important;border:1px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-size:.88rem!important}
      .am-search-clear{position:absolute;right:0;width:38px;height:42px;border:0!important;background:transparent!important;color:var(--muted)!important;font-size:1.15rem;line-height:1;display:grid;place-content:center;cursor:pointer;padding:0!important}
      .am-filter-row{display:flex;align-items:center;width:100%;min-width:0}
      .am-filter-seg{display:flex;width:100%;flex:1 1 100%;align-items:center;gap:3px;padding:3px;border-radius:999px;background:color-mix(in srgb,var(--line) 42%,var(--paper));border:1px solid var(--line);box-sizing:border-box}
      #app .am-filter-seg>button.am-seg-btn{position:relative;appearance:none;border:1px solid transparent!important;background:transparent!important;color:var(--muted)!important;min-height:42px!important;height:42px;flex:1 1 50%;padding:0 .55rem!important;border-radius:999px!important;font-weight:700!important;font-size:.82rem!important;line-height:1!important;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.35rem;transition:background-color .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;box-shadow:none!important}
      #app .am-filter-seg>button.am-seg-btn::after{content:"";position:absolute;inset:-4px -2px}
      #app .am-filter-seg>button.am-seg-btn:hover:not(.active){color:var(--ink)!important}
      #app .am-filter-seg>button.am-seg-btn.active{background:var(--mint)!important;color:var(--on-mint)!important;border-color:color-mix(in srgb,var(--primary) 35%,transparent)!important;box-shadow:0 1px 2px rgba(9,54,34,.08)!important}
      .am-seg-count{font-variant-numeric:tabular-nums;font-size:.72rem;font-weight:750;opacity:.75;padding:.1rem .36rem;border-radius:999px;background:color-mix(in srgb,currentColor 10%,transparent);line-height:1.1}
      #app .am-filter-seg>button.am-seg-btn.active .am-seg-count{opacity:.95;background:color-mix(in srgb,var(--on-mint) 12%,transparent)}
      #app button.am-aisles-btn{flex:0 0 auto;min-height:42px!important;height:42px;padding:0 .75rem!important;border-radius:12px!important;border:1px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-weight:700!important;font-size:.78rem!important;line-height:1!important;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.32rem;box-shadow:none!important}
      #app button.am-aisles-btn.active{background:var(--mint)!important;color:var(--on-mint)!important;border-color:color-mix(in srgb,var(--primary) 35%,transparent)!important}
      #app button.am-aisles-btn[hidden]{display:none!important}
      #app button.am-aisles-btn:hover:not(.active){border-color:var(--primary)!important;color:var(--primary)!important}
      #app :is(.am-seg-btn,.am-aisles-btn):focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      @media(max-width:380px){#app .am-filter-seg>button.am-seg-btn{padding:0 .42rem!important;font-size:.76rem!important}#app button.am-aisles-btn{padding:0 .5rem!important;font-size:.74rem!important}}
      .am-list-footer{display:flex;gap:.6rem;flex-wrap:wrap;margin:.6rem 0 0}
      .am-changelog-dialog{max-height:calc(100dvh - 7rem)}
      .am-changelog-list{list-style:none;margin:.6rem 0 0;padding:0;overflow-y:auto;max-height:calc(100dvh - 16rem)}
      .am-changelog-row{display:grid;gap:.1rem;padding:.55rem 0;border-bottom:1px solid color-mix(in srgb,var(--line) 75%,transparent)}
      .am-changelog-row:last-child{border-bottom:0}
      .am-changelog-text{font-size:.94rem;font-weight:650;color:var(--ink);line-height:1.3;overflow-wrap:anywhere}
      .am-changelog-meta{font-size:.78rem;color:var(--muted);line-height:1.3}
      .am-changelog-empty{padding:.8rem 0;color:var(--muted);font-size:.92rem;line-height:1.45}
      .am-list-subtabs{margin:0 0 .7rem!important}
      .am-list-subtabs .am-subtab-btn{font-size:.84rem!important;padding:.35rem .6rem!important}
      .am-list-undo{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.55rem .8rem;margin-bottom:.7rem;border-radius:14px;background:var(--mint);color:var(--on-mint);font-size:.84rem;font-weight:650}
      .am-list-undo[hidden]{display:none!important}
      .am-list-undo>span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .am-list-undo-actions{display:inline-flex;align-items:center;gap:.35rem;flex:none}
      .am-list-undo button{flex:none;border:0;border-radius:999px;padding:.45rem .85rem;background:var(--card);color:var(--ink);font-weight:750;font-size:.81rem;cursor:pointer;min-height:44px;white-space:nowrap}
      .am-list-undo button.am-undo-confirm-btn{background:var(--primary-btn);color:var(--primary-btn-fg)}
      #app .am-empty-list-card{text-align:center;padding:1.35rem 1.15rem!important;margin:0!important;display:grid;gap:.75rem;justify-items:stretch}
      #app .am-empty-list-card>h3{margin:0!important;font-size:1.08rem!important;font-weight:800;color:var(--ink);line-height:1.25!important}
      .am-empty-list-card .catalog-status{margin:0!important;font-size:.88rem;line-height:1.45;color:var(--muted)}
      .am-empty-list-card .am-empty-add-cta{width:100%;min-height:52px!important;border-radius:14px!important;font-size:.96rem!important;margin:0}
      .am-empty-list-card .am-route-empty-actions{margin:0!important;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem}
      #app .am-empty-list-card .am-route-empty-actions>button{width:100%!important;min-height:48px!important;border-radius:12px!important;margin:0!important;padding:0 .65rem!important;font-size:.84rem!important}
      .am-lr-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:.3rem .4rem;align-items:center;padding:.38rem 0;border-bottom:1px solid color-mix(in srgb,var(--line) 75%,transparent);min-width:0;max-width:100%}
      .am-lr-row:last-child{border-bottom:0}
      #app .am-lr-row input.am-lr-check{margin:-4px -6px -4px -12px!important;cursor:pointer;flex:none}
      .am-lr-item{min-width:0;display:grid;gap:.12rem}
      .am-lr-name{font-size:.92rem;font-weight:700;color:var(--ink);line-height:1.25;overflow-wrap:anywhere;cursor:pointer}
      .am-lr-row.is-done .am-lr-name{text-decoration:line-through;opacity:.55}
      .am-lr-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.2rem .38rem;min-width:0}
      .am-lr-sub{font-size:.76rem;color:var(--muted);line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;cursor:pointer}
      .am-lr-row.is-done .am-lr-sub{opacity:.65}
      .am-lr-tag{display:inline-block;margin-left:.34rem;padding:.05rem .38rem;border-radius:999px;background:color-mix(in srgb,var(--line) 60%,var(--paper));color:var(--muted);font-size:.66rem;font-weight:700;vertical-align:middle}
      #app button.am-lr-recipe{appearance:none;display:inline-flex;align-items:center;gap:.24rem;max-width:100%;min-width:0;min-height:24px!important;height:auto!important;padding:.14rem .48rem!important;border-radius:999px!important;border:1px solid color-mix(in srgb,var(--primary) 22%,var(--line))!important;background:color-mix(in srgb,var(--primary) 8%,transparent)!important;color:var(--primary)!important;font-size:.71rem!important;font-weight:650!important;line-height:1.2!important;cursor:pointer;box-shadow:none!important;text-align:left}
      #app button.am-lr-recipe svg{width:.72rem;height:.72rem;flex:none;opacity:.88}
      #app button.am-lr-recipe span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #app button.am-lr-recipe:hover,#app button.am-lr-recipe:active{background:var(--mint)!important;color:var(--on-mint)!important;border-color:color-mix(in srgb,var(--primary) 38%,transparent)!important}
      .am-lr-row.is-done button.am-lr-recipe{opacity:.65}
      .am-lr-stepper{display:inline-flex;align-items:center;gap:.16rem;background:var(--paper);border:1px solid var(--line);border-radius:999px;padding:2px;flex:none}
      #app .am-lr-stepper button{position:relative;width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;border:0!important;border-radius:999px!important;background:transparent!important;color:var(--ink)!important;font-size:1rem!important;font-weight:700!important;line-height:1!important;display:grid!important;place-content:center!important;cursor:pointer;padding:0!important;box-shadow:none!important}
      #app .am-lr-stepper button::after{content:"";position:absolute;inset:-6px}
      #app .am-lr-stepper button:hover{background:var(--card)!important;color:var(--primary)!important}
      .am-lr-stepper b{min-width:1.55rem;text-align:center;font-size:.78rem;font-weight:750;color:var(--ink);font-variant-numeric:tabular-nums;padding:0 .12rem;white-space:nowrap}
      #app button.am-lr-remove{position:relative;width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important;border:0!important;border-radius:999px!important;background:transparent!important;color:var(--muted)!important;display:grid!important;place-content:center!important;cursor:pointer;padding:0!important;flex:none;box-shadow:none!important}
      #app button.am-lr-remove::after{content:"";position:absolute;inset:-7px}
      #app button.am-lr-remove:hover{background:color-mix(in srgb,var(--red) 12%,transparent)!important;color:var(--red)!important}
      #app button.am-lr-remove svg{width:1rem;height:1rem}
      .am-lr-row :is(input,button):focus-visible,.am-list-undo button:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      @media(max-width:360px){.am-lr-row{gap:.28rem}#app .am-lr-stepper button{width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important}.am-lr-stepper b{min-width:1.2rem;font-size:.74rem}#app button.am-lr-remove{width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important}}
      .am-list-footer .ghost-btn{flex:1;min-width:9rem;margin:0}
      #route>button.next-up i{box-shadow:0 0 0 4px color-mix(in srgb,var(--amber) 24%,transparent)}
      #route>button.next-up small{color:var(--primary)!important;font-weight:750}
      details.am-aisle-drawer{margin-top:.75rem;border-top:1px solid var(--line);padding-top:.65rem}
      details.am-aisle-drawer>summary,
      details.am-collapse>summary,
      #app details.lists-panel>summary,
      details.am-voice-offline>summary,
      details.preference-category>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:.6rem;font-weight:750;color:var(--ink);cursor:pointer;line-height:1.3}
      :is(details.am-aisle-drawer,details.am-collapse,#app details.lists-panel,details.am-voice-offline,details.preference-category)>summary::-webkit-details-marker{display:none}
      :is(details.am-aisle-drawer,details.am-collapse,#app details.lists-panel,details.am-voice-offline,details.preference-category)>summary::after{content:"";flex:none;width:.95rem;height:.95rem;background:var(--muted);transition:transform .18s ease;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") center/contain no-repeat}
      :is(details.am-aisle-drawer,details.am-collapse,#app details.lists-panel,details.am-voice-offline,details.preference-category):not([open])>summary::after{transform:rotate(-90deg)}
      details.am-aisle-drawer>summary{padding:.3rem 0;font-size:.94rem}

      .am-aisle-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.18rem 0 .28rem;color:var(--ink)}
      .am-aisle-head h2{margin:0;font-size:1.04rem;font-weight:750}
      .am-aisle-head-meta{display:inline-flex;align-items:center;gap:.38rem;flex:none;font-size:.76rem;color:var(--muted);font-weight:700;white-space:nowrap}
      .chips:has(#shareList){display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem}
      .chips:has(#shareList) button{width:100%;padding:.55rem .5rem!important;font-size:.84rem;white-space:nowrap;text-align:center;display:inline-flex;align-items:center;justify-content:center}
      .dietary-grid label{gap:.45rem;align-items:center;line-height:1.25}
      .dietary-grid input[type=checkbox]{flex:none;margin:-2px -6px -2px -13px!important}
      body.am-compact label.item{min-height:2.45rem!important;padding:.22rem 0!important}
      body.am-compact .item-note{display:none}
      body.am-compact .item-note[data-sub="1"]{display:block}
      body.am-compact .section-card{padding:.65rem .9rem!important;margin-bottom:.6rem!important}

      #app details.am-collapse,#app details.lists-panel{background:var(--card)!important;border:1px solid var(--line)!important;border-radius:20px!important;box-shadow:var(--shadow)!important;margin-bottom:.7rem!important;padding:0!important;overflow:hidden}
      #app details.am-setting-card{scroll-margin-top:calc(var(--am-header-h,132px) + .65rem)}
      #app details.am-collapse>summary,#app details.lists-panel>summary{padding:.95rem 1.1rem!important;min-height:3.65rem;font-size:.98rem!important;font-weight:750!important;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:.75rem;cursor:pointer;transition:background-color .14s ease}
      #app details.am-collapse>summary:active,#app details.lists-panel>summary:active{background:var(--paper)}
      #app details.am-setting-card[open]>summary{border-bottom:1px solid var(--line)}
      #app details.am-setting-card>.am-setting-body,#app details.am-collapse>.add-panel{margin:0!important;padding:1rem 1.1rem 1.1rem!important;border-radius:0!important;border:0!important;box-shadow:none!important;background:transparent!important}
      #app details.am-setting-card>.am-setting-body>.add-panel,#app details.am-setting-card>.am-setting-body>.lists-panel{margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important}
      #app details.am-setting-card>.am-setting-body>.lists-panel>h3,#app details.am-setting-card>.am-setting-body>.add-panel>h3{display:none!important}
      #app details.am-setting-card .am-setting-copy{display:grid;gap:.12rem;min-width:0;flex:1}
      #app details.am-setting-card .am-setting-copy strong{font-size:.98rem;font-weight:750;color:var(--ink);line-height:1.25}
      #app details.am-setting-card .am-setting-copy small{font-size:.77rem;font-weight:500;color:var(--muted);line-height:1.3;white-space:normal;overflow:visible;text-overflow:unset;overflow-wrap:anywhere}
      #app details.lists-panel>:not(summary){margin-left:1.1rem!important;margin-right:1.1rem!important}
      #app details.lists-panel>:last-child{margin-bottom:1.1rem!important}
      #app details.lists-panel>input.preference-search{width:calc(100% - 2.2rem)!important;margin-top:.95rem!important;padding:.55rem .85rem!important}
      #app details.lists-panel>.catalog-note{margin-top:.95rem!important;margin-bottom:.65rem!important}

      .am-dialog{width:calc(100% - 1.75rem);max-width:32rem;max-height:calc(100dvh - 3.5rem);margin:auto;overflow:auto;padding:1.25rem;border:1px solid var(--line);border-radius:22px;background:var(--card);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.28);box-sizing:border-box}
      .am-dialog::backdrop{background:rgba(10,18,14,.58)}
      .am-dialog h3{margin:0 0 .35rem;font-size:1.18rem;font-weight:800;color:var(--ink)}
      .am-dialog input:not([type=checkbox]),.am-dialog select,.am-dialog textarea{width:100%;min-height:3rem;padding:.55rem .85rem;border-radius:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.95rem}
      .am-dialog .catalog-status{margin:0 0 .25rem;line-height:1.4}
      .am-share-toggles{display:flex;flex-wrap:wrap;gap:.45rem;margin:.6rem 0 .7rem}
      .am-share-pill{display:inline-flex;align-items:center;gap:.35rem;padding:.38rem .72rem;border-radius:999px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.8rem;font-weight:700;cursor:pointer}
      .am-share-pill.active{background:var(--mint);color:var(--on-mint);border-color:color-mix(in srgb,var(--primary) 35%,transparent)}
      .am-share-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.48rem}
      .am-share-option{display:flex;align-items:center;gap:.55rem;width:100%;min-height:3.1rem;padding:.5rem .7rem;border-radius:14px;border:1px solid var(--line);background:var(--paper);color:var(--ink);text-align:left;text-decoration:none;cursor:pointer;box-sizing:border-box;font:inherit;transition:transform .12s,background .15s,border-color .15s}
      .am-share-option:hover,.am-share-option:focus-visible{border-color:var(--primary);background:var(--mint);color:var(--on-mint);outline:none}
      .am-share-option:active{transform:scale(.97)}
      .am-share-option.whatsapp{border-color:color-mix(in srgb,#25D366 45%,var(--line))}
      .am-share-option.primary{background:var(--primary);color:#fff;border-color:var(--primary)}
      .am-share-option.primary:hover,.am-share-option.primary:focus-visible{opacity:.93;background:var(--primary);color:#fff}
      .am-share-option[aria-disabled="true"],.am-share-option:disabled{opacity:.45;pointer-events:none}
      .am-share-ico{font-size:1.2rem;line-height:1;flex:none;width:1.4rem;text-align:center}
      .am-share-copy{display:flex;flex-direction:column;min-width:0}
      .am-share-copy strong{font-size:.86rem;font-weight:750;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-share-copy small{font-size:.71rem;opacity:.78;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-share-foot{display:flex;justify-content:flex-end;margin-top:.8rem}
      .am-barcode-dialog[open]{display:grid;gap:.85rem}
      .am-barcode-dialog h3{margin:0}
      .am-barcode-dialog .am-video-wrap{margin:0}
      .am-barcode-actions{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:0}
      .am-barcode-actions button{min-height:2.75rem;margin:0!important;white-space:nowrap}
      .am-barcode-actions:has(> button[hidden]){grid-template-columns:1fr}
      .am-barcode-divider{display:flex;align-items:center;gap:.65rem;font-size:.76rem;font-weight:650;color:var(--muted);margin:.1rem 0 -.2rem}
      .am-barcode-divider::before,.am-barcode-divider::after{content:"";flex:1;height:1px;background:var(--line)}
      .am-barcode-manual{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.55rem;align-items:stretch}
      .am-barcode-manual input{margin:0;min-width:0}
      .am-barcode-manual .add-btn{min-height:2.75rem;padding:0 1.15rem;margin:0!important;white-space:nowrap;border-radius:12px}
      .am-photo-sheet[open]{display:grid;gap:.65rem}
      .am-photo-sheet h3{margin:0 0 .1rem}
      .am-photo-option{width:100%;min-height:3.65rem;padding:.7rem .9rem;border:1px solid var(--line);border-radius:15px;background:var(--paper);color:var(--ink);text-align:left;cursor:pointer;display:flex;align-items:center;gap:.8rem;transition:transform .14s ease,border-color .16s ease,background-color .16s ease}
      .am-photo-option:active{transform:scale(.98)}
      .am-photo-option.primary{background:var(--mint);color:var(--on-mint);border-color:transparent}
      .am-photo-option-icon{width:2.45rem;height:2.45rem;border-radius:12px;display:grid;place-content:center;flex:none;background:var(--card);color:var(--primary)}
      .am-photo-option-icon svg{width:1.3rem;height:1.3rem;display:block}
      .am-photo-option.primary .am-photo-option-icon{background:rgba(255,255,255,.78);color:var(--on-mint)}
      @media(prefers-color-scheme:dark){.am-photo-option.primary .am-photo-option-icon{background:rgba(0,0,0,.2);color:var(--on-mint)}}
      .am-photo-option-copy{min-width:0;display:grid;gap:.1rem}
      .am-photo-option-copy strong{font-size:.94rem;font-weight:750;line-height:1.2}
      .am-photo-option-copy small{font-size:.77rem;color:var(--muted);line-height:1.25}
      .am-photo-option.primary .am-photo-option-copy small{color:var(--on-mint);opacity:.82}
      .am-item-photo-dialog[open]{display:grid;gap:.8rem}
      .am-item-photo-dialog h3{margin:0}
      .am-item-photo-preview{position:relative;width:100%;aspect-ratio:4/3;border-radius:16px;overflow:hidden;background:#0d1713;border:1px solid var(--line)}
      .am-item-photo-preview img{width:100%;height:100%;object-fit:cover;display:block}
      .am-item-photo-scrim{position:absolute;inset:0;background:rgba(10,18,14,.56);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.45rem;font-size:.86rem;font-weight:700;padding:1rem;text-align:center}
      .am-item-photo-scrim[hidden]{display:none}
      .am-spinner{width:1.65rem;height:1.65rem;border-radius:50%;border:2.5px solid rgba(255,255,255,.32);border-top-color:#fff;animation:amSpin .8s linear infinite}
      @keyframes amSpin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){.am-spinner{animation:none!important}}
      .am-item-photo-status{margin:0;font-size:.83rem;color:var(--muted);line-height:1.35}
      .am-item-photo-status strong{color:var(--primary)}
      .am-item-photo-guesses{display:flex;flex-wrap:wrap;gap:.4rem}
      .am-item-photo-guesses:empty{display:none}
      .am-guess-btn{min-height:2.25rem;padding:.35rem .75rem;border-radius:999px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.82rem;font-weight:700;cursor:pointer;transition:background-color .14s ease,border-color .14s ease}
      .am-guess-btn.active{background:var(--mint);color:var(--on-mint);border-color:var(--primary)}
      .am-item-photo-form{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem}
      .am-item-photo-form .full{grid-column:span 6}
      .am-item-photo-form .qty{grid-column:span 2}
      .am-item-photo-form .unit{grid-column:span 4}
      .am-item-photo-actions{display:grid;grid-template-columns:auto 1fr auto;gap:.5rem;align-items:center}
      .am-item-photo-actions button{min-height:2.75rem;margin:0!important;white-space:nowrap}
      .am-video-wrap{position:relative;width:100%;aspect-ratio:4/3;background:#0d1713;border-radius:16px;overflow:hidden;margin:.6rem 0}
      .am-video-wrap video{width:100%;height:100%;object-fit:cover;display:block}
      .am-reticle{position:absolute;inset:25% 12%;border:2px solid var(--amber);border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.38);pointer-events:none}
      .am-review-list{display:grid;gap:.5rem;margin:.25rem 0}
      .am-review-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;font-size:.82rem;font-weight:700;color:var(--muted)}
      .am-review-row{display:grid;grid-template-columns:auto 1fr auto;gap:.38rem .5rem;align-items:center;padding:.6rem .75rem;border:1px solid var(--line);border-radius:14px;background:var(--paper)}
      .am-review-row input[type=checkbox]{margin:-4px -4px -4px -8px!important}
      .am-review-row.uncertain{border-color:var(--amber);background:var(--amber-soft)}
      .am-review-fields{display:grid;grid-template-columns:minmax(0,1fr) 4.1rem 5.4rem;gap:.4rem;grid-column:1/4;margin-top:.15rem}
      .am-review-fields input,.am-review-fields select{min-height:2.45rem!important;padding:.35rem .55rem!important;border-radius:10px!important;border:1px solid var(--line)!important;background:var(--card)!important;font-size:.84rem!important;width:100%!important;min-width:0}
      .am-review-fields .aisle{grid-column:1/4}
      .am-voice-dialog[open]{display:grid;gap:.75rem}
      .am-voice-dialog h3{margin:0}
      .am-voice-stage{display:flex;flex-direction:column;align-items:center;gap:.7rem;padding:1.2rem 1rem 1rem;border-radius:18px;border:1.5px solid var(--line);background:var(--paper);text-align:center;transition:border-color .2s ease,background-color .2s ease}
      .am-voice-stage.recording{border-color:var(--red);background:var(--danger-bg)}
      .am-voice-state-row{display:inline-flex;align-items:center;gap:.45rem;font-size:.9rem;font-weight:750;color:var(--ink);font-variant-numeric:tabular-nums;min-height:1.3rem}
      .am-voice-stage.recording .am-voice-state-row{color:var(--red)}
      .am-rec-dot{width:.58rem;height:.58rem;border-radius:50%;flex:none;background:var(--muted);opacity:.4;transition:background-color .2s ease,opacity .2s ease}
      .am-voice-stage.recording .am-rec-dot{background:var(--red);opacity:1;animation:amDotBlink 1.15s ease-in-out infinite}
      @keyframes amDotBlink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.82)}}
      .am-voice-orb-wrap{position:relative;width:7.2rem;height:7.2rem;display:grid;place-content:center;flex:none}
      .am-voice-ring{position:absolute;inset:0;border-radius:50%;border:2px solid var(--red);opacity:0;pointer-events:none;transform:scale(.76)}
      .am-voice-stage.recording .am-voice-ring.r1{animation:amSonar 1.9s cubic-bezier(.16,1,.3,1) infinite}
      .am-voice-stage.recording .am-voice-ring.r2{animation:amSonar 1.9s cubic-bezier(.16,1,.3,1) .95s infinite}
      @keyframes amSonar{0%{transform:scale(.74);opacity:.55}100%{transform:scale(1.18);opacity:0}}
      .am-voice-orb{position:relative;z-index:1;width:5.25rem;height:5.25rem;border-radius:50%;border:0;background:var(--primary-btn);color:var(--primary-btn-fg);display:grid;place-content:center;cursor:pointer;box-shadow:0 8px 22px rgba(16,80,52,.22);transition:transform .16s cubic-bezier(.16,1,.3,1),background-color .18s ease,box-shadow .18s ease}
      .am-voice-orb:active{transform:scale(.93)}
      .am-voice-orb:focus-visible{outline:3px solid color-mix(in srgb,var(--primary) 50%,transparent);outline-offset:4px}
      .am-voice-orb.recording{background:var(--red);color:var(--bg);box-shadow:0 8px 24px color-mix(in srgb,var(--red) 34%,transparent)}
      .am-voice-orb.recording:focus-visible{outline-color:color-mix(in srgb,var(--red) 45%,transparent)}
      .am-voice-orb svg{width:2rem;height:2rem;transition:transform .16s cubic-bezier(.16,1,.3,1)}
      .am-voice-orb-label{font-size:.82rem;font-weight:750;color:var(--primary);margin-top:-.25rem}
      .am-voice-stage.recording .am-voice-orb-label{color:var(--red)}
      .am-voice-waves{display:flex;align-items:center;justify-content:center;gap:4px;height:24px;width:100%}
      .am-voice-waves i{display:block;width:4px;height:20px;border-radius:999px;background:var(--muted);opacity:.28;transform:scaleY(.22);transform-origin:center;transition:transform .11s ease,background-color .2s ease,opacity .2s ease}
      .am-voice-stage.recording .am-voice-waves i{background:var(--red);opacity:.92}
      .am-voice-stage.recording .am-voice-waves.fallback i{animation:amWaveScale .9s ease-in-out infinite}
      .am-voice-stage.recording .am-voice-waves.fallback i:nth-child(2n){animation-duration:.72s;animation-delay:.12s}
      .am-voice-stage.recording .am-voice-waves.fallback i:nth-child(3n){animation-duration:1.02s;animation-delay:.24s}
      .am-voice-stage.recording .am-voice-waves.fallback i:nth-child(4n){animation-delay:.36s}
      .am-voice-stage.recording .am-voice-waves.fallback i:nth-child(5n){animation-delay:.48s}
      @keyframes amWaveScale{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(.95)}}
      .am-voice-hint{margin:0;font-size:.78rem;color:var(--muted);line-height:1.35;max-width:22rem}
      .am-voice-interim{padding:.45rem .72rem;border-radius:11px;background:var(--mint);color:var(--on-mint);font-size:.82rem;font-style:italic;width:100%;text-align:left}
      .am-voice-edit-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:-.35rem}
      .am-voice-edit-head span{font-size:.78rem;font-weight:700;color:var(--muted)}
      .am-voice-edit-links{display:flex;align-items:center;gap:.65rem}
      @media(prefers-reduced-motion:reduce){.am-voice-stage.recording .am-voice-ring,.am-voice-stage.recording .am-rec-dot,.am-voice-stage.recording .am-voice-waves.fallback i{animation:none!important}.am-voice-stage.recording .am-voice-waves.fallback i{transform:scaleY(.62)}.am-voice-orb,.am-details-toggle svg{transition:none!important}}

      .am-store-grid{display:flex;flex-wrap:wrap;gap:.45rem;margin:.55rem 0 .7rem}
      .am-store-chip{min-height:48px;padding:.4rem .9rem;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:700;font-size:.84rem;cursor:pointer}
      .am-store-chip.active{background:var(--mint);color:var(--on-mint);border-color:var(--primary)}
      .am-store-actions{display:flex;gap:.45rem;flex-wrap:wrap;margin:0 0 .35rem}
      .am-store-actions .add-btn,.am-store-actions .list-btn{min-height:48px!important;padding:.35rem .95rem!important;font-size:.84rem!important}
      .am-aisle-list{border-top:1px solid var(--line);margin-top:.55rem;position:relative}
      .am-aisle-row{display:flex;align-items:center;gap:.45rem;padding:.5rem .45rem;border-bottom:1px solid var(--line);background:var(--card);border-radius:10px;transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .16s ease,background-color .16s ease;position:relative;will-change:transform}
      .am-aisle-row.am-aisle-dragging{z-index:20;box-shadow:0 14px 32px rgba(17,30,23,.22),0 0 0 1.5px var(--primary);background:var(--card);opacity:.97;transition:none!important}
      .am-aisle-row.am-aisle-shift{transition:transform .16s cubic-bezier(.2,.8,.2,1)}
      .am-aisle-handle{flex:none;width:48px;height:48px;padding:0!important;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--muted);cursor:grab;display:grid;place-content:center;touch-action:none;user-select:none;-webkit-user-select:none}
      .am-aisle-handle:hover,.am-aisle-handle:focus-visible{background:var(--paper);color:var(--primary);border-color:var(--line);outline:none}
      .am-aisle-handle:active{cursor:grabbing;color:var(--primary)}
      .am-aisle-handle svg{width:1.15rem;height:1.15rem;pointer-events:none}
      .am-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
      .am-aisle-num{flex:none;width:1.65rem;height:1.65rem;border-radius:999px;background:var(--paper);color:var(--muted);font-size:.75rem;font-weight:800;display:grid;place-content:center}
      .am-aisle-copy{flex:1;min-width:0}
      .am-aisle-copy strong{display:block;font-size:.92rem;line-height:1.25;color:var(--ink)}
      .am-aisle-copy small{display:block;font-size:.75rem;line-height:1.3;color:var(--muted);white-space:normal;overflow-wrap:anywhere;margin-top:.12rem}
      .am-aisle-btns{display:flex;gap:.2rem;flex:none}
      @media(max-width:420px){.am-aisle-row{gap:.25rem;padding:.45rem .2rem}.am-aisle-num{width:1.4rem;height:1.4rem;font-size:.7rem}}
      .am-icon-btn{width:48px;height:48px;padding:0!important;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:800;font-size:.95rem;cursor:pointer;display:grid;place-content:center}
      .am-icon-btn:disabled{opacity:.3;cursor:not-allowed}
      .am-icon-btn.del{color:var(--red);border-color:color-mix(in srgb,var(--red) 45%,transparent)}
      @media(prefers-reduced-motion:reduce){.am-aisle-row,.am-aisle-row.am-aisle-shift{transition:none!important}}
      label.item,.am-lr-row,#amItemActionDialog{-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
      label.item{transition:background-color .12s ease,transform .12s ease}
      label.item.am-item-pressing{background:color-mix(in srgb,var(--mint) 55%,var(--card))!important;transform:scale(.99)}
      .am-item-action-list{display:grid;gap:.5rem;margin:.75rem 0 .25rem}
      .am-item-action-list button{width:100%;min-height:2.85rem;margin:0!important;justify-content:center;display:flex;align-items:center;gap:.45rem;font-weight:750}
      #amItemActionDialog .am-actions{justify-content:flex-end}
      #amItemActionDialog .am-actions button{min-height:48px;padding:.45rem 1rem}
      .am-list-pick-rows{display:grid;gap:.45rem;margin:.65rem 0;max-height:46vh;overflow-y:auto}
      .am-list-pick-row{display:flex;align-items:center;justify-content:space-between;gap:.65rem;width:100%;min-height:48px;padding:.72rem .88rem;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);text-align:left;cursor:pointer;transition:border-color .14s ease,background-color .14s ease}
      .am-list-pick-row:hover,.am-list-pick-row:focus-visible{border-color:var(--primary);background:color-mix(in srgb,var(--mint) 35%,var(--card));outline:none}
      .am-list-pick-row.current{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-list-pick-row strong{display:block;font-size:.94rem}
      .am-list-pick-row small{display:block;font-size:.76rem;color:var(--muted);font-weight:600}
      .am-list-pick-row.current small{color:var(--on-mint);opacity:.86}
      .am-list-pick-row.new-list{border-style:dashed;border-color:var(--primary);color:var(--primary);font-weight:750;justify-content:center}
      .am-tmpl-head-actions{display:grid;grid-template-columns:1fr 1fr;gap:.45rem;margin-bottom:.65rem}
      .am-tmpl-head-actions .list-btn{width:100%;min-height:48px!important;padding:.45rem .6rem!important;font-size:.82rem!important}
      .am-tmpl-list{display:grid;gap:.55rem}
      .am-tmpl-card{display:grid;gap:.5rem;padding:.75rem .85rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);color:var(--ink)}
      .am-tmpl-copy{display:grid;gap:.16rem}
      .am-tmpl-title-row{display:flex;align-items:center;flex-wrap:wrap;gap:.35rem}
      .am-tmpl-title-row strong{font-size:.95rem}
      .am-tmpl-meta{font-size:.78rem;color:var(--muted);line-height:1.35}
      .am-tmpl-actions{display:flex;flex-wrap:wrap;gap:.45rem;justify-content:flex-end}
      .am-tmpl-actions button{min-height:48px!important;padding:.4rem .8rem!important;font-size:.82rem!important}
      .am-tmpl-edit-items{display:grid;gap:.4rem;max-height:36vh;overflow-y:auto;margin:.45rem 0;padding-right:.15rem}
      .am-tmpl-item-row{display:flex;align-items:center;gap:.4rem;padding:.35rem .5rem;border:1px solid var(--line);border-radius:10px;background:var(--card)}
      .am-tmpl-item-copy{flex:1;min-width:0}
      .am-tmpl-item-copy strong{display:block;font-size:.86rem;overflow-wrap:anywhere}
      .am-tmpl-item-copy small{display:block;font-size:.72rem;color:var(--muted)}
      .am-tmpl-item-ctrl{display:flex;align-items:center;gap:.25rem;flex:none}
      .am-tmpl-item-ctrl button{min-width:48px!important;min-height:48px!important;padding:0!important;font-size:1rem!important;border-radius:10px!important}
      .am-tmpl-item-qty{min-width:1.6rem;text-align:center;font-weight:750;font-size:.85rem}

      .am-edit-grid{display:grid;gap:.55rem;margin:.6rem 0}
      .am-edit-row{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:.5rem}
      @media(max-width:420px){.am-edit-row{grid-template-columns:1fr}}
      .am-edit-grid label{display:grid;gap:.22rem;font-size:.78rem;font-weight:700;color:var(--muted)}
      .am-checkline,.am-edit-grid label.am-checkline{display:flex;flex-direction:row;align-items:center;gap:.45rem;font-size:.88rem;font-weight:650;color:var(--ink);margin:.18rem 0;line-height:1.3;cursor:pointer}
      .am-checkline input[type=checkbox]{flex:none;margin:-2px -6px -2px -13px!important}
      .am-actions{display:flex;gap:.55rem;flex-wrap:wrap;justify-content:flex-end;margin-top:.9rem}
      .am-actions .spacer{flex:1}
      .am-exit-actions{display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem}
      .list-btn.danger-solid{background:#BA1A1A!important;color:#fff!important;border-color:#BA1A1A!important}
      .am-shop-choice{display:flex;flex-direction:column;align-items:flex-start;gap:.16rem;width:100%;padding:.72rem .9rem;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-weight:750;text-align:left;cursor:pointer;transition:border-color .14s ease,background-color .14s ease,transform .12s ease}
      .am-shop-choice:active{transform:scale(.99)}
      .am-shop-choice-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:.5rem}
      .am-shop-choice-meta{font-size:.72rem;color:var(--muted);font-weight:650;white-space:nowrap}
      .am-shop-choice.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-shop-choice.active .am-shop-choice-meta{color:var(--on-mint);opacity:.88}
      .am-shop-choice small{color:var(--muted);font-weight:500;font-size:.75rem;line-height:1.3}
      .am-shop-choice.active small{color:var(--on-mint);opacity:.86}
      .am-recipe-hidden{display:none!important}
      .photo-actions{flex-wrap:wrap}

      .am-voice-panel{display:grid;gap:.7rem}
      .am-voice-head{display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.1rem 0 .15rem}
      .am-voice-head-copy{min-width:0;display:grid;gap:.08rem}
      .am-voice-head-copy strong{font-size:.92rem;font-weight:700;color:var(--ink)}
      .am-voice-head-copy small{font-size:.76rem;color:var(--muted)}
      .am-voice-switch{position:relative;flex:none;width:52px;height:48px;min-width:52px;min-height:48px;border:0;background:transparent;padding:0;cursor:pointer}
      .am-voice-switch::before{content:"";position:absolute;top:10px;left:2px;width:48px;height:28px;border-radius:999px;background:var(--line);transition:background-color .18s ease}
      .am-voice-switch::after{content:"";position:absolute;top:13px;left:5px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.22);transition:transform .18s cubic-bezier(.16,1,.3,1)}
      .am-voice-switch.on::before{background:var(--primary-btn)}
      .am-voice-switch.on::after{transform:translateX(20px)}
      .am-voice-status{margin:0;padding:.45rem .7rem;border-radius:11px;background:var(--paper);border:1px solid var(--line);font-size:.76rem;font-weight:650;color:var(--primary)}
      .am-voice-status.warn{color:var(--amber);border-color:color-mix(in srgb,var(--amber) 45%,var(--line))}
      .am-voice-status:empty{display:none}
      .am-voice-group{border:1px solid var(--line);border-radius:14px;background:var(--paper);overflow:hidden}
      .am-voice-radio{flex:none;width:1.18rem;height:1.18rem;border-radius:50%;border:2px solid var(--muted);display:grid;place-content:center;background:transparent;transition:border-color .14s ease,background-color .14s ease}
      .am-voice-radio::after{content:"";width:.45rem;height:.45rem;border-radius:50%;background:#fff;transform:scale(0);transition:transform .14s ease}
      .active .am-voice-radio{border-color:var(--primary-btn);background:var(--primary-btn)}
      .active .am-voice-radio::after{transform:scale(1)}
      .am-voice-auto{width:100%;display:flex;align-items:center;gap:.7rem;padding:.72rem .85rem;border:0;background:transparent;color:var(--ink);text-align:left;cursor:pointer;transition:background-color .14s ease}
      .am-voice-auto.active{background:color-mix(in srgb,var(--mint) 68%,var(--paper));color:var(--on-mint)}
      .am-voice-auto-copy{min-width:0;flex:1;display:grid;gap:.08rem}
      .am-voice-auto-copy strong{font-size:.9rem;font-weight:700}
      .am-voice-auto-copy small{font-size:.74rem;color:var(--muted)}
      .am-voice-auto.active .am-voice-auto-copy small{color:var(--on-mint);opacity:.82}
      .am-voice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem}
      .am-voice-card{display:flex;align-items:center;justify-content:space-between;gap:.45rem;padding:.6rem .68rem;border-radius:13px;border:1px solid var(--line);background:var(--paper);color:var(--ink);text-align:left;cursor:pointer;min-width:0;transition:border-color .14s ease,background-color .14s ease}
      .am-voice-card.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-voice-meta{min-width:0;flex:1}
      .am-voice-name{display:flex;align-items:baseline;gap:.3rem;font-weight:700;font-size:.86rem;line-height:1.2}
      .am-voice-accent{font-size:.66rem;font-weight:650;color:var(--muted)}
      .am-voice-card.active .am-voice-accent{color:var(--on-mint);opacity:.82}
      .am-voice-tag{display:block;font-size:.71rem;color:var(--muted);margin-top:.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-voice-card.active .am-voice-tag{color:var(--on-mint);opacity:.84}
      .am-voice-play{flex:none;width:48px;height:48px;padding:0;border-radius:999px;border:0;background:color-mix(in srgb,var(--primary) 11%,transparent);color:var(--primary);font-size:.82rem;display:grid;place-content:center;cursor:pointer;transition:transform .12s ease,background-color .14s ease}
      .am-voice-play:active{transform:scale(.92)}
      .active .am-voice-play{background:var(--primary-btn);color:#fff}
      details.am-voice-offline{border:1px solid var(--line);border-radius:14px;background:var(--paper);overflow:hidden}
      details.am-voice-offline>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:.6rem;padding:.72rem .85rem;font-size:.86rem;font-weight:700;color:var(--ink);cursor:pointer}
      details.am-voice-offline[open]>summary{border-bottom:1px solid var(--line)}
      .am-voice-offline-list{display:grid}
      .am-voice-row{display:flex;align-items:center;gap:.68rem;padding:.62rem .85rem;border:0;border-top:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;text-align:left;transition:background-color .14s ease}
      .am-voice-row:first-child{border-top:0}
      .am-voice-row.active{background:color-mix(in srgb,var(--mint) 68%,var(--paper));color:var(--on-mint)}
      .am-voice-row-copy{flex:1;min-width:0;display:flex;align-items:baseline;gap:.38rem}
      .am-voice-row-title{font-size:.86rem;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-voice-row.active .am-voice-row-title{font-weight:750}
      .am-voice-row-meta{flex:none;font-size:.7rem;font-weight:600;color:var(--muted)}
      .am-voice-row.active .am-voice-row-meta{color:var(--on-mint);opacity:.82}

      .am-live-price{color:var(--primary)!important;font-weight:750!important;opacity:1!important;font-variant-numeric:tabular-nums}
      .am-price-inline{display:flex;gap:.4rem;align-items:center}
      .am-price-inline input{flex:1;min-width:0}
      .am-price-inline button{flex:none;min-height:48px!important;padding:0 .85rem!important;white-space:nowrap}
      .am-price-lookup{display:grid;gap:.38rem;margin-top:.35rem}
      .am-price-pick{display:flex;align-items:center;justify-content:space-between;gap:.6rem;width:100%;min-height:48px;padding:.52rem .72rem;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);text-align:left;cursor:pointer;font-size:.82rem}
      .am-price-pick:hover,.am-price-pick.picked{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-price-pick-copy{flex:1;min-width:0}
      .am-price-pick-copy strong{display:block;font-size:.83rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-price-pick-copy small{display:block;font-size:.73rem;color:var(--muted)}
      .am-price-pick.picked small{color:var(--on-mint);opacity:.86}
      .am-price-pick-val{flex:none;font-weight:800;font-size:.9rem;color:var(--primary);font-variant-numeric:tabular-nums}
      .am-live-strip{display:grid;gap:.4rem;padding:.72rem;border:1px solid var(--line);border-radius:14px;background:var(--paper);margin:.55rem 0 .35rem;max-width:100%;min-width:0;box-sizing:border-box}
      .am-live-strip-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;font-size:.82rem;font-weight:750;color:var(--ink)}
      .am-live-strip-head small{font-weight:600;color:var(--muted)}
      .am-live-row{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.45rem 0;border-top:1px solid var(--line);max-width:100%;min-width:0}
      .am-live-row-copy{flex:1;min-width:0}
      .am-live-row-copy strong{display:block;font-size:.84rem;color:var(--ink);line-height:1.25;overflow-wrap:anywhere}
      .am-live-row-copy small{display:block;font-size:.74rem;color:var(--muted);overflow-wrap:anywhere}
      .am-live-row .add-btn{flex:none;min-height:48px!important;padding:.35rem .85rem!important;font-size:.82rem!important}
      .catalog-result.is-added{grid-template-rows:auto auto auto}
      .catalog-result.is-added>.price{grid-column:2/4;grid-row:2;justify-self:start}
      .catalog-result.is-added>.add-btn{display:none!important}
      .am-catalog-qtybar{grid-column:1/-1;grid-row:3;display:flex;align-items:center;gap:.45rem;margin-top:.15rem;padding-top:.55rem;border-top:1px solid var(--line);min-width:0}
      .am-uom-select{flex:1 1 5.6rem;min-width:4.8rem;min-height:48px;padding:.35rem .55rem;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font:700 .88rem Nunito,system-ui,sans-serif;cursor:pointer}
      .am-uom-select:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      .am-qty-stepper{flex:0 0 auto;display:inline-flex;align-items:center;gap:.2rem;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:2px}
      .am-qty-step-btn{width:48px;height:48px;min-width:48px;min-height:48px;border:0;border-radius:50%;background:var(--paper);color:var(--ink);font:800 1.2rem/1 Nunito,system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:transform .12s ease,background-color .14s ease}
      .am-qty-step-btn.plus{background:var(--primary-btn);color:var(--primary-btn-fg)}
      .am-qty-step-btn.is-remove{background:var(--danger-bg);color:var(--red)}
      .am-qty-step-btn:active{transform:scale(.93)}
      .am-qty-step-btn:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      .am-qty-step-val{min-width:2.5rem;padding:0 .2rem;text-align:center;font-size:.9rem;font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
      .am-live-row.is-added{flex-wrap:wrap}
      .am-live-row.is-added>.add-btn{display:none!important}
      .am-live-row.is-added .am-catalog-qtybar{flex:1 1 100%;width:100%}
      .am-edit-qty-wrap{display:flex;align-items:center;gap:.35rem;min-width:0}
      .am-edit-qty-wrap input{flex:1 1 3.8rem;min-width:3.2rem;text-align:center;font-variant-numeric:tabular-nums}
      .am-edit-qty-wrap .am-qty-step-btn{flex:none;border:1px solid var(--line)}
      .am-list-search-bridge{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;margin-top:.45rem;padding:.65rem .85rem;border:1px solid var(--line);border-radius:14px;background:var(--card);font-size:.85rem;font-weight:650;color:var(--ink)}
      .am-item-popped{transform:scale(1.02);transition:transform .16s cubic-bezier(0.16,1,0.3,1)}
      .am-aisle-cleared-badge{color:var(--primary);font-weight:700;font-size:.84rem;display:inline-flex;align-items:center;gap:.25rem}
      .section-card.am-sec-cleared{border-color:var(--line);background:var(--card)}
      .am-trophy-card{padding:1.05rem 1.1rem;border-radius:18px;border:1px solid var(--line);background:var(--card);margin-bottom:0;display:grid;gap:.75rem}
      .am-trophy-head{display:flex;align-items:center;gap:.75rem}
      .am-trophy-icon{font-size:2.2rem;line-height:1}
      .am-trophy-info h3{font-size:1.15rem;font-weight:800;color:var(--primary);margin:0}
      .am-trophy-info p{font-size:.82rem;color:var(--muted);margin:.15rem 0 0}
      .am-trophy-stats{display:flex;flex-wrap:wrap;gap:.45rem}
      .am-trophy-chip{display:inline-flex;align-items:center;padding:.35rem .7rem;border-radius:10px;background:var(--paper);font-size:.82rem;font-weight:700;color:var(--ink)}
      .am-trophy-chip.under{background:var(--mint);color:var(--on-mint)}
      .am-trophy-chip.over{background:var(--danger-bg);color:var(--red)}
      .am-trophy-breakdown{border-radius:14px;border:1px solid var(--line);background:var(--paper);overflow:hidden}
      .am-trophy-breakdown summary{list-style:none;min-height:48px;padding:.55rem .85rem;display:flex;align-items:center;justify-content:space-between;gap:.5rem;font-size:.84rem;font-weight:750;color:var(--ink);cursor:pointer}
      .am-trophy-breakdown summary::-webkit-details-marker{display:none}
      .am-trophy-breakdown summary::after{content:"▾";font-size:.85rem;color:var(--muted);transition:transform .16s ease}
      .am-trophy-breakdown[open] summary::after{transform:rotate(180deg)}
      .am-trophy-break-list{padding:0 .85rem .75rem;border-top:1px solid var(--line);display:grid;gap:.38rem;padding-top:.65rem;font-variant-numeric:tabular-nums}
      .am-trophy-break-row{display:flex;align-items:center;justify-content:space-between;gap:.65rem;font-size:.82rem;color:var(--ink)}
      .am-trophy-break-row strong{font-weight:800;color:var(--primary);white-space:nowrap}
      .am-trophy-break-total{display:flex;align-items:center;justify-content:space-between;gap:.65rem;padding-top:.42rem;margin-top:.12rem;border-top:1px dashed var(--line);font-size:.84rem;font-weight:800;color:var(--ink)}
      .am-trophy-break-tip{margin:.15rem 0 0;font-size:.76rem;color:var(--muted)}
      .am-trophy-share{min-height:48px;padding:.5rem 1rem;border-radius:14px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-weight:750;cursor:pointer;width:100%}

      @keyframes amAchIn{0%{opacity:0;transform:translate(-50%,-14px) scale(.95)}100%{opacity:1;transform:translate(-50%,0) scale(1)}}
      @keyframes amAchOut{0%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-10px) scale(.96)}}
      .am-achievement-banner{position:fixed;top:calc(env(safe-area-inset-top,0px) + 5.2rem);left:50%;transform:translate(-50%,0);z-index:9998;width:min(calc(100vw - 1.5rem),25rem);display:flex;align-items:center;gap:.75rem;padding:.78rem .95rem;border-radius:16px;border:1.5px solid var(--primary);background:var(--card);color:var(--ink);box-shadow:0 12px 30px rgba(17,30,23,.18);cursor:pointer;animation:amAchIn .28s cubic-bezier(.16,1,.3,1) both}
      .am-achievement-banner.tone-gold{border-color:var(--amber);background:linear-gradient(135deg,var(--card),var(--amber-soft))}
      .am-achievement-banner.is-leaving{animation:amAchOut .22s ease forwards}
      .am-achievement-icon{flex:none;width:2.55rem;height:2.55rem;border-radius:13px;display:grid;place-content:center;font-size:1.45rem;background:var(--mint);color:var(--on-mint)}
      .am-achievement-banner.tone-gold .am-achievement-icon{background:var(--amber-soft);color:var(--on-amber-soft)}
      .am-achievement-copy{flex:1;min-width:0;display:grid;gap:.08rem}
      .am-achievement-kicker{font-size:.66rem;font-weight:850;letter-spacing:.08em;text-transform:uppercase;color:var(--primary)}
      .am-achievement-banner.tone-gold .am-achievement-kicker{color:var(--on-amber-soft)}
      .am-achievement-title{font-size:.98rem;font-weight:850;line-height:1.18;color:var(--ink)}
      .am-achievement-msg{font-size:.8rem;font-weight:600;line-height:1.3;color:var(--muted)}
      .am-achievement-pts{flex:none;padding:.24rem .55rem;border-radius:999px;background:var(--mint);color:var(--on-mint);font-size:.74rem;font-weight:850;font-variant-numeric:tabular-nums;white-space:nowrap}
      .am-achievement-banner.tone-gold .am-achievement-pts{background:var(--amber);color:#fff}

      /* Optional Map & Item Finder Drawer (collapsed by default so shopping list stays first) */
      .am-fsd-shell{margin:.5rem 1.1rem .75rem;padding:.85rem;border-radius:16px;border:1px solid var(--line);background:var(--paper);display:grid;gap:.6rem}
      .am-fsd-shell[hidden]{display:none!important}
      .am-fsd-bar{display:flex;align-items:center;justify-content:space-between;gap:.45rem;flex-wrap:wrap}
      .am-fsd-bar-actions{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
      #route .am-fsd-near-btn{min-height:48px;padding:.35rem .9rem;border-radius:999px;border:1px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-size:.78rem;font-weight:700;cursor:pointer;white-space:nowrap;display:inline-flex!important;align-items:center;justify-content:center;gap:.34rem;width:auto!important}
      #route .am-fsd-near-btn svg{width:.95rem;height:.95rem;flex:none;color:var(--primary)}
      #route .am-fsd-near-btn.active{background:var(--mint)!important;color:var(--on-mint)!important;border-color:var(--primary)!important}
      .am-fsd-find-wrap{position:relative;display:flex;align-items:center}
      .am-fsd-find{width:100%;min-height:48px!important;padding:.45rem 3.1rem .45rem .95rem!important;border-radius:999px!important;border:1.5px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important;font-size:.86rem!important;outline:none!important}
      .am-fsd-find:focus{border-color:var(--primary)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--primary) 16%,transparent)!important}
      .am-fsd-find-clear{position:absolute!important;right:.2rem;width:48px!important;height:48px;border:0!important;background:transparent!important;color:var(--muted)!important;font-size:1.15rem;cursor:pointer;display:grid;place-content:center;padding:0!important}
      .am-fsd-finder-card{padding:.65rem .8rem;border-radius:12px;border:1px solid var(--primary);background:var(--mint);color:var(--on-mint);display:flex;align-items:center;justify-content:space-between;gap:.55rem;flex-wrap:wrap;font-size:.82rem}
      .am-fsd-finder-card strong{display:block;font-size:.86rem}
      .am-fsd-finder-card small{display:block;opacity:.88;font-size:.74rem}
      .am-fsd-finder-btns{display:flex;gap:.4rem;flex:none;flex-wrap:wrap}
      #route .am-fsd-finder-btns button{min-height:48px!important;padding:.35rem .9rem!important;font-size:.76rem!important;border-radius:999px!important;font-weight:750!important;white-space:nowrap!important}
      #route .am-fsd-finder-btns button.add-btn{background:var(--primary-btn)!important;color:#fff!important;border:0!important}
      #route .am-fsd-finder-btns button.list-btn{background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
      .am-map-tools{display:flex;align-items:center;justify-content:space-between;gap:.45rem;flex-wrap:wrap}
      .am-map-meta{font-size:.75rem;color:var(--muted);line-height:1.35}
      .am-map-steps{display:flex;flex-direction:column;gap:.42rem;position:relative}
      .am-map-drag-hint{margin:0;line-height:1.35}
      .am-map-step-row{display:flex;align-items:center;gap:.1rem;min-height:48px;border-radius:11px;border:1px solid var(--line);background:var(--card);color:var(--ink);position:relative;transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .16s ease,background-color .16s ease;will-change:transform;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
      .am-map-step-row.has{border-color:color-mix(in srgb,var(--primary) 38%,var(--line))}
      .am-map-step-row.done .am-map-step-label{opacity:.55;text-decoration:line-through}
      .am-map-step-row.am-aisle-dragging{z-index:20;box-shadow:0 14px 32px rgba(17,30,23,.24),0 0 0 1.5px var(--primary);background:var(--card);opacity:.97;transition:none!important}
      .am-map-step-row.am-aisle-shift{transition:transform .16s cubic-bezier(.2,.8,.2,1)}
      .am-map-step-row.am-map-pressing{background:color-mix(in srgb,var(--mint) 48%,var(--card))!important}
      #route .am-fsd-shell .am-map-step-row .am-aisle-handle{flex:none!important;width:44px!important;height:48px!important;padding:0!important;border:0!important;border-radius:10px 0 0 10px!important;background:transparent!important;color:var(--muted)!important;display:grid!important;place-content:center!important;touch-action:none!important;cursor:grab!important}
      #route .am-fsd-shell .am-map-step-row .am-aisle-handle:hover,#route .am-fsd-shell .am-map-step-row .am-aisle-handle:focus-visible{color:var(--primary)!important;background:var(--paper)!important;outline:none}
      #route .am-fsd-shell .am-map-step-row .am-aisle-handle:active{cursor:grabbing!important;color:var(--primary)!important}
      #route .am-fsd-shell .am-map-step-row .am-map-step{flex:1!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:.45rem!important;min-height:48px!important;padding:.5rem .75rem .5rem .15rem!important;border:0!important;border-radius:0 10px 10px 0!important;background:transparent!important;color:var(--ink)!important;font-size:.86rem!important;font-weight:650!important;text-align:left!important;min-width:0!important;width:auto!important;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
      #route .am-fsd-shell .am-map-step-row .am-map-step-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
      #route .am-fsd-shell .am-map-step-row .am-map-step-num{font-style:normal;margin-right:.2rem;font-variant-numeric:tabular-nums}
      #route .am-fsd-shell .am-map-step-row .am-map-step b{flex:none;font-size:.72rem;padding:.12rem .48rem;border-radius:999px;background:var(--mint);color:var(--on-mint);font-variant-numeric:tabular-nums}
      @media(prefers-reduced-motion:reduce){.am-map-step-row,.am-map-step-row.am-aisle-shift{transition:none!important}}
      .am-spot-chip{display:inline-block;margin-left:.38rem;padding:.05rem .42rem;border-radius:999px;background:var(--mint);color:var(--on-mint);font-size:.68rem;font-weight:700;vertical-align:middle}
      body.am-compact .am-spot-chip{display:none}
      /* Discreet compact 50dp banner right above the bottom nav bar (List, Recipes, More only; never on Shop/tour) */
      .am-ad-slot{position:static;width:100%;min-height:0;display:flex;align-items:center;justify-content:center;padding:0;background:transparent;border:0;box-sizing:border-box;flex:none}
      .am-ad-slot[hidden],.am-ad-slot[data-slot-state="collapsed"]{display:none!important;height:0!important;min-height:0!important;padding:0!important;border:0!important}
      .am-ad-slot[data-slot-state="loading"]{height:var(--am-ad-banner-h,54px)!important;min-height:var(--am-ad-banner-h,54px)!important;padding:0!important;border:0!important;background:transparent!important;pointer-events:none!important}
      .am-ad-slot[data-slot-state="native-loaded"]{height:var(--am-ad-banner-h,54px)!important;min-height:var(--am-ad-banner-h,54px)!important;padding:0!important;border-top:1px solid var(--line);background:var(--card);pointer-events:none!important}
      .am-ad-slot[data-slot-state="loaded"]{min-height:54px;padding:4px 10px;background:var(--card);border-top:1px solid var(--line)}
      .am-ad-slot .adsbygoogle{display:block;width:100%;max-width:728px;height:50px;overflow:hidden}
      .am-ad-preview{width:100%;max-width:34rem;height:44px;padding:0 .65rem 0 .8rem;border-radius:11px;border:1px dashed var(--line);background:var(--paper);display:flex;align-items:center;justify-content:space-between;gap:.6rem;color:var(--muted);font-size:.76rem;box-sizing:border-box}
      .am-ad-preview-copy{display:flex;align-items:center;gap:.45rem;min-width:0;overflow:hidden;white-space:nowrap}
      .am-ad-preview-copy>span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .am-ad-preview-tag{flex:none;font-size:.65rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:.14rem .42rem;border-radius:999px;background:var(--card);border:1px solid var(--line);color:var(--muted)}
      .am-ad-preview-link{position:relative;flex:none;min-height:40px;padding:0 .65rem;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--primary);font-size:.72rem;font-weight:750;cursor:pointer;white-space:nowrap}
      .am-ad-preview-link::after{content:"";position:absolute;inset:-4px 0}
      .am-ad-preview-link:hover,.am-ad-preview-link:focus-visible{background:var(--mint);color:var(--on-mint);border-color:transparent;outline:none}
      @media(max-width:380px){.am-ad-preview{padding:0 .5rem;gap:.4rem}.am-ad-preview-copy>span:last-child{display:none}.am-ad-preview-link{padding:0 .55rem;font-size:.7rem}}
      body.am-has-sticky-total #viewTour{padding-bottom:.5rem!important}
      body.am-keyboard-open #amBottomDock,body.am-keyboard-open #tabs,body.am-keyboard-open .am-ad-slot,body.am-keyboard-open #amStickyTotal{display:none!important}
      body.am-keyboard-open #app{padding-bottom:1.25rem!important}
      body.am-keyboard-open #toast{bottom:1rem!important}
      body.am-keyboard-open #scanPanel{bottom:.6rem!important}
      body.am-keyboard-open .am-dialog,body.am-keyboard-open dialog[open]{max-height:calc(100dvh - 1rem)!important;margin-top:.5rem!important;margin-bottom:.5rem!important}
      .am-pro-panel{display:grid;gap:.7rem}
      .am-pro-note{margin:0;font-size:.86rem;line-height:1.45;color:var(--muted)}
      .am-pro-status{margin:0;padding:.55rem .75rem;border-radius:12px;border:1px solid var(--line);background:var(--paper);font-size:.8rem;font-weight:650;color:var(--ink)}
      .am-pro-status.active{border-color:color-mix(in srgb,var(--primary) 42%,var(--line));background:var(--mint);color:var(--on-mint)}
      .am-pro-status:empty{display:none}
      .am-pro-actions{display:flex;flex-wrap:wrap;gap:.6rem}
      .am-pro-actions .add-btn,.am-pro-actions .list-btn{min-height:48px!important;padding:.5rem 1rem!important;font-size:.85rem!important;white-space:normal;min-width:0;flex:1 1 11rem;text-align:center}
      .am-pro-actions .add-btn:disabled{opacity:.55;cursor:not-allowed}
      .am-pro-privacy{display:inline-flex;align-items:center;min-height:48px;padding:.2rem 0;border:0;background:none;color:var(--primary);font-size:.82rem;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
      .am-pro-privacy[hidden]{display:none!important}
      .am-interstitial-overlay{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.74);backdrop-filter:blur(8px);display:grid;place-items:center;padding:1.25rem;animation:amFadeIn .18s ease-out}
      dialog.am-tea-gate-dialog{border:0;padding:0;background:transparent;width:min(calc(100% - 2rem),28rem);max-width:28rem;margin:auto;overflow:visible}
      dialog.am-tea-gate-dialog::backdrop{background:rgba(0,0,0,0.74);backdrop-filter:blur(8px)}
      .am-interstitial-card{position:relative;width:100%;max-width:28rem;background:var(--card);border:2px solid var(--primary);border-radius:26px;padding:4rem 1.5rem 1.5rem;box-shadow:0 24px 50px rgba(0,0,0,0.45);display:grid;gap:1.05rem;text-align:center}
      .am-popup-close{position:absolute;top:.65rem;right:.75rem;width:3rem;height:3rem;min-width:48px;min-height:48px;border-radius:50%;background:var(--paper);border:1px solid var(--line);color:var(--ink);font-size:1.05rem;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;line-height:1}
      .am-interstitial-badge{justify-self:center;max-width:calc(100% - 3rem);font-size:.7rem;font-weight:850;letter-spacing:.09em;text-transform:uppercase;padding:.22rem .7rem;border-radius:999px;background:var(--primary);color:var(--primary-ink);line-height:1.25}
      .am-popup-ad-body{display:grid;gap:.5rem;padding:.85rem;border-radius:18px;background:var(--paper);border:1px dashed var(--line)}
      .am-popup-ad-pill{justify-self:center;font-size:.65rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:.12rem .48rem;border-radius:999px;background:var(--card);border:1px solid var(--line);color:var(--muted)}
      .am-interstitial-title{margin:0;font-size:1.35rem;font-weight:900;color:var(--ink);letter-spacing:-.03em;line-height:1.25}
      .am-interstitial-desc{margin:0;font-size:.9rem;line-height:1.45;color:var(--muted)}
      .am-interstitial-actions{display:grid;gap:.6rem;margin-top:.2rem}
      .am-interstitial-btn{min-height:3.2rem;border-radius:14px;background:var(--primary);color:var(--primary-ink);font-weight:900;font-size:1rem;cursor:pointer;border:0;box-shadow:0 4px 16px color-mix(in srgb,var(--primary) 35%,transparent)}
      .am-interstitial-subscribe{min-height:3rem;border-radius:14px;background:var(--card);color:var(--primary);border:2px solid var(--primary);font-weight:850;font-size:.95rem;cursor:pointer;padding:.45rem .9rem}
      .am-interstitial-disclosure{margin:.1rem 0 0;font-size:.73rem;line-height:1.38;color:var(--muted)}
      .am-interstitial-disclosure a,.am-interstitial-disclosure button{color:var(--primary);text-decoration:underline;text-underline-offset:2px;background:none;border:0;padding:0;font:inherit;cursor:pointer}
      .am-interstitial-skip{background:none;border:0;color:var(--muted);font-size:.84rem;font-weight:700;cursor:pointer;min-height:48px;padding:.4rem .8rem}
      .am-recipes-nudge{display:flex;gap:.6rem;align-items:center;margin:.6rem 0;padding:.6rem .75rem;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-size:.88rem;line-height:1.4}
      .am-recipes-nudge p{margin:0;flex:1}
      .am-recipes-nudge button{min-height:48px;min-width:48px;border-radius:12px;cursor:pointer;font-weight:800}
      .am-recipes-nudge .am-nudge-go{background:var(--primary);color:var(--primary-ink);border:0;padding:.5rem .9rem}
      .am-recipes-nudge .am-nudge-x{background:none;border:0;color:var(--muted);font-size:1rem}
      .am-recipe-time{justify-self:center;font-size:.82rem;font-weight:800;font-variant-numeric:tabular-nums;padding:.24rem .7rem;border-radius:999px;background:var(--mint);color:var(--on-mint)}
      @media (prefers-reduced-motion:reduce){.am-interstitial-overlay{animation:none!important}}
      .am-reward-countdown{justify-self:center;font-size:.82rem;font-weight:800;color:var(--primary);font-variant-numeric:tabular-nums;padding:.24rem .7rem;border-radius:999px;background:var(--mint);color:var(--on-mint)}
      .am-pro-errors{margin:0;font-size:.74rem;line-height:1.4;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-word}
      .am-pro-errors:empty{display:none}
      .am-no-list-guide-btn{margin-top:.35rem;min-height:48px!important;padding:.35rem .85rem!important;border:0!important;background:transparent!important;color:var(--primary)!important;font-size:.84rem!important;font-weight:750!important;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
      .am-guide-dialog{padding:1rem 1rem 1.1rem!important;max-width:28rem!important;overflow:auto}
      .am-onb-body{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:20px;padding:18px;display:grid;gap:.55rem}
      .am-onb-kicker{font-size:11px;font-weight:800;letter-spacing:2px;color:var(--primary)}
      .am-onb-headline{margin:0;font-size:34px;font-weight:800;line-height:1.05;color:var(--ink)}
      .am-onb-lead,.am-onb-label,.am-onb-sub{margin:0;font-size:13px;line-height:1.4;color:var(--ink)}
      .am-onb-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:.4rem}
      .am-onb-stat{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:.55rem;text-align:center;color:var(--ink);font-size:13px}
      .am-onb-chips{display:flex;flex-wrap:wrap;gap:.45rem}
      .am-onb-hh{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.45rem}
      .am-onb-hh .am-onb-chip{width:100%;justify-content:center;text-align:center;padding:9px 6px}
      .am-onb-chip{min-height:48px;border-radius:999px;padding:9px 13px;border:1px solid var(--line);background:var(--paper);color:var(--ink)}
      .am-onb-chip.on{background:var(--primary-btn);color:var(--primary-btn-fg);border-color:var(--primary-btn)}
      .am-onb-group{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:12px 14px;display:grid;gap:.55rem}
      .am-onb-group .am-onb-label{font-weight:750;font-size:13px;color:var(--ink)}
      .am-onb-fold{background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden}
      .am-onb-fold>summary{list-style:none;min-height:52px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:.65rem;cursor:pointer;color:var(--ink);font-size:14px;font-weight:750}
      .am-onb-fold>summary::-webkit-details-marker{display:none}
      .am-onb-fold-copy{display:grid;gap:.12rem;min-width:0}
      .am-onb-fold-title{font-size:14px;font-weight:750;color:var(--ink)}
      .am-onb-fold-meta{font-size:12px;font-weight:600;color:var(--muted)}
      .am-onb-fold-meta.has-count{color:var(--primary)}
      .am-onb-chev{flex:none;width:18px;height:18px;color:var(--muted);transition:transform .18s ease}
      .am-onb-fold[open]>summary .am-onb-chev{transform:rotate(180deg);color:var(--primary)}
      .am-onb-fold-body{padding:0 14px 14px;display:grid;gap:.55rem}
      .am-onb-toggle{width:100%;min-height:48px;display:flex;align-items:center;justify-content:space-between;gap:.6rem;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--ink);text-align:left}
      .am-onb-switch{width:52px;height:30px;border-radius:15px;background:var(--line);position:relative;flex:none}
      .am-onb-switch.on{background:var(--primary-btn)}
      .am-onb-switch i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:var(--card)}
      .am-onb-switch.on i{left:25px}
      .am-onb-auth{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
      .am-onb-signin,.am-onb-guest{min-height:48px}
      .am-onb-guest{background:var(--paper);border:1px solid var(--line);color:var(--ink)}
      .am-onb-store{min-height:48px;width:100%}
      .am-onb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
      .am-guide-dot{width:8px;height:8px;border-radius:4px;background:var(--line);display:inline-block}
      .am-guide-dot.active{width:22px;background:var(--primary)}
      .am-guide-dialog :focus-visible{outline:3px solid var(--primary);outline-offset:2px}
      @media (prefers-reduced-motion:reduce){.am-guide-dialog *{transition:none!important;animation:none!important}}
      .am-guide-dialog[open]{display:grid;gap:.65rem}
      .am-guide-head{display:flex;align-items:center;justify-content:space-between;gap:.75rem}
      .am-guide-count{font-size:.78rem;font-weight:750;color:var(--muted);font-variant-numeric:tabular-nums;letter-spacing:.01em}
      .am-guide-skip{min-height:48px;padding:.2rem .75rem;margin:-.2rem -.35rem -.2rem 0;border:0;border-radius:10px;background:transparent;color:var(--muted);font-size:.84rem;font-weight:750;cursor:pointer}
      .am-guide-skip:hover,.am-guide-skip:focus-visible{color:var(--ink);background:var(--paper);outline:none}
      .am-guide-art{height:6.5rem;border-radius:14px;background:var(--paper);border:1px solid var(--line);display:grid;place-items:center;padding:.5rem;color:var(--primary)}
      .am-guide-art svg{width:100%;max-width:11rem;height:100%;display:block}
      .am-guide-body{display:grid;gap:.4rem;text-align:left}
      .am-guide-title{margin:0;font-size:1.2rem;font-weight:850;line-height:1.2;color:var(--ink);text-wrap:balance}
      .am-guide-lead{margin:0;font-size:.88rem;line-height:1.4;color:var(--muted)}
      .am-guide-list{margin:.15rem 0 0;padding:0;list-style:none;display:grid;gap:.38rem}
      .am-guide-list li{display:grid;grid-template-columns:1.25rem minmax(0,1fr);gap:.4rem;align-items:start;font-size:.82rem;line-height:1.38;color:var(--ink)}
      .am-guide-step-badge{width:1.25rem;height:1.25rem;border-radius:50%;background:var(--mint);color:var(--on-mint);font-size:.7rem;font-weight:800;display:grid;place-content:center;font-variant-numeric:tabular-nums;margin-top:.04rem}
      .am-guide-dots{display:flex;align-items:center;justify-content:center;gap:.38rem;margin:0}
      .am-guide-dot{width:8px;height:8px;min-width:8px;min-height:8px;padding:0;border:0;border-radius:999px;background:var(--line);cursor:pointer;transition:width .18s ease,background-color .18s ease;position:relative}
      .am-guide-dot::after{content:"";position:absolute;inset:-18px -10px}
      .am-guide-dot.active{width:24px;background:var(--primary)}
      .am-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:.6rem;margin-top:0}
      .am-guide-foot button{min-height:48px!important;padding:.5rem 1.1rem!important;font-size:.9rem!important}
      .am-guide-foot .add-btn{flex:1;justify-content:center}
      .am-guide-foot .list-btn{flex:0 0 auto}
      @media(prefers-reduced-motion:reduce){.am-guide-dot{transition:none!important}}
      .am-nudge-block{display:grid;gap:.55rem;padding:.15rem 0 .35rem}
      .am-nudge-block + .am-nudge-block{border-top:1px solid var(--line);padding-top:.85rem;margin-top:.35rem}
      .am-nudge-row{display:flex;align-items:center;justify-content:space-between;gap:.75rem}
      .am-nudge-fields{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
      .am-nudge-fields label{display:grid;gap:.22rem;font-size:.74rem;font-weight:650;color:var(--muted)}
      .am-nudge-fields select,.am-nudge-fields input[type=time]{min-height:48px;padding:.4rem .55rem;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font:650 .88rem inherit}
      .am-nudge-note{margin:0;font-size:.78rem;color:var(--muted);line-height:1.4}
      #amNotifyPromptDialog .am-nudge-actions{display:flex;flex-direction:column;gap:.5rem;margin-top:.85rem}
      #amNotifyPromptDialog .am-nudge-actions button{width:100%;min-height:48px}
    `,
  });
  document.head.append(style);
  function syncChromeVars() {
    const hdr = document.querySelector("header");
    const tabs = document.getElementById("tabs");
    const dock = document.getElementById("amBottomDock");
    if (hdr) document.documentElement.style.setProperty("--am-header-h", `${Math.ceil(hdr.getBoundingClientRect().height)}px`);
    if (tabs) document.documentElement.style.setProperty("--am-tabs-h", `${Math.ceil(tabs.getBoundingClientRect().height)}px`);
    const dockH = dock && !dock.hidden && !document.body.classList.contains("am-keyboard-open")
      ? Math.ceil(dock.getBoundingClientRect().height)
      : 0;
    document.documentElement.style.setProperty("--am-dock-h", `${dockH}px`);
  }
  {
    ensureBottomDock();
    syncChromeVars();
    if (typeof ResizeObserver === "function") {
      let chromeRaf = 0;
      const scheduleChromeVars = () => {
        if (chromeRaf) return;
        chromeRaf = requestAnimationFrame(() => {
          chromeRaf = 0;
          syncChromeVars();
        });
      };
      const ro = new ResizeObserver(scheduleChromeVars);
      const hdr = document.querySelector("header");
      const tabs = document.getElementById("tabs");
      const dock = document.getElementById("amBottomDock");
      if (hdr) ro.observe(hdr);
      if (tabs) ro.observe(tabs);
      if (dock) ro.observe(dock);
    }
    window.addEventListener("resize", syncChromeVars, { passive: true });
  }
  document.body.classList.add("am-compact");

  // ---------- LIVE UK PRICE LOOKUP HELPERS (OPEN PRICES, OFFLINE-SAFE) ----------
  const liveCodePriceCache = new Map();
  const liveQueryPriceCache = new Map();
  const LIVE_PRICE_TTL_MS = 10 * 60 * 1000;
  let productLiveSeq = 0;

  function shortUkDate(iso) {
    const s = String(iso || "").trim();
    if (!s) return "";
    const dt = new Date(`${s}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return s;
    return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
  }

  function formatLiveSource(info) {
    if (!info) return "";
    const parts = [info.store || "UK shop"];
    const d = shortUkDate(info.date);
    if (d) parts.push(d);
    if (info.discounted) parts.push("promo");
    return parts.join(" · ");
  }

  async function fetchLivePriceForCode(code, shopId = activeStoreId()) {
    const clean = String(code || "").replace(/\D/g, "");
    if (clean.length < 6 || !navigator.onLine) return null;
    const key = `${clean}|${shopId}`;
    const hit = liveCodePriceCache.get(key);
    if (hit && Date.now() - hit.savedAt < LIVE_PRICE_TTL_MS) return hit.data;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`/off-price/${encodeURIComponent(clean)}?store=${encodeURIComponent(shopId)}`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data && data.found) {
          liveCodePriceCache.set(key, { savedAt: Date.now(), data });
          return data;
        }
        liveCodePriceCache.set(key, { savedAt: Date.now(), data: null });
        return null;
      }
      if (res.status === 404) {
        const direct = await fetch(`https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product_code=${encodeURIComponent(clean)}&size=10&order_by=-date`);
        if (direct.ok) {
          const j = await direct.json();
          const items = (j.items || []).filter((r) => Number(r.price) > 0);
          if (items.length) {
            const pricesSorted = items.map((r) => Number(r.price)).sort((a, b) => a - b);
            const first = items[0];
            const data = {
              code: clean,
              found: true,
              latestPrice: Math.round(Number(first.price) * 100) / 100,
              medianPrice: Math.round(pricesSorted[Math.floor(pricesSorted.length / 2)] * 100) / 100,
              store: first.location?.osm_brand || first.location?.osm_name || "UK shop",
              date: String(first.date || "").slice(0, 10),
              discounted: Boolean(first.price_is_discounted),
              reports: items.length,
              entries: items.slice(0, 5).map((r) => ({
                price: Math.round(Number(r.price) * 100) / 100,
                store: r.location?.osm_brand || r.location?.osm_name || "UK shop",
                date: String(r.date || "").slice(0, 10),
                discounted: Boolean(r.price_is_discounted),
                productName: r.product?.product_name || r.product_name || "",
              })),
            };
            liveCodePriceCache.set(key, { savedAt: Date.now(), data });
            return data;
          }
        }
      }
    } catch {}
    return null;
  }

  let clientUkPriceIndex = { loadedAt: 0, promise: null, rows: [] };
  async function ensureClientUkPriceIndex() {
    if (clientUkPriceIndex.rows.length && Date.now() - clientUkPriceIndex.loadedAt < LIVE_PRICE_TTL_MS) {
      return clientUkPriceIndex.rows;
    }
    if (clientUkPriceIndex.promise) return clientUkPriceIndex.promise;
    clientUkPriceIndex.promise = (async () => {
      try {
        const base = "https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&size=100&order_by=-date";
        const pages = await Promise.allSettled([1, 2, 3, 4, 5].map((p) =>
          fetch(`${base}&page=${p}`).then((r) => (r.ok ? r.json() : null))
        ));
        const rows = [];
        for (const res of pages) {
          if (res.status !== "fulfilled" || !Array.isArray(res.value?.items)) continue;
          for (const r of res.value.items) {
            const p = Number(r?.price);
            if (!(p > 0 && p < 500)) continue;
            const prod = r.product && typeof r.product === "object" ? r.product : {};
            const loc = r.location && typeof r.location === "object" ? r.location : {};
            const code = String(r.product_code || prod.code || "").replace(/\D/g, "");
            const name = String(prod.product_name || r.product_name || "").trim();
            if (!name && !code) continue;
            const qty = prod.product_quantity ? `${prod.product_quantity}${prod.product_quantity_unit || ""}`.trim() : "";
            rows.push({
              code,
              name: name || `Product ${code}`,
              quantity: qty,
              price: Math.round(p * 100) / 100,
              store: String(loc.osm_brand || loc.osm_name || "").trim() || "UK shop",
              date: String(r.date || "").slice(0, 10),
              discounted: Boolean(r.price_is_discounted),
              categories: Array.isArray(prod.categories_tags) ? prod.categories_tags : [],
            });
          }
        }
        if (rows.length) {
          clientUkPriceIndex.rows = rows;
          clientUkPriceIndex.loadedAt = Date.now();
        }
      } catch {}
      return clientUkPriceIndex.rows;
    })().finally(() => {
      clientUkPriceIndex.promise = null;
    });
    return clientUkPriceIndex.promise;
  }

  async function fetchLivePrices({ codes = [], query = "", shopId = activeStoreId() } = {}) {
    if (!navigator.onLine) return { prices: {}, matches: [], summary: null };
    const cleanCodes = [...new Set(codes.map((c) => String(c || "").replace(/\D/g, "")).filter((c) => c.length >= 6))].slice(0, 35);
    const cleanQ = String(query || "").trim();
    if (!cleanCodes.length && cleanQ.length < 2) return { prices: {}, matches: [], summary: null };
    const cacheKey = `${shopId}|${cleanQ.toLowerCase()}|${cleanCodes.join(",")}`;
    const cached = liveQueryPriceCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < LIVE_PRICE_TTL_MS) return cached.data;
    try {
      const params = new URLSearchParams();
      if (shopId) params.set("store", shopId);
      if (cleanCodes.length) params.set("codes", cleanCodes.join(","));
      if (cleanQ.length >= 2) params.set("q", cleanQ);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 11000);
      const res = await fetch(`/off-prices?${params.toString()}`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const normalized = {
          prices: data.prices && typeof data.prices === "object" ? data.prices : {},
          matches: Array.isArray(data.matches) ? data.matches : [],
          summary: data.summary || null,
        };
        for (const [c, p] of Object.entries(normalized.prices)) {
          liveCodePriceCache.set(`${c}|${shopId}`, { savedAt: Date.now(), data: p });
        }
        liveQueryPriceCache.set(cacheKey, { savedAt: Date.now(), data: normalized });
        return normalized;
      }
      // Direct Open Prices fallback for Android APK / static hosting (no /off-prices backend)
      const prices = {};
      let matches = [];
      let summary = null;
      if (cleanCodes.length) {
        const direct = await fetch(`https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product_code__in=${cleanCodes.join(",")}&size=60&order_by=-date`);
        if (direct.ok) {
          const j = await direct.json();
          for (const r of j.items || []) {
            const c = String(r.product_code || "").replace(/\D/g, "");
            const p = Number(r.price);
            if (!c || !(p > 0) || prices[c]) continue;
            prices[c] = {
              code: c,
              found: true,
              latestPrice: Math.round(p * 100) / 100,
              medianPrice: Math.round(p * 100) / 100,
              store: r.location?.osm_brand || r.location?.osm_name || "UK shop",
              date: String(r.date || "").slice(0, 10),
              discounted: Boolean(r.price_is_discounted),
              reports: 1,
            };
          }
        }
      }
      if (cleanQ.length >= 2) {
        const tokens = cleanQ.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
        const rows = await ensureClientUkPriceIndex();
        const storeName = activeStoreName(shopId).toLowerCase();
        const tokForms = (t) => t.length > 4 && t.endsWith("es") ? [t, t.slice(0, -2), t.slice(0, -1)]
          : t.length > 3 && t.endsWith("s") ? [t, t.slice(0, -1)] : [t];
        const scored = [];
        for (const row of rows) {
          const hay = `${row.name} ${row.categories.join(" ")}`.toLowerCase();
          if (!tokens.every((t) => tokForms(t).some((f) => hay.includes(f)))) continue;
          let sc = tokens.filter((t) => tokForms(t).some((f) => row.name.toLowerCase().includes(f))).length * 40;
          if (row.store.toLowerCase().includes(storeName)) sc += 35;
          if (sc > 0) scored.push({ row, sc });
        }
        scored.sort((a, b) => b.sc - a.sc || String(b.row.date).localeCompare(String(a.row.date)));
        const dedup = new Set();
        for (const { row } of scored) {
          const k = `${row.code || row.name.toLowerCase()}|${row.store.toLowerCase()}`;
          if (dedup.has(k)) continue;
          dedup.add(k);
          matches.push(row);
          if (matches.length >= 12) break;
        }
        if (matches.length) {
          const s = matches.map((m) => m.price).sort((a, b) => a - b);
          summary = {
            count: matches.length,
            medianPrice: s[Math.floor(s.length / 2)],
            minPrice: s[0],
            maxPrice: s[s.length - 1],
          };
        }
      }
      const fallbackResult = { prices, matches, summary };
      if (Object.keys(prices).length || matches.length) {
        liveQueryPriceCache.set(cacheKey, { savedAt: Date.now(), data: fallbackResult });
      }
      return fallbackResult;
    } catch {}
    return { prices: {}, matches: [], summary: null };
  }

  // ---------- 1. LIVE CAMERA BARCODE SCANNER ----------
  const barcodeDialog = make("dialog", { id: "liveBarcodeDialog", className: "am-dialog am-barcode-dialog" });
  barcodeDialog.setAttribute("aria-labelledby", "barcodeDialogTitle");
  const barcodeVideo = make("video", { playsInline: true, muted: true, autoplay: true });
  const barcodeStatus = make("p", { className: "catalog-status", textContent: "Starting camera…" });
  const barcodeManualInput = make("input", { type: "text", inputMode: "numeric", placeholder: "Or type barcode (EAN / UPC)", ariaLabel: "Barcode number" });
  const barcodeResultBox = make("div", { id: "barcodeResultBox" });
  const barcodeTorchBtn = btn("Torch", toggleBarcodeTorch, "list-btn");
  barcodeTorchBtn.hidden = true;
  let barcodeStream = null;
  let barcodeLoopTimer = null;
  let barcodeReader = null;
  let barcodeActive = false;
  let barcodeTorchOn = false;

  barcodeManualInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const code = barcodeManualInput.value.trim();
      if (code) { primeScanAudio(); handleScannedBarcode(code); }
    }
  });
  const barcodeRestartBtn = btn("Restart camera", () => restartBarcodeCamera(true), "list-btn");
  let barcodeRecoveryAttempts = 0;
  let barcodeRecoverTimer = null;
  let barcodeRestarting = false;
  barcodeDialog.append(
    make("h3", { id: "barcodeDialogTitle", textContent: "Scan barcode" }),
    barcodeStatus,
    make("div", { className: "am-video-wrap" }, barcodeVideo, make("div", { className: "am-reticle" })),
    make("div", { className: "am-barcode-actions" },
      barcodeTorchBtn,
      barcodeRestartBtn,
      btn("Close", closeBarcodeScanner, "list-btn")
    ),
    make("div", { className: "am-barcode-divider", textContent: "Or enter barcode" }),
    make("div", { className: "am-barcode-manual" },
      barcodeManualInput,
      btn("Look up", () => {
        const code = barcodeManualInput.value.trim();
        if (code) { primeScanAudio(); handleScannedBarcode(code); }
      }, "add-btn")
    ),
    barcodeResultBox
  );
  document.body.append(barcodeDialog);

  function stopBarcodeStream() {
    barcodeActive = false;
    clearTimeout(barcodeLoopTimer);
    barcodeLoopTimer = null;
    clearTimeout(barcodeRecoverTimer);
    barcodeRecoverTimer = null;
    try { barcodeReader?.reset?.(); } catch {}
    if (barcodeStream) {
      for (const track of barcodeStream.getTracks()) track.stop();
      barcodeStream = null;
    }
    barcodeVideo.srcObject = null;
    barcodeTorchOn = false;
    barcodeTorchBtn.hidden = true;
    barcodeTorchBtn.textContent = "Torch";
  }

  function closeBarcodeScanner() {
    stopBarcodeStream();
    barcodeRecoveryAttempts = 0;
    if (barcodeDialog.open) barcodeDialog.close();
    syncKeepAwake();
  }
  barcodeDialog.addEventListener("close", stopBarcodeStream);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && barcodeDialog.open && !barcodeRestarting) {
      const track = barcodeStream?.getVideoTracks?.()[0];
      if (!track || track.readyState !== "live") {
        attemptBarcodeRecovery("track_ended");
      }
    }
  });

  async function toggleBarcodeTorch() {
    const track = barcodeStream?.getVideoTracks?.()[0];
    if (!track?.applyConstraints) return;
    try {
      barcodeTorchOn = !barcodeTorchOn;
      await track.applyConstraints({ advanced: [{ torch: barcodeTorchOn }] });
      barcodeTorchBtn.textContent = barcodeTorchOn ? "Torch on" : "Torch";
    } catch {
      barcodeTorchOn = false;
      barcodeStatus.textContent = "Torch is not supported on this camera.";
    }
  }

  async function lookupBarcodeProduct(rawCode) {
    const code = String(rawCode || "").replace(/\s+/g, "");
    if (!code) return null;
    if (store?.barcodes && (!store.barcodes["5900852035500"] || (typeof store.barcodes["5900852035500"] === "object" && !store.barcodes["5900852035500"]._estPrice))) {
      store.barcodes["5900852035500"] = {
        ...(typeof store.barcodes["5900852035500"] === "object" ? store.barcodes["5900852035500"] : {}),
        name: "Cow & Gate First Infant Milk",
        brand: "Cow & Gate",
        quantity: "Medium",
        aisleId: "baby",
        _estPrice: 11,
      };
    }
    const cached = store.barcodes[code];
    if (cached && typeof cached === "object" && cached.name) {
      return { ...cached, code, fromCache: true };
    }
    if (typeof cached === "string" && cached.trim()) {
      return { code, name: cached.trim(), brand: "", quantity: "", fromCache: true };
    }
    const localProd = window.ProductCatalog?.findByCode?.(code);
    if (localProd?.product_name) {
      return { code: localProd.code, name: localProd.product_name, brand: localProd.brands || "",
        quantity: localProd.quantity || "", categories: localProd.categories_tags || [],
        ...(typeof localProd._estPrice === "number" ? { _estPrice: localProd._estPrice } : {}),
        aisleId: localProd.aisleId || "", source: "scanned-catalog", fromCache: true };
    }
    const endpoints = [
      `/off-product/${encodeURIComponent(code)}`,
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,quantity,categories_tags,image_front_small_url`,
    ];
    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 7000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(t);
        if (!res.ok) continue;
        const body = await res.json();
        const p = body.product;
        if (p && p.product_name) {
          const brand = String(p.brands || "").split(",")[0].trim();
          const name = [brand, p.product_name].filter(Boolean).join(" ").trim();
          const record = {
            code,
            name,
            brand,
            quantity: p.quantity || "",
            categories: Array.isArray(p.categories_tags) ? p.categories_tags : [],
            image: p.image_front_small_url || "",
            source: "openfoodfacts",
          };
          store.barcodes[code] = record;
          saveStore();
          return { ...record, fromCache: false };
        }
      } catch {}
    }
    return null;
  }

  function listItemsForBarcodeMatch() {
    const done = doneSet();
    const out = [];
    for (const sec of sections()) {
      for (const it of sec.items || []) {
        const key = itemKey(sec.id, it.name);
        out.push({
          key,
          sec,
          it,
          name: it.name,
          qty: it.qty || 1,
          unit: it.unit || "each",
          productCode: it.productCode || "",
          aisleId: sec.id,
          aisleTitle: sec.title,
          done: done.has(key),
        });
      }
    }
    return out;
  }

  function rememberBarcodeLink(code, itemName) {
    if (!canSaveAndShare()) return;
    const clean = String(code || "").replace(/\s+/g, "");
    const nm = String(itemName || "").trim();
    if (!clean || !nm) return;
    store.barcodeItemLinks = store.barcodeItemLinks && typeof store.barcodeItemLinks === "object" ? store.barcodeItemLinks : {};
    store.barcodeItemLinks[clean] = window.ShoppingCore?.normalizeForBarcodeMatch
      ? window.ShoppingCore.normalizeForBarcodeMatch(nm).clean || nm.toLowerCase()
      : nm.toLowerCase();
    saveStore();
  }
  window._amRememberBarcodeLink = rememberBarcodeLink;

  function tickMatchedItemWithUndo(entry, code, { onAfter, fromScan=false } = {}) {
    if (!entry?.sec || !entry?.it) return false;
    const list = activeList();
    const key = itemKey(entry.sec.id, entry.it.name);
    if (doneSet().has(key)) {
      toast(`“${entry.it.name}” is already ticked off.`);
      onAfter?.(false);
      return false;
    }
    const performTick = () => {
      const wasCode = entry.it.productCode || "";
      if (code) {
        entry.it.productCode = String(code).replace(/\s+/g, "");
        rememberBarcodeLink(code, entry.it.name);
      }
      doneSet().add(key);
      store.usage = store.usage || {};
      const norm = ShoppingCore.normalizeName(entry.it.name);
      const u = store.usage[norm] || { count: 0 };
      store.usage[norm] = { name: entry.it.name, aisleId: entry.sec.id, count: u.count + 1 };
      persistDone();
      redrawAll();
      if (!fromScan) {
        try { navigator.vibrate?.([18, 25, 22]); } catch {}
        toast(`Ticked off ${entry.it.name}`, () => {
          if (activeList() !== list) return;
          doneSet().delete(key);
          entry.it.productCode = wasCode;
          persistDone();
          redrawAll();
        });
      }
      onAfter?.(true);
    };

    if ((entry.it.qty || 1) > 1) {
      showConfirm(
        `Have you got all ${entry.it.qty}?`,
        `Mark “${entry.it.name}” (×${entry.it.qty}) as in the trolley?`,
        `Yes, got all ${entry.it.qty}`,
        performTick,
        false,
        "Cancel",
        () => onAfter?.(false)
      );
      return true;
    }
    performTick();
    return true;
  }
  window._amTickMatchedItemWithUndo = tickMatchedItemWithUndo;

  function finishScanTickFeedback(entry, code, found, wasCode) {
    const tickName = entry.it?.name || entry.name;
    playScanSound("success");
    enqueueScanOutcome(code, found, tickName, entry.sec?.id||entry.aisleId||"");
    toast(`✓ In the trolley — ${tickName}`, () => {
      if (!entry?.it || !entry?.sec) return;
      doneSet().delete(itemKey(entry.sec.id, entry.it.name));
      entry.it.productCode = wasCode;
      persistDone();
      redrawAll();
    });
  }

  function tickScannedItem(entry, code, found) {
    const wasCode = entry.it?.productCode || "";
    tickMatchedItemWithUndo(entry, code, {
      fromScan: true,
      onAfter: (ticked) => {
        if (!ticked) return;
        finishScanTickFeedback(entry, code, found, wasCode);
      },
    });
  }

  function substitutionCandidate(matchRes, found) {
    if (!found || matchRes.status !== "ambiguous") return null;
    const unticked = (matchRes.candidates || []).filter((c) => !c.done);
    if (!unticked.length) return null;
    const top = unticked[0];
    const second = unticked[1];
    const listName = top.it?.name || top.name;
    if (typeof ShoppingCore !== "undefined" && ShoppingCore.barcodeNamesEqual?.(found.name, listName, found.brand || "")) return null;
    if (typeof ShoppingCore !== "undefined" && ShoppingCore.isGenericStapleBarcodeMatch?.(found.name, listName, found.brand || "")) return null;
    if (!(top.score >= 0.62)) return null;
    const close = unticked.filter((c) => (top.score - (c.score || 0)) < 0.10);
    if (close.length !== 1) return null;
    if (second && (top.score - second.score) < 0.10) return null;
    return top;
  }

  function applySubstitution(cand, found, cleanCode, livePrice) {
    const it = cand.it;
    const original = JSON.parse(JSON.stringify(it));
    const oldKey = itemKey(cand.sec.id, it.name);
    const listItem = it.name;
    const scannedItem = found.name;
    it.name = scannedItem;
    it.productCode = cleanCode;
    if (livePrice?.found) it.price = livePrice.latestPrice;
    else if (typeof found.price === "number") it.price = found.price;
    else delete it.price;
    const subNote = `Substituted for ${listItem}`;
    it.note = original.note && !String(original.note).includes(subNote)
      ? `${subNote} · ${original.note}`
      : subNote;
    doneSet().delete(oldKey);
    doneSet().add(itemKey(cand.sec.id, it.name));
    rememberBarcodeLink(cleanCode, scannedItem);
    persistDone();
    redrawAll();
    playScanSound("new");
    enqueueScanOutcome(cleanCode, found, scannedItem, cand.sec?.id||"");
    toast(`🔁 Swapped — ${scannedItem} (was ${listItem})`, () => {
      Object.keys(it).forEach((k) => { if (!(k in original)) delete it[k]; });
      Object.assign(it, original);
      doneSet().delete(itemKey(cand.sec.id, scannedItem));
      persistDone();
      redrawAll();
    });
  }

  function offerSubstitution(cand, found, cleanCode, livePrice, sid) {
    const listItem = cand.it?.name || cand.name;
    const scannedItem = found.name;
    showConfirm(
      `Swap ${listItem} for ${scannedItem}?`,
      `Swap ${listItem} for ${scannedItem}?`,
      "Swap",
      () => {
        showConfirm(
          "Are you sure?",
          `${listItem} will be replaced by ${scannedItem}.`,
          "Yes, replace it",
          () => { closeBarcodeScanner(); applySubstitution(cand, found, cleanCode, livePrice); },
          false,
          "Cancel",
          () => renderBarcodeAddNew(cleanCode, found, livePrice, sid)
        );
      },
      false,
      "No thanks",
      () => renderBarcodeAddNew(cleanCode, found, livePrice, sid)
    );
  }

  async function handleScannedBarcode(code) {
    barcodeActive = false;
    const cleanCode = String(code || "").replace(/\s+/g, "");
    const now=Date.now();
    if(cleanCode&&cleanCode===_amLastScan.code&&
       now-_amLastScan.at<2000)return; // same physical scan
    _amLastScan.code=cleanCode;_amLastScan.at=now;
    if (!cleanCode) {
      barcodeStatus.textContent = "Could not read that barcode. Type the barcode below.";
      return;
    }
    native.buzz?.();
    window.AisleAnalytics?.track?.("first_barcode_scan");
    barcodeStatus.textContent = `Scanned ${cleanCode}. Matching against your list…`;
    barcodeResultBox.replaceChildren();
    const sid = activeStoreId();
    const [found, livePrice] = await Promise.all([
      lookupBarcodeProduct(cleanCode),
      fetchLivePriceForCode(cleanCode, sid),
    ]);

    const matchRes = window.ShoppingCore?.matchBarcodeToList
      ? window.ShoppingCore.matchBarcodeToList({
          code: cleanCode,
          name: found?.name || "",
          brand: found?.brand || "",
          quantity: found?.quantity || "",
          categories: found?.categories || [],
          items: listItemsForBarcodeMatch(),
          barcodeLinks: store.barcodeItemLinks,
        })
      : { status: "none", match: null, candidates: [], alreadyDone: false };

    if (matchRes.status === "confident" && matchRes.match) {
      if (matchRes.alreadyDone) {
        const showAlreadyDonePanel = () => {
          barcodeStatus.textContent = `“${matchRes.match.name}” is already ticked off on this list.`;
          barcodeResultBox.replaceChildren(
            make("div", { className: "add-panel", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
              make("strong", { textContent: matchRes.match.name }),
              make("p", { className: "catalog-status", textContent: "Already in your trolley." }),
              make("div", { className: "am-actions" },
                btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
                btn("Done", closeBarcodeScanner, "add-btn")
              )
            )
          );
        };
        void showAlreadyDonePanel;
        const it=matchRes.match.it; const prevQty=it.qty||1;
        showConfirm(
          `Add another ${it.name}?`,
          `“${it.name}” is already ticked. Add another, or just confirming this scan?`,
          "Add another",
          () => {
            it.qty=prevQty+1; persistDone(); redrawAll();
            playScanSound("alert");
            enqueueScanOutcome(cleanCode, found, it.name, matchRes.match.sec?.id||matchRes.match.aisleId||"");
            toast(`Added another ${it.name}. Now ×${it.qty}.`,
              ()=>{it.qty=prevQty;persistDone();redrawAll();});
          },
          false,
          "Just confirming"
        );
        return;
      }
      closeBarcodeScanner();
      tickScannedItem(matchRes.match, cleanCode, found);
      return;
    }

    if (matchRes.status === "ambiguous" && matchRes.candidates.length) {
      const swapCand = substitutionCandidate(matchRes, found);
      if (swapCand) {
        offerSubstitution(swapCand, found, cleanCode, livePrice, sid);
        return;
      }
      barcodeStatus.textContent = `${found?.name ? `Scanned “${found.name}”. ` : ""}Which item on your list is this?`;
      const showAddNew = () => renderBarcodeAddNew(cleanCode, found, livePrice, sid);
      barcodeResultBox.replaceChildren(
        make("div", { className: "add-panel", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
          make("div", { className: "am-list-pick-rows", style: "margin:.15rem 0 .5rem" },
            ...matchRes.candidates.map((cand) =>
              make("button", {
                type: "button",
                className: "am-list-pick-row",
                onclick: () => {
                  rememberBarcodeLink(cleanCode, cand.name);
                  closeBarcodeScanner();
                  tickScannedItem(cand, cleanCode, found);
                },
              },
                make("span", {},
                  make("strong", { textContent: cand.name + (cand.qty > 1 ? ` ×${cand.qty}` : "") }),
                  make("small", { textContent: cand.aisleTitle || "" })
                ),
                make("span", { textContent: "Tick" })
              )
            )
          ),
          make("div", { className: "am-actions" },
            btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
            btn("Add as new", showAddNew, "list-btn")
          )
        )
      );
      return;
    }

    renderBarcodeAddNew(cleanCode, found, livePrice, sid);
  }

  function renderBarcodeAddNew(code, found, livePrice, sid) {
    if (found) {
      const resolved = found.aisleId && getStoreAisles(sid).some((a) => a.id === found.aisleId)
        ? { aisleId: found.aisleId, verified: Boolean(found.source === "manual" || isAisleVerified(found.name, sid)) }
        : resolveAisle(found.name, found.categories || [], sid);
      barcodeStatus.textContent = `Add ${found.name} to your list?`;
      const est = estimatePrice({ name: found.name, aisleId: resolved.aisleId, quantity: found.quantity, _estPrice: found._estPrice });
      const priceText = livePrice?.found
        ? `Live price: £${livePrice.latestPrice.toFixed(2)} · ${formatLiveSource(livePrice)}`
        : `Estimated UK price: ~£${est.unit.toFixed(2)}`;
      barcodeResultBox.replaceChildren(
        make("div", { className: "add-panel", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
          make("strong", { textContent: found.name }),
          make("p", {
            className: "catalog-status",
            textContent: `${found.quantity ? found.quantity + " · " : ""}Aisle: ${aisleTitleFor(resolved.aisleId, sid)} (${resolved.verified ? "Verified" : "Est."})`,
          }),
          make("p", {
            className: `catalog-status${livePrice?.found ? " am-live-price" : ""}`,
            style: "margin-top:.15rem",
            textContent: priceText,
          }),
          make("div", { className: "am-actions" },
            btn("No thanks", closeBarcodeScanner, "list-btn"),
            btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
            btn("Add & tick off", () => {
              addSmartItems([{
                name: found.name,
                qty: 1,
                unit: "each",
                productCode: code,
                aisleId: resolved.aisleId,
                verified: resolved.verified,
                note: found.quantity || "",
                ...(livePrice?.found ? { price: livePrice.latestPrice } : {}),
              }]);
              rememberBarcodeLink(code, found.name);
              const list = activeList();
              const norm = ShoppingCore.normalizeName(found.name);
              let added = null, addedSec = null;
              for (const sec of list.sections || []) {
                const hit = (sec.items || []).find((it) => ShoppingCore.normalizeName(it.name) === norm);
                if (hit) { added = hit; addedSec = sec; break; }
              }
              if (added && addedSec) doneSet().add(itemKey(addedSec.id, added.name));
              persistDone();
              redrawAll();
              playScanSound("new");
              enqueueScanOutcome(code, found, found.name, resolved.aisleId);
              closeBarcodeScanner();
              toast(`✨ New one! Added & ticked — ${found.name}`, () => {
                if (!added || !addedSec) return;
                addedSec.items = (addedSec.items || []).filter((it) => it !== added);
                doneSet().delete(itemKey(addedSec.id, added.name));
                persistDone();
                redrawAll();
              });
            }, "add-btn")
          )
        )
      );
      return;
    }
    playScanSound("alert");
    barcodeStatus.textContent = "Tell us what this is";
    const nameInput = make("input", { type: "text", placeholder: "Product name", ariaLabel: "Product name" });
    const brandInput = make("input", { type: "text", placeholder: "Brand (optional)", ariaLabel: "Brand" });
    const sizeInput = make("input", { type: "text", placeholder: "Size / weight (optional, e.g. 500g)", ariaLabel: "Size" });
    const aisleSel = make("select", { ariaLabel: "Category / Aisle" }, ...getStoreAisles(sid).map((a) => new Option(a.title, a.id)));
    barcodeResultBox.replaceChildren(
      make("div", { className: "add-panel am-edit-grid", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
        make("strong", { textContent: "Tell us what this is", style: "font-size:.9rem" }),
        nameInput, brandInput, sizeInput, aisleSel,
        make("p", {
          className: "catalog-note",
          style: "margin:0;font-size:.76rem",
          textContent: canSaveAndShare()
            ? (window.AisleHouseholdSync?.getScanSharingPref?.() !== false
                ? "Adds to your list and anonymously shares product details to help improve AisleAgent."
                : "Saves on your device only (anonymous scan sharing is off in More).")
            : "Adds to your list for this session only.",
        }),
        make("div", { className: "am-actions" },
          btn("Cancel", closeBarcodeScanner, "list-btn"),
          btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
          btn("Save & add", () => {
            const nm = nameInput.value.trim();
            if (!nm) { nameInput.focus(); return; }
            const brand = brandInput.value.trim();
            const allowSave = canSaveAndShare();
            if (allowSave) {
              store.barcodes[code] = { code, name: nm, brand, quantity: sizeInput.value.trim(), aisleId: aisleSel.value, source: "manual" };
              store.aisleOverrides[sid] = store.aisleOverrides[sid] || {};
              store.aisleOverrides[sid][ShoppingCore.normalizeName(nm)] = aisleSel.value;
              rememberBarcodeLink(code, nm);
            }
            enqueueScanOutcome(code, { brand, categories: [aisleSel.value || ""] }, nm, aisleSel.value || "");
            addSmartItems([{ name: nm, qty: 1, unit: "each", productCode: code, aisleId: aisleSel.value, verified: allowSave, note: sizeInput.value.trim() }]);
            const list = activeList();
            const norm = ShoppingCore.normalizeName(nm);
            let added = null, addedSec = null;
            for (const sec of list.sections || []) {
              const hit = (sec.items || []).find((it) => ShoppingCore.normalizeName(it.name) === norm);
              if (hit) { added = hit; addedSec = sec; break; }
            }
            if (added && addedSec) doneSet().add(itemKey(addedSec.id, added.name));
            persistDone();
            redrawAll();
            playScanSound("new");
            closeBarcodeScanner();
            toast(`✨ New one! Added & ticked — ${nm}`, () => {
              if (!added || !addedSec) return;
              addedSec.items = (addedSec.items || []).filter((it) => it !== added);
              doneSet().delete(itemKey(addedSec.id, added.name));
              persistDone();
              redrawAll();
            });
          }, "add-btn")
        )
      )
    );
    nameInput.focus();
  }

  async function startBarcodeLoop() {
    barcodeActive = true;
    barcodeStatus.textContent = "Point camera at a barcode…";
    if ("BarcodeDetector" in window) {
      try {
        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"],
        });
        const tick = async () => {
          if (!barcodeActive || !barcodeStream) return;
          try {
            if (barcodeVideo.readyState >= 2) {
              const hits = await detector.detect(barcodeVideo);
              if (hits?.length && hits[0].rawValue) {
                await handleScannedBarcode(hits[0].rawValue);
                return;
              }
            }
          } catch {}
          barcodeLoopTimer = setTimeout(tick, 220);
        };
        tick();
        return;
      } catch {}
    }
    try {
      if (!window.ZXing) {
        try {
          await new Promise((ok, fail) => {
            document.head.append(make("script", { src: "./ocr/zxing.js", onload: ok, onerror: fail }));
          });
        } catch {
          await new Promise((ok, fail) => {
            document.head.append(make("script", { src: "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js", onload: ok, onerror: fail }));
          });
        }
      }
      barcodeReader = new window.ZXing.BrowserMultiFormatReader();
      barcodeReader.decodeFromVideoElementContinuously(barcodeVideo, (result) => {
        if (barcodeActive && result?.getText) handleScannedBarcode(result.getText());
      });
    } catch {
      window.AisleAnalytics?.track?.("scanner_error", { reason: "decoder_unavailable" });
      barcodeStatus.textContent = "Live camera decoder unavailable. Type the barcode number below.";
    }
  }

  function attemptBarcodeRecovery(reason) {
    if (!barcodeDialog.open || barcodeRestarting) return;
    window.AisleAnalytics?.track?.("scanner_error", { reason: reason || "camera_stopped" });
    if (barcodeRecoveryAttempts >= 1) {
      barcodeStatus.textContent = "Camera stopped. Tap Restart camera or type the barcode below.";
      return;
    }
    barcodeRecoveryAttempts += 1;
    barcodeStatus.textContent = "Camera paused — restarting…";
    clearTimeout(barcodeRecoverTimer);
    barcodeRecoverTimer = setTimeout(() => restartBarcodeCamera(false), 700);
  }

  async function restartBarcodeCamera(isManual) {
    if (!barcodeDialog.open || barcodeRestarting) return;
    if (isManual) barcodeRecoveryAttempts = 0;
    barcodeRestarting = true;
    stopBarcodeStream();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        window.AisleAnalytics?.track?.("scanner_error", { reason: "unavailable" });
        barcodeStatus.textContent = "Live camera is unavailable here. Type the barcode below.";
        return;
      }
      barcodeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!barcodeDialog.open) {
        stopBarcodeStream();
        return;
      }
      barcodeVideo.srcObject = barcodeStream;
      await barcodeVideo.play();
      const track = barcodeStream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => attemptBarcodeRecovery("track_ended"));
        track.addEventListener("mute", () => attemptBarcodeRecovery("track_muted"));
        const caps = track.getCapabilities?.();
        if (caps && caps.torch) barcodeTorchBtn.hidden = false;
      }
      startBarcodeLoop();
    } catch (err) {
      const denied = err?.name === "NotAllowedError";
      window.AisleAnalytics?.track?.("scanner_error", { reason: denied ? "permission_denied" : "unavailable" });
      barcodeStatus.textContent = denied
        ? "Camera permission denied. Allow camera access in settings, or type the barcode below."
        : "Could not open the camera on this device. Type the barcode below.";
    } finally {
      barcodeRestarting = false;
    }
  }

  async function openBarcodeScanner() {
    primeScanAudio();
    barcodeResultBox.replaceChildren();
    barcodeManualInput.value = "";
    barcodeRecoveryAttempts = 0;
    barcodeDialog.showModal();
    syncKeepAwake();
    await restartBarcodeCamera(true);
  }
  window._amOpenBarcodeScanner = () => openBarcodeScanner();

  // Remove the duplicate old "Scan a barcode" button that c.js placed above #manualForm
  for (const b of [...viewList.querySelectorAll("button")]) {
    if (b.textContent.trim() === "Scan a barcode") b.remove();
  }

  // ---------- 2. VOICE SHOPPING-LIST ENTRY ----------
  const MIC_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';
  const STOP_ICON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>';
  const CAMERA_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const BARCODE_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M11 8v8M14 8v8M17 8v8"/></svg>';
  const FOLDER_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>';
  const CHEVRON_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  const voiceDialog = make("dialog", { id: "voiceEntryDialog", className: "am-dialog am-voice-dialog" });
  voiceDialog.setAttribute("aria-labelledby", "voiceEntryTitle");
  const voiceTranscript = make("textarea", {
    placeholder: "Or type items, e.g. chicken, banana, 2 pints milk",
    ariaLabel: "Spoken shopping items",
    style: "min-height:3.5rem",
  });
  const voiceStatus = make("p", { className: "am-voice-hint", textContent: "Say items naturally — they’ll split into separate cards below." });
  const voiceBannerTitle = make("span", { textContent: "Ready to speak" });
  const voiceWaves = make("div", { className: "am-voice-waves fallback", ariaHidden: "true" },
    make("i"), make("i"), make("i"), make("i"), make("i"), make("i"), make("i"), make("i"), make("i")
  );
  const voiceOrb = make("button", {
    type: "button",
    className: "am-voice-orb",
    ariaLabel: "Start recording",
    ariaPressed: "false",
  });
  voiceOrb.innerHTML = MIC_ICON_SVG;
  const voiceOrbLabel = make("span", { className: "am-voice-orb-label", textContent: "Tap to speak" });
  const voiceStage = make("div", { className: "am-voice-stage", role: "status", ariaLive: "polite" },
    make("div", { className: "am-voice-state-row" },
      make("span", { className: "am-rec-dot", ariaHidden: "true" }),
      voiceBannerTitle
    ),
    make("div", { className: "am-voice-orb-wrap" },
      make("span", { className: "am-voice-ring r1", ariaHidden: "true" }),
      make("span", { className: "am-voice-ring r2", ariaHidden: "true" }),
      voiceOrb
    ),
    voiceOrbLabel,
    voiceWaves,
    voiceStatus
  );
  const voiceInterimEl = make("div", { className: "am-voice-interim", hidden: true });
  const voiceReviewBox = make("div", { className: "am-review-list" });
  let speechRec = null;
  let parsedVoiceDraft = [];
  let isVoiceRecording = false;
  let micVizStream = null;
  let micVizCtx = null;
  let micVizRaf = 0;
  let voiceTimerId = 0;
  let voiceStartedAt = 0;

  function formatVoiceTimer(ms) {
    const secs = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function stopVoiceTimer() {
    if (voiceTimerId) {
      clearInterval(voiceTimerId);
      voiceTimerId = 0;
    }
    voiceStartedAt = 0;
  }

  function updateVoiceRecordingTitle() {
    if (!isVoiceRecording) return;
    const elapsed = formatVoiceTimer(Date.now() - voiceStartedAt);
    const foundCount = parsedVoiceDraft.length;
    voiceBannerTitle.textContent = foundCount
      ? `Recording · ${elapsed} · ${foundCount} found`
      : `Recording · ${elapsed}`;
  }

  function startVoiceTimer() {
    stopVoiceTimer();
    voiceStartedAt = Date.now();
    updateVoiceRecordingTitle();
    voiceTimerId = setInterval(updateVoiceRecordingTitle, 500);
  }

  let voiceAddSelectedBtn = null;
  function syncVoiceAddBtn() {
    if (!voiceAddSelectedBtn) return;
    const count = parsedVoiceDraft.filter((i) => !i._skip && i.name).length;
    voiceAddSelectedBtn.textContent = count ? `Add ${count} item${count === 1 ? "" : "s"}` : "Add items";
    voiceAddSelectedBtn.disabled = count === 0;
  }

  let voiceReviewQueued = false;
  function renderVoiceReview() {
    if (voiceReviewBox.contains(document.activeElement)) {
      voiceReviewQueued = true;
      return;
    }
    voiceReviewQueued = false;
    const sid = activeStoreId();
    const defs = getStoreAisles(sid);
    parsedVoiceDraft = ShoppingCore.parseVoiceInput(voiceTranscript.value);
    if (!parsedVoiceDraft.length) {
      voiceReviewBox.replaceChildren(
        voiceTranscript.value.trim()
          ? make("p", { className: "catalog-status", textContent: "No items recognised yet — try separating with commas." })
          : make("span")
      );
      syncVoiceAddBtn();
      return;
    }
    const allChecked = () => parsedVoiceDraft.every((i) => !i._skip);
    const toggleAllBtn = btn("Select none", () => {
      const nextSkip = allChecked();
      parsedVoiceDraft.forEach((i) => { i._skip = nextSkip; });
      voiceReviewBox.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = !nextSkip; });
      toggleAllBtn.textContent = nextSkip ? "Select all" : "Select none";
      syncVoiceAddBtn();
    }, "am-link-btn");

    voiceReviewBox.replaceChildren(
      make("div", { className: "am-review-head" },
        make("span", { textContent: `${parsedVoiceDraft.length} item${parsedVoiceDraft.length === 1 ? "" : "s"} detected` }),
        toggleAllBtn
      ),
      ...parsedVoiceDraft.map((item) => {
        const res = resolveAisle(item.name, [], sid, item.unit);
        item.aisleId = res.aisleId;
        item.verified = res.verified;
        const cb = make("input", { type: "checkbox", checked: true, ariaLabel: `Include ${item.name}` });
        const titleEl = make("strong", { textContent: item.name });
        const badgeEl = make("span", { className: `am-badge ${res.verified ? "verified" : "est"}`, textContent: aisleTitleFor(item.aisleId, sid) });
        const nm = make("input", { className: "nm", type: "text", value: item.name, ariaLabel: "Item name" });
        const qt = make("input", { className: "qt", type: "number", min: 0.1, step: "any", value: item.qty, ariaLabel: "Quantity" });
        const un = make("select", { className: "un", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
        if (!UNITS.includes(item.unit)) un.add(new Option(item.unit, item.unit));
        un.value = item.unit;
        const ai = make("select", { className: "aisle", ariaLabel: "Aisle" }, ...defs.map((a) => new Option(a.title, a.id)));
        ai.value = item.aisleId;
        cb.onchange = () => {
          item._skip = !cb.checked;
          toggleAllBtn.textContent = allChecked() ? "Select none" : "Select all";
          syncVoiceAddBtn();
        };
        nm.oninput = () => { item.name = nm.value.trim(); titleEl.textContent = item.name || "Untitled"; syncVoiceAddBtn(); };
        qt.oninput = () => { item.qty = Number(qt.value) || 1; };
        un.onchange = () => { item.unit = un.value; };
        ai.onchange = () => { item.aisleId = ai.value; badgeEl.textContent = aisleTitleFor(item.aisleId, sid); };
        return make("div", { className: "am-review-row" },
          cb,
          titleEl,
          badgeEl,
          make("div", { className: "am-review-fields" }, nm, qt, un, ai)
        );
      })
    );
    syncVoiceAddBtn();
  }

  const speechSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  function stopMicVisualizer() {
    if (micVizRaf) {
      cancelAnimationFrame(micVizRaf);
      micVizRaf = 0;
    }
    if (micVizStream) {
      micVizStream.getTracks().forEach((t) => t.stop());
      micVizStream = null;
    }
    if (micVizCtx) {
      try { micVizCtx.close(); } catch {}
      micVizCtx = null;
    }
    voiceWaves.classList.add("fallback");
    voiceWaves.querySelectorAll("i").forEach((bar) => { bar.style.transform = ""; });
  }

  async function startMicVisualizer() {
    if (!navigator.mediaDevices?.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isVoiceRecording) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      micVizStream = stream;
      micVizCtx = ctx;
      voiceWaves.classList.remove("fallback");
      const bars = [...voiceWaves.querySelectorAll("i")];
      const tick = () => {
        if (!isVoiceRecording || !micVizCtx) return;
        analyser.getByteFrequencyData(data);
        bars.forEach((bar, idx) => {
          const bin = Math.min(data.length - 1, Math.floor((idx / bars.length) * (data.length - 1)) + 1);
          const val = data[bin] || 0;
          const scale = Math.max(0.22, Math.min(1, 0.22 + (val / 255) * 0.78));
          bar.style.transform = `scaleY(${scale.toFixed(2)})`;
        });
        micVizRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      voiceWaves.classList.add("fallback");
    }
  }

  function setVoiceRecordingUI(recording, titleText, subText) {
    isVoiceRecording = recording;
    voiceStage.classList.toggle("recording", recording);
    voiceOrb.classList.toggle("recording", recording);
    voiceOrb.setAttribute("aria-pressed", String(recording));
    if (recording) {
      voiceOrb.innerHTML = STOP_ICON_SVG;
      voiceOrb.setAttribute("aria-label", "Stop recording");
      voiceOrbLabel.textContent = "Tap to stop";
      startVoiceTimer();
    } else {
      stopVoiceTimer();
      voiceOrb.innerHTML = MIC_ICON_SVG;
      voiceOrb.setAttribute("aria-label", speechSupported ? "Start recording" : "Use keyboard mic");
      voiceOrbLabel.textContent = speechSupported ? "Tap to speak" : "Keyboard mic";
      voiceInterimEl.hidden = true;
      voiceInterimEl.textContent = "";
    }
    if (titleText) voiceBannerTitle.textContent = titleText;
    if (subText) voiceStatus.textContent = subText;
  }

  function detachSpeechRec() {
    const rec = speechRec;
    speechRec = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try { rec.stop(); } catch {}
    }
  }

  function stopListening() {
    detachSpeechRec();
    stopMicVisualizer();
    const count = parsedVoiceDraft.length;
    setVoiceRecordingUI(
      false,
      count ? `Caught ${count} item${count === 1 ? "" : "s"}` : "Ready to speak",
      count ? "Review the items below, then tap Add." : "Tap the microphone and say your items."
    );
  }

  function startListening() {
    if (isVoiceRecording) {
      stopListening();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceRecordingUI(false, "Use keyboard mic", "Tap the box below and press your keyboard microphone icon.");
      voiceTranscript.focus();
      return;
    }
    try {
      detachSpeechRec();
      const basePrefix = voiceTranscript.value.trim();
      const rec = new SR();
      speechRec = rec;
      rec.lang = "en-GB";
      rec.interimResults = true;
      rec.continuous = true;

      setVoiceRecordingUI(
        true,
        "Recording · 0:00",
        "Listening — tap the red stop button anytime to finish."
      );
      startMicVisualizer();

      rec.onresult = (e) => {
        if (speechRec !== rec) return;
        const finalParts = [];
        const interimParts = [];
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          const chunk = String(r[0]?.transcript || "").trim();
          if (!chunk) continue;
          if (r.isFinal) {
            if (finalParts[finalParts.length - 1]?.toLowerCase() !== chunk.toLowerCase()) {
              finalParts.push(chunk);
            }
          } else {
            interimParts.push(chunk);
          }
        }
        const interimText = interimParts.join(" ").trim();
        if (interimText) {
          voiceInterimEl.hidden = false;
          voiceInterimEl.textContent = `“${interimText}”`;
        } else {
          voiceInterimEl.hidden = true;
        }
        const combined = [basePrefix, ...finalParts, interimText].filter(Boolean).join(", ");
        voiceTranscript.value = combined;
        renderVoiceReview();
        updateVoiceRecordingTitle();
      };

      rec.onerror = (e) => {
        if (speechRec !== rec) return;
        detachSpeechRec();
        stopMicVisualizer();
        const msg = e.error === "not-allowed"
          ? "Microphone blocked. Allow mic access or tap the box below to use your keyboard mic."
          : e.error === "no-speech"
            ? "Didn’t catch any words yet — tap the microphone and try again."
            : `Mic stopped (${e.error}). Tap to retry or type below.`;
        setVoiceRecordingUI(false, "Recording paused", msg);
      };

      rec.onend = () => {
        if (speechRec !== rec) return;
        speechRec = null;
        stopMicVisualizer();
        const count = parsedVoiceDraft.length;
        setVoiceRecordingUI(
          false,
          count ? `Caught ${count} item${count === 1 ? "" : "s"}` : "Ready to speak",
          count ? "Check each item below, then tap Add." : "Tap the microphone and list your items."
        );
      };

      rec.start();
    } catch {
      detachSpeechRec();
      stopMicVisualizer();
      setVoiceRecordingUI(false, "Mic unavailable here", "Tap the box below and use your keyboard mic or type.");
    }
  }

  voiceOrb.addEventListener("click", startListening);
  voiceTranscript.addEventListener("input", renderVoiceReview);
  voiceAddSelectedBtn = btn("Add items", () => {
    stopListening();
    const chosen = parsedVoiceDraft.filter((i) => !i._skip && i.name);
    if (!chosen.length) { toast("Nothing selected to add."); return; }
    addSmartItems(chosen.map((i) => ({
      name: i.name, qty: i.qty, unit: i.unit, aisleId: i.aisleId, verified: isAisleVerified(i.name),
      source: { type: "voice", label: "Voice entry", qty: i.qty, unit: i.unit },
    })));
    toast(`Added ${chosen.length} item${chosen.length === 1 ? "" : "s"}`);
    voiceTranscript.value = "";
    voiceReviewBox.replaceChildren();
    voiceDialog.close();
  }, "add-btn");

  voiceDialog.append(
    make("h3", { id: "voiceEntryTitle", textContent: "Add items by voice" }),
    voiceStage,
    voiceInterimEl,
    make("div", { className: "am-voice-edit-head" },
      make("span", { textContent: "Spoken text" }),
      make("div", { className: "am-voice-edit-links" },
        btn("Split", renderVoiceReview, "am-link-btn"),
        btn("Clear", () => {
          stopListening();
          voiceTranscript.value = "";
          setVoiceRecordingUI(false, "Ready to speak", "Say items naturally — they’ll split into separate cards below.");
          renderVoiceReview();
        }, "am-link-btn")
      )
    ),
    voiceTranscript,
    voiceReviewBox,
    make("div", { className: "am-actions" },
      btn("Cancel", () => { stopListening(); voiceDialog.close(); }, "list-btn"),
      voiceAddSelectedBtn
    )
  );
  voiceDialog.addEventListener("close", () => {
    detachSpeechRec();
    stopMicVisualizer();
    setVoiceRecordingUI(false, "Ready to speak", "Say items naturally — they’ll split into separate cards below.");
  });
  document.body.append(voiceDialog);

  function openVoiceEntry() {
    setVoiceRecordingUI(
      false,
      speechSupported ? "Ready to speak" : "Use keyboard mic",
      speechSupported
        ? "Say items like “chicken, banana, 2 pints of milk”."
        : "Tap the box below and use your keyboard mic, or type items separated by commas."
    );
    renderVoiceReview();
    voiceDialog.showModal();
    if (!speechSupported) setTimeout(() => voiceTranscript.focus(), 40);
  }

  // ---------- 2b. PHOTO SOURCE CHOOSER & SINGLE-ITEM PHOTO RECOGNITION ----------
  const photoChoiceDialog = make("dialog", { id: "amPhotoChoiceDialog", className: "am-dialog am-photo-sheet" });
  photoChoiceDialog.setAttribute("aria-labelledby", "amPhotoChoiceTitle");
  const photoTakeIcon = make("span", { className: "am-photo-option-icon", ariaHidden: "true" });
  photoTakeIcon.innerHTML = CAMERA_ICON_SVG;
  const photoPickIcon = make("span", { className: "am-photo-option-icon", ariaHidden: "true" });
  photoPickIcon.innerHTML = FOLDER_ICON_SVG;
  const itemPhotoCameraInput = $("#itemPhotoCameraInput");
  const itemPhotoFileInput = $("#itemPhotoFileInput");

  const itemPhotoDialog = make("dialog", { id: "amItemPhotoDialog", className: "am-dialog am-item-photo-dialog" });
  itemPhotoDialog.setAttribute("aria-labelledby", "amItemPhotoTitle");
  const itemPhotoImg = make("img", { alt: "Captured grocery item" });
  const itemPhotoScrimText = make("span", { textContent: "Checking photo…" });
  const itemPhotoScrim = make("div", { className: "am-item-photo-scrim" },
    make("span", { className: "am-spinner", ariaHidden: "true" }),
    itemPhotoScrimText
  );
  const itemPhotoStatus = make("p", { className: "am-item-photo-status" });
  const itemPhotoGuesses = make("div", { className: "am-item-photo-guesses" });
  const itemPhotoName = make("input", { type: "text", className: "full", placeholder: "Item name, e.g. Heinz baked beans", ariaLabel: "Item name", autocomplete: "off" });
  const itemPhotoQty = make("input", { type: "number", className: "qty", min: "0.1", step: "any", value: "1", ariaLabel: "Quantity" });
  const itemPhotoUnit = make("select", { className: "unit", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
  const itemPhotoAisle = make("select", { className: "full", ariaLabel: "Aisle" });
  const itemPhotoAddBtn = btn("Add to list", () => {
    const cleanName = itemPhotoName.value.trim();
    if (!cleanName) {
      itemPhotoName.focus();
      toast("Enter an item name first.");
      return;
    }
    const qtyVal = Math.max(0.1, Number(itemPhotoQty.value) || 1);
    const aisleId = itemPhotoAisle.value || resolveAisle(cleanName, itemPhotoMeta.categories || [], activeStoreId()).aisleId;
    addSmartItems([{
      name: cleanName,
      qty: qtyVal,
      unit: itemPhotoUnit.value || "each",
      aisleId,
      verified: true,
      productCode: itemPhotoMeta.code || undefined,
      source: { type: "photo", label: "Photo check", qty: qtyVal, unit: itemPhotoUnit.value || "each" },
    }]);
    itemPhotoDialog.close();
    toast(`Added ${cleanName} → ${aisleTitleFor(aisleId)}`);
  }, "add-btn");

  let itemPhotoObjectUrl = "";
  let itemPhotoRunId = 0;
  let itemPhotoMeta = { code: "", categories: [] };
  let itemPhotoCocoModel = null;
  let itemPhotoOcrWorker = null;
  let itemPhotoZxing = null;

  function loadOnceScript(src) {
    if (document.querySelector(`script[src="${src}"]`)) {
      return Promise.resolve();
    }
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => { s.remove(); fail(new Error(src)); };
      document.head.append(s);
    });
  }

  function syncItemPhotoAisles(selectedId) {
    const sid = activeStoreId();
    const defs = getStoreAisles(sid);
    itemPhotoAisle.replaceChildren(...defs.map((a) => new Option(a.title, a.id)));
    itemPhotoAisle.value = defs.some((a) => a.id === selectedId) ? selectedId : (defs[0]?.id || "other");
  }

  function syncItemPhotoAddState() {
    itemPhotoAddBtn.disabled = !itemPhotoName.value.trim();
  }

  itemPhotoName.addEventListener("input", () => {
    syncItemPhotoAddState();
    const val = itemPhotoName.value.trim();
    if (val.length >= 2) {
      const res = resolveAisle(val, itemPhotoMeta.categories || [], activeStoreId());
      if (res.aisleId && itemPhotoAisle.querySelector(`option[value="${res.aisleId}"]`)) {
        itemPhotoAisle.value = res.aisleId;
      }
    }
  });

  function clearItemPhotoUrl() {
    if (itemPhotoObjectUrl) {
      URL.revokeObjectURL(itemPhotoObjectUrl);
      itemPhotoObjectUrl = "";
    }
    itemPhotoImg.removeAttribute("src");
  }

  itemPhotoDialog.addEventListener("close", () => {
    itemPhotoRunId++;
    clearItemPhotoUrl();
  });

  itemPhotoDialog.append(
    make("h3", { id: "amItemPhotoTitle", textContent: "Verify item" }),
    make("div", { className: "am-item-photo-preview" }, itemPhotoImg, itemPhotoScrim),
    itemPhotoStatus,
    itemPhotoGuesses,
    make("div", { className: "am-item-photo-form" },
      itemPhotoName,
      itemPhotoQty,
      itemPhotoUnit,
      itemPhotoAisle
    ),
    make("div", { className: "am-item-photo-actions" },
      btn("Retake", () => { itemPhotoDialog.close(); openPhotoChoice(); }, "list-btn"),
      btn("Cancel", () => itemPhotoDialog.close(), "list-btn"),
      itemPhotoAddBtn
    )
  );
  document.body.append(itemPhotoDialog);

  const ITEM_OBJECT_NAMES = {
    banana: { name: "Bananas", aisleId: "fruit" },
    apple: { name: "Apples", aisleId: "fruit" },
    orange: { name: "Oranges", aisleId: "fruit" },
    broccoli: { name: "Broccoli", aisleId: "fruit" },
    carrot: { name: "Carrots", aisleId: "fruit" },
    pizza: { name: "Pizza", aisleId: "chilled" },
    "hot dog": { name: "Sausages", aisleId: "meat" },
    donut: { name: "Doughnuts", aisleId: "bakery" },
    cake: { name: "Cake", aisleId: "bakery" },
    sandwich: { name: "Sandwich", aisleId: "chilled" },
    "wine glass": { name: "Wine", aisleId: "alcohol" },
    bottle: { name: "Bottle (check label)", aisleId: "drinks" },
    cup: { name: "Yoghurt or drink", aisleId: "dairy" },
    "potted plant": { name: "Fresh herbs", aisleId: "fruit" },
    toothbrush: { name: "Toothbrush", aisleId: "health" },
    book: { name: "Boxed item", aisleId: "cupboard" },
  };

  function cleanOcrProductQuery(rawText) {
    const noise = /\b(ingredients|nutrition|energy|kcal|saturates|protein|carbohydrate|allergen|allergy|advice|storage|store in|cool dry|best before|use by|typical values|per 100g|recycle|recyclable|copyright|ltd|plc|www\.|http|serving|reference intake|contains)\b/i;
    const lines = String(rawText || "")
      .split(/\r?\n/)
      .map((l) => l.replace(/[^A-Za-z0-9'& -]/g, " ").replace(/\s+/g, " ").trim())
      .filter((l) => l.length >= 3 && l.length <= 42 && !noise.test(l) && /[A-Za-z]{3,}/.test(l));
    // Prefer short bold-like product lines near the top of the packet
    const scored = lines.map((line, idx) => {
      const words = line.split(" ").filter((w) => /[A-Za-z]{2,}/.test(w));
      const digitPenalty = (line.match(/\d/g) || []).length * 1.5;
      const lenScore = words.length >= 1 && words.length <= 4 ? 8 : Math.max(0, 6 - words.length);
      return { line, score: lenScore + Math.max(0, 6 - idx) - digitPenalty };
    }).sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map((s) => s.line);
  }

  function applyItemPhotoGuess(guess) {
    itemPhotoName.value = guess.name || "";
    itemPhotoMeta = { code: guess.code || "", categories: guess.categories || [] };
    const sid = activeStoreId();
    const resolved = guess.aisleId
      ? guess.aisleId
      : resolveAisle(guess.name || "", guess.categories || [], sid).aisleId;
    syncItemPhotoAisles(resolved);
    syncItemPhotoAddState();
    itemPhotoGuesses.querySelectorAll(".am-guess-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.guessName === guess.name);
    });
    if (guess.reason) {
      itemPhotoStatus.replaceChildren(
        make("strong", { textContent: guess.reason }),
        " · Edit if needed, then add to your list."
      );
    }
  }

  function renderItemPhotoGuesses(guesses) {
    if (guesses.length <= 1) {
      itemPhotoGuesses.replaceChildren();
      return;
    }
    itemPhotoGuesses.replaceChildren(
      ...guesses.slice(0, 4).map((g) => {
        const b = make("button", {
          type: "button",
          className: `am-guess-btn${itemPhotoName.value === g.name ? " active" : ""}`,
          textContent: g.name,
          onclick: () => applyItemPhotoGuess(g),
        });
        b.dataset.guessName = g.name;
        return b;
      })
    );
  }

  async function identifyItemFromPhoto(file) {
    if (!file) return;
    const runId = ++itemPhotoRunId;
    clearItemPhotoUrl();
    itemPhotoObjectUrl = URL.createObjectURL(file);
    itemPhotoImg.src = itemPhotoObjectUrl;
    itemPhotoName.value = "";
    itemPhotoQty.value = "1";
    itemPhotoUnit.value = "each";
    itemPhotoMeta = { code: "", categories: [] };
    syncItemPhotoAisles("other");
    syncItemPhotoAddState();
    itemPhotoGuesses.replaceChildren();
    itemPhotoScrim.hidden = false;
    itemPhotoScrimText.textContent = "Checking item…";
    itemPhotoStatus.textContent = "Looking for a barcode, label text, or familiar item…";
    if (!itemPhotoDialog.open) itemPhotoDialog.showModal();

    const guesses = [];
    const seenNames = new Set();
    const addGuess = (g) => {
      const clean = String(g?.name || "").trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seenNames.has(key)) return;
      seenNames.add(key);
      guesses.push({ ...g, name: clean });
    };

    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (runId !== itemPhotoRunId) { bitmap.close?.(); return; }
      const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();

      // 1. Check for a barcode in the photo first
      let barcodeCode = "";
      if ("BarcodeDetector" in window) {
        try {
          const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
          const hits = await det.detect(canvas);
          if (hits?.[0]?.rawValue) barcodeCode = hits[0].rawValue.trim();
        } catch {}
      }
      if (!barcodeCode) {
        try {
          if (!window.ZXing) {
            try { await loadOnceScript("./ocr/zxing.js"); }
            catch { await loadOnceScript("https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js"); }
          }
          if (window.ZXing && !itemPhotoZxing) {
            itemPhotoZxing = new window.ZXing.BrowserMultiFormatReader();
          }
          if (itemPhotoZxing) {
            const res = itemPhotoZxing.decodeFromCanvas
              ? await itemPhotoZxing.decodeFromCanvas(canvas)
              : await itemPhotoZxing.decodeFromImageUrl(canvas.toDataURL("image/jpeg", 0.85));
            if (res?.getText) barcodeCode = String(res.getText()).trim();
          }
        } catch {}
      }
      if (runId !== itemPhotoRunId) return;
      if (barcodeCode) {
        itemPhotoScrimText.textContent = "Looking up barcode…";
        const product = await lookupBarcodeProduct(barcodeCode);
        if (runId !== itemPhotoRunId) return;
        if (product?.name) {
          addGuess({
            name: product.name,
            code: barcodeCode,
            categories: product.categories || [],
            reason: "Barcode match",
          });
          applyItemPhotoGuess(guesses[0]);
          renderItemPhotoGuesses(guesses);
          itemPhotoScrim.hidden = true;
          return;
        }
      }

      // 2. Run on-device visual object recognition for fruit, veg, packets & bottles
      itemPhotoScrimText.textContent = "Spotting the item…";
      const visualTask = (async () => {
        try {
          if (!window.tf) await loadOnceScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js");
          if (!window.cocoSsd) await loadOnceScript("https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
          if (window.cocoSsd && !itemPhotoCocoModel) {
            itemPhotoCocoModel = await window.cocoSsd.load({ base: "lite_mobilenet_v2" });
          }
          if (!itemPhotoCocoModel) return [];
          const preds = await itemPhotoCocoModel.detect(canvas, 5, 0.36);
          return preds
            .filter((p) => ITEM_OBJECT_NAMES[String(p.class || "").toLowerCase()])
            .sort((a, b) => (b.score || 0) - (a.score || 0));
        } catch {
          return [];
        }
      })();

      // 3. Read label text with OCR
      const ocrTask = (async () => {
        try {
          if (!window.Tesseract) await loadOnceScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
          if (!window.Tesseract) return "";
          if (!itemPhotoOcrWorker) {
            itemPhotoOcrWorker = await window.Tesseract.createWorker("eng");
            await itemPhotoOcrWorker.setParameters({ tessedit_pageseg_mode: "11" });
          }
          const res = await itemPhotoOcrWorker.recognize(canvas);
          return String(res?.data?.text || "").trim();
        } catch {
          return "";
        }
      })();

      const [preds, ocrText] = await Promise.all([visualTask, ocrTask]);
      if (runId !== itemPhotoRunId) return;

      const labelLines = cleanOcrProductQuery(ocrText);
      const topLine = labelLines[0] || "";

      // Check local product catalog / user usuals first
      if (topLine && window.ProductCatalog) {
        try {
          const saved = await window.ProductCatalog.readAll().catch(() => []);
          const bundled = Array.isArray(window.OfflineData?.products) ? window.OfflineData.products : [];
          const hits = window.ProductCatalog.rank([...saved, ...bundled], topLine);
          if (hits?.[0]) {
            const p = hits[0];
            const label = [String(p.brands || "").split(",")[0].trim(), p.product_name || p.product_name_en].filter(Boolean).join(" ").trim();
            if (label) {
              addGuess({
                name: label,
                code: p.code || "",
                categories: p.categories_tags || [],
                reason: "Matched saved product",
              });
            }
          }
        } catch {}
      }

      // Query Open Food Facts if online and OCR spotted readable packaging words
      if (topLine && navigator.onLine) {
        itemPhotoScrimText.textContent = "Checking product match…";
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 4500);
          const url = `/off-search?q=${encodeURIComponent(labelLines.slice(0, 2).join(" "))}&store=${encodeURIComponent(activeStoreId())}`;
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(t);
          if (res.ok && runId === itemPhotoRunId) {
            const data = await res.json();
            const hits = Array.isArray(data?.hits) ? data.hits : [];
            for (const h of hits.slice(0, 2)) {
              const pn = String(h.product_name_en || h.product_name || "").trim();
              if (!pn) continue;
              const br = String(h.brands || "").split(",")[0].trim();
              const full = [br, pn].filter(Boolean).join(" ").trim();
              addGuess({
                name: full,
                code: h.code || "",
                reason: "Product label match",
              });
            }
          }
        } catch {}
      }
      if (runId !== itemPhotoRunId) return;

      // Add high-confidence visual object guesses (especially strong for loose fruit/veg)
      for (const pred of preds.slice(0, 3)) {
        const cls = String(pred.class || "").toLowerCase();
        const mapped = ITEM_OBJECT_NAMES[cls];
        if (!mapped) continue;
        // Prefer loose produce visual guess ahead of generic packaging text
        const isProduce = ["banana", "apple", "orange", "broccoli", "carrot", "pizza", "cake", "donut"].includes(cls);
        const entry = {
          name: mapped.name,
          aisleId: mapped.aisleId,
          reason: `Visual guess (${Math.round((pred.score || 0) * 100)}%)`,
        };
        if (isProduce && (pred.score || 0) >= 0.52 && !guesses.some((g) => g.reason === "Barcode match")) {
          const key = entry.name.toLowerCase();
          if (!seenNames.has(key)) {
            seenNames.add(key);
            guesses.unshift(entry);
          }
        } else {
          addGuess(entry);
        }
      }

      // Include raw readable OCR lines as fallback guesses
      for (const line of labelLines.slice(0, 2)) {
        addGuess({ name: line, reason: "Label text" });
      }

      itemPhotoScrim.hidden = true;
      if (guesses.length) {
        applyItemPhotoGuess(guesses[0]);
        renderItemPhotoGuesses(guesses);
      } else {
        itemPhotoStatus.textContent = "Couldn’t make a clear guess from this photo. Type the item name below to add it.";
        itemPhotoName.focus();
      }
    } catch {
      if (runId !== itemPhotoRunId) return;
      itemPhotoScrim.hidden = true;
      itemPhotoStatus.textContent = "Couldn’t read that photo. Type the item name below or retake.";
      itemPhotoName.focus();
    }
  }

  for (const inp of [itemPhotoCameraInput, itemPhotoFileInput]) {
    if (!inp) continue;
    inp.addEventListener("change", () => {
      const file = inp.files?.[0];
      inp.value = "";
      if (file) identifyItemFromPhoto(file);
    });
  }

  photoChoiceDialog.append(
    make("h3", { id: "amPhotoChoiceTitle", textContent: "Add item from photo" }),
    make("button", {
      type: "button",
      className: "am-photo-option primary",
      onclick: () => {
        photoChoiceDialog.close();
        if (itemPhotoCameraInput) itemPhotoCameraInput.click();
      },
    },
      photoTakeIcon,
      make("span", { className: "am-photo-option-copy" },
        make("strong", { textContent: "Take photo" }),
        make("small", { textContent: "Snap an item, packet, or fruit to identify it" })
      )
    ),
    make("button", {
      type: "button",
      className: "am-photo-option",
      onclick: () => {
        photoChoiceDialog.close();
        if (itemPhotoFileInput) itemPhotoFileInput.click();
      },
    },
      photoPickIcon,
      make("span", { className: "am-photo-option-copy" },
        make("strong", { textContent: "Choose from files" }),
        make("small", { textContent: "Pick a photo from your gallery or folder" })
      )
    ),
    btn("Cancel", () => photoChoiceDialog.close(), "list-btn")
  );
  document.body.append(photoChoiceDialog);
  function openPhotoChoice() {
    photoChoiceDialog.showModal();
  }

  // ---------- 3. STRUCTURED HANDWRITING / PHOTO OCR REVIEW ----------
  const photoDialog = $("#photoDialog");
  const photoText = $("#photoText");
  const photoProgress = $("#photoProgress");
  const photoReviewBox = make("div", { className: "am-review-list", id: "photoReviewChecklist" });
  let ocrReviewItems = [];
  let ocrAddBtn = null;
  function syncOcrAddBtn() {
    if (!ocrAddBtn) return;
    const n = ocrReviewItems.filter((i) => i.include && i.name).length;
    ocrAddBtn.textContent = n ? `Add ${n} item${n === 1 ? "" : "s"}` : "Add ticked";
    ocrAddBtn.disabled = n === 0;
  }
  if (photoText && photoDialog) {
    const syncPhotoReview = () => {
      const sid = activeStoreId();
      const defs = getStoreAisles(sid);
      const parsed = ShoppingCore.parseHandwritingLines(photoText.value);
      ocrReviewItems = parsed.map((p) => {
        const res = resolveAisle(p.name, [], sid, p.unit);
        return { ...p, aisleId: res.aisleId, verified: res.verified, include: !p.uncertain };
      });
      if (!ocrReviewItems.length) {
        photoReviewBox.replaceChildren();
        syncOcrAddBtn();
        return;
      }
      const allOn = () => ocrReviewItems.every((i) => i.include);
      const toggleAll = btn(allOn() ? "Select none" : "Select all", () => {
        const nextOn = !allOn();
        ocrReviewItems.forEach((i) => { i.include = nextOn; });
        photoReviewBox.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = nextOn; });
        toggleAll.textContent = nextOn ? "Select none" : "Select all";
        syncOcrAddBtn();
      }, "am-link-btn");
      photoReviewBox.replaceChildren(
        make("div", { className: "am-review-head" },
          make("span", { textContent: "Check lines — uncertain ones start unticked" }),
          toggleAll
        ),
        ...ocrReviewItems.map((it) => {
          const cb = make("input", { type: "checkbox", checked: it.include, ariaLabel: `Include ${it.name}` });
          const titleEl = make("strong", { textContent: it.name });
          const badgeEl = it.uncertain
            ? make("span", { className: "am-badge warn", textContent: "Check" })
            : make("span", { className: "am-badge est", textContent: aisleTitleFor(it.aisleId, sid) });
          const nm = make("input", { className: "nm", type: "text", value: it.name, ariaLabel: "Recognised item" });
          const qt = make("input", { className: "qt", type: "number", min: 0.1, step: "any", value: it.qty, ariaLabel: "Quantity" });
          const un = make("select", { className: "un", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
          if (!UNITS.includes(it.unit)) un.add(new Option(it.unit, it.unit));
          un.value = it.unit;
          const ai = make("select", { ariaLabel: "Aisle" }, ...defs.map((a) => new Option(a.title, a.id)));
          ai.value = it.aisleId;
          cb.onchange = () => { it.include = cb.checked; toggleAll.textContent = allOn() ? "Select none" : "Select all"; syncOcrAddBtn(); };
          nm.oninput = () => { it.name = nm.value.trim(); titleEl.textContent = it.name || "Untitled"; syncOcrAddBtn(); };
          qt.oninput = () => { it.qty = Number(qt.value) || 1; };
          un.onchange = () => { it.unit = un.value; };
          ai.onchange = () => { it.aisleId = ai.value; badgeEl.className = "am-badge est"; badgeEl.textContent = aisleTitleFor(it.aisleId, sid); };
          return make("div", { className: `am-review-row${it.uncertain ? " uncertain" : ""}` },
            cb,
            titleEl,
            badgeEl,
            make("div", { className: "am-review-fields" }, nm, qt, un, ai)
          );
        })
      );
      syncOcrAddBtn();
    };
    window._amGetReviewedPhotoItems = () => ocrReviewItems
      .filter((i) => i.include && i.name)
      .map((i) => ({ name: i.name, qty: i.qty || 1, unit: i.unit || "each", aisleId: i.aisleId }));
    photoText.after(photoReviewBox);
    photoText.addEventListener("input", syncPhotoReview);
    if (photoProgress) {
      new MutationObserver(() => {
        if (photoText.value.trim()) syncPhotoReview();
        else { ocrReviewItems = []; photoReviewBox.replaceChildren(); syncOcrAddBtn(); }
      }).observe(photoProgress, { childList: true, characterData: true, subtree: true });
    }
    const actionsRow = photoDialog.querySelector(".photo-actions");
    if (actionsRow) {
      const legacyAddBtn = [...actionsRow.querySelectorAll("button")].find((b) => b.textContent === "Add to current list");
      if (legacyAddBtn) legacyAddBtn.remove();
      const rotateBtn = [...actionsRow.querySelectorAll("button")].find((b) => b.textContent.startsWith("Rotate"));
      if (rotateBtn) rotateBtn.textContent = "Rotate";
      const createBtn = $("#photoCreate");
      if (createBtn) {
        createBtn.className = "list-btn";
        createBtn.textContent = "New list";
      }
      ocrAddBtn = btn("Add ticked", () => {
        const selected = ocrReviewItems.filter((i) => i.include && i.name);
        if (!selected.length) { toast("Tick at least one item to add."); return; }
        addSmartItems(selected.map((i) => ({
          name: i.name, qty: i.qty, unit: i.unit, aisleId: i.aisleId,
          source: { type: "ocr", label: "Handwriting scan", qty: i.qty, unit: i.unit },
        })));
        $("#photoCancel")?.click();
        showView("list");
        toast(`Added ${selected.length} item${selected.length === 1 ? "" : "s"}`);
      }, "add-btn");
      actionsRow.append(ocrAddBtn);
      syncOcrAddBtn();
    }
  }

  // ---------- 4. QUICK SHOP SWITCHER MODAL (accessible from Shop & List tabs) ----------
  const shopSwitchDialog = make("dialog", { id: "amShopSwitchDialog", className: "am-dialog" });
  shopSwitchDialog.setAttribute("aria-labelledby", "amShopSwitchTitle");
  document.body.append(shopSwitchDialog);

  const infoDialog = make("dialog", { id: "amInfoDialog", className: "am-dialog" });
  infoDialog.setAttribute("aria-labelledby", "amInfoTitle");
  document.body.append(infoDialog);
  function openPriceInfo() {
    infoDialog.replaceChildren(
      make("h3", { id: "amInfoTitle", textContent: "Prices & product search" }),
      make("div", { className: "am-info-list" },
        make("div", { className: "am-info-row" },
          make("strong", { textContent: "Live UK shelf prices" }),
          "When online, product search looks up real crowd-sourced GBP reports from Open Prices."
        ),
        make("div", { className: "am-info-row" },
          make("strong", { textContent: "Global product catalog" }),
          "Powered by Open Food Facts, prioritising matches tagged for your selected UK supermarket."
        ),
        make("div", { className: "am-info-row" },
          make("strong", { textContent: "Offline & custom prices" }),
          "Items without a live price fall back to ~est. UK guides. Press and hold any item or tap More details to save your own price."
        )
      ),
      make("div", { className: "am-actions" },
        btn("Got it", () => infoDialog.close(), "add-btn")
      )
    );
    infoDialog.showModal();
  }

  function openShopSwitcher() {
    const sid = activeStoreId();
    shopSwitchDialog.replaceChildren(
      make("h3", { id: "amShopSwitchTitle", textContent: "Choose your shop" }),
      make("div", { className: "am-edit-grid" },
        ...allStores().map((s) => {
          const defs = getStoreAisles(s.id);
          const ov = Object.keys(store.aisleOverrides?.[s.id] || {}).length;
          const customOrder = hasCustomStoreOrder(s.id);
          const hint = customOrder
            ? `Custom walking order${ov ? ` · ${ov} saved` : ""}`
            : (storeLayoutHint(s.id) || `${defs.length} aisles`);
          const tag = s.id === sid ? "Active" : (s.builtIn ? (ov ? `${ov} saved` : "") : "Custom");
          const region = s.regionNote || "";
          return make("button", {
            type: "button",
            className: `am-shop-choice${s.id === sid ? " active" : ""}`,
            onclick: () => {
              shopSwitchDialog.close();
              if (s.id !== sid) switchActiveStore(s.id);
            },
          },
            make("span", { className: "am-shop-choice-head" },
              make("span", { textContent: s.name }),
              tag ? make("span", { className: "am-shop-choice-meta", textContent: tag }) : null
            ),
            region ? make("span", { className: "am-shop-choice-meta", textContent: region }) : null,
            make("small", { textContent: hint })
          );
        })
      ),
      make("div", { className: "am-actions" },
        btn("Edit shops & aisles", () => {
          shopSwitchDialog.close();
          showView("lists");
          const sd = $("#amStoreDetails");
          if (sd) sd.open = true;
          setTimeout(() => (sd || storePanel).scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        }, "list-btn"),
        make("span", { className: "spacer" }),
        btn("Close", () => shopSwitchDialog.close(), "list-btn")
      )
    );
    shopSwitchDialog.showModal();
  }

  // ---------- 5. LIST TAB — LIST FIRST, CLEAN + ADD ITEMS TOGGLE ----------
  const budgetBox = make("div", { className: "am-hero-card", id: "amBudgetBox" });
  function makeNoListCard() {
    const stores = allStores();
    const curStoreId = activeStoreId();
    if (!store.lists.length) {
      const storeSel = make("select", { className: "am-list-store-select", ariaLabel: "Shop for your first list" },
        ...stores.map((s) => new Option(storePickerLabel(s) + (s.builtIn ? "" : " (custom)"), s.id))
      );
      if (stores.some((s) => s.id === curStoreId)) storeSel.value = curStoreId;
      const nameIn = make("input", {
        type: "text",
        maxlength: 48,
        placeholder: "e.g. Weekly shop, Aldi run…",
        autocomplete: "off",
        ariaLabel: "List name",
      });
      const errEl = make("p", { className: "am-list-form-error", role: "alert", hidden: true });
      nameIn.addEventListener("input", () => {
        if (nameIn.value.trim()) {
          nameIn.classList.remove("invalid");
          errEl.hidden = true;
          errEl.textContent = "";
        }
      });
      const submit = (e) => {
        if (e) e.preventDefault();
        const created = createShoppingList(nameIn.value, storeSel.value);
        if (!created) {
          nameIn.classList.add("invalid");
          errEl.textContent = "Please enter a name for your list.";
          errEl.hidden = false;
          nameIn.focus();
          return;
        }
        setGuide(`Created blank list “${created.name}”. Add items whenever you're ready.`, { face: "🧭" });
        renderListsManager();
        updateHeader();
        showList();
      };
      const form = make("form", { className: "am-no-list-form", novalidate: true, onsubmit: submit },
        make("label", {}, "Shop", storeSel),
        make("label", {}, "List name (required)", nameIn),
        errEl,
        make("button", { type: "submit", className: "add-btn", style: "width:100%;min-height:48px", textContent: "Create blank list" })
      );
      return make("div", {
        className: "am-no-list-card",
      },
        make("div", { style: "font-size:2rem;margin-bottom:.35rem;", textContent: "🛒", ariaHidden: "true" }),
        make("h2", { style: "margin:.15rem 0 .35rem;font-size:1.25rem;color:var(--ink);", textContent: "Start your first list" }),
        make("p", {
          className: "catalog-note",
          style: "margin:0;",
          textContent: "Your new list starts blank. Give it a name below to get going.",
        }),
        form,
        make("div", { className: "am-no-list-alts" },
          btn("Use a template", () => openTemplatesDialog(), "list-btn"),
          btn("List from photo", () => $("#btnPhotoList")?.click(), "list-btn")
        ),
        btn("How to use AisleAgent", () => window._amOpenHowToGuide?.(), "am-no-list-guide-btn")
      );
    }

    const existingListButtons = store.lists.map((list) => {
      const total = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);
      const done = (list.done || []).length;
      const sLabel = activeStoreName(list.storeId || "tesco");
      return make("button", {
        type: "button",
        className: "list-choice",
        onclick: () => switchList(list.id),
      },
        make("span", {},
          make("strong", { textContent: list.name, style: "display:block" }),
          make("small", {
            textContent: `${sLabel} · ${total ? `${done} of ${total} ticked` : "Blank"}`,
            style: "display:block;color:var(--muted);font-weight:500;margin-top:.12rem",
          })
        ),
        make("span", { textContent: "Open →", style: "color:var(--primary);font-size:.82rem;font-weight:700" })
      );
    });

    return make("div", {
      className: "am-no-list-card",
    },
      make("div", { style: "font-size:2rem;margin-bottom:.35rem;", textContent: "🛒", ariaHidden: "true" }),
      make("h2", { style: "margin:.15rem 0 .35rem;font-size:1.2rem;color:var(--ink);", textContent: "No list selected" }),
      make("p", {
        className: "catalog-note",
        style: "margin:0 0 .5rem;",
        textContent: "Pick one of your saved lists below, or start a new blank list.",
      }),
      make("div", { className: "am-no-list-existing" }, ...existingListButtons),
      make("div", { className: "am-no-list-actions" },
        btn("Create a new blank list", () => {
          syncStoreSelects();
          renderListChooser();
          const err = $("#chooserNewListError");
          if (err) { err.hidden = true; err.textContent = ""; }
          $("#chooserNewListName")?.classList.remove("invalid");
          $("#listChooser")?.showModal();
          setTimeout(() => $("#chooserNewListName")?.focus(), 40);
        }, "add-btn"),
        btn("Use a template", () => openTemplatesDialog(), "list-btn")
      )
    );
  }

  function capturePostShopCookMeals(list) {
    const meals = readyCookMeals(list);
    const clean = Array.isArray(meals) && meals.length ? meals.map((m) => ({ ...m })) : [];
    setPostShopCookMeals(clean);
    mergeIntoBoughtCookMeals(clean);
  }

  function makePostShopReadyCookCard(meals) {
    const listMeals = Array.isArray(meals) ? meals : [];
    const tonight = ShoppingCore.suggestTonightMeal ? ShoppingCore.suggestTonightMeal(listMeals) : listMeals[0];
    const extraMeals = listMeals.filter((m) => m !== tonight && !sameCookMeal(m, tonight));
    const extraCount = extraMeals.length;
    const sub = tonight
      ? `You’ve got everything for ${tonight.name}${extraCount ? ` and ${extraCount} more meal${extraCount === 1 ? "" : "s"}` : ""}.`
      : "Your ingredients are packed and ready in the kitchen.";
    const mealButtons = [];
    if (tonight) {
      mealButtons.push(btn(`Cook ${tonight.name}`, () => openReadyMeal(tonight, true), "primary"));
    }
    extraMeals.forEach((m) => {
      mealButtons.push(btn(`Cook ${m.name}`, () => openReadyMeal(m, true), "list-btn"));
    });
    return make("div", {
      className: "am-no-list-card am-post-cook-card",
    },
      make("div", { style: "font-size:2rem;margin-bottom:.35rem;", textContent: "🍽️", ariaHidden: "true" }),
      make("h2", { style: "margin:.15rem 0 .35rem;font-size:1.25rem;color:var(--ink);", textContent: "Ready to cook!" }),
      make("p", {
        className: "catalog-note",
        style: "margin:0 0 .25rem;",
        textContent: sub,
      }),
      make("div", { className: "am-ready-cook" },
        make("p", { className: "am-ready-cook-kicker", textContent: "Ready to cook" }),
        ...mealButtons
      ),
      make("div", { className: "am-no-list-actions" },
        btn(store.noListSelected ? "All done — back to my lists" : "Back to aisles", () => {
          setPostShopCookMeals([]);
          aisleIndex = -1;
          refreshCurrent();
        }, "ghost-btn")
      )
    );
  }

  window._amOnMealCooked = (meal) => {
    if (!meal) return;
    removeBoughtCookMeal(meal);
    const beforeLen = postShopCookMeals.length;
    if (beforeLen) {
      const remaining = postShopCookMeals.filter((m) => !sameCookMeal(m, meal));
      setPostShopCookMeals(remaining);
      if (remaining.length !== beforeLen && aisleIndex < 0) {
        refreshCurrent();
      }
    }
    renderReadyToCookStrip();
    window._amRenderRecipesReadyCard?.();
  };

  function renderBudgetBar() {
    if (activeListSubtab !== "list" || store.noListSelected || !store.lists.length) {
      budgetBox.hidden = true;
      return;
    }
    const list = activeList();
    const total = basketTotal();
    const count = totalItems();
    const budget = Number(store.budgets?.[list.id]) || 0;
    if (count === 0 && budget === 0 && !budgetEditing) {
      budgetBox.hidden = true;
      return;
    }
    budgetBox.hidden = false;
    const customCount = sections().flatMap((s) => s.items).filter((it) => typeof it.price === "number").length;
    const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 0;
    const over = budget > 0 && total > budget;
    const subtitle = customCount > 0 ? `${customCount} custom price${customCount === 1 ? "" : "s"}` : "";

    const rightActions = budgetEditing ? null : make("div", { className: "am-budget-actions" },
      ...(budget > 0 ? [
        make("span", {
          className: `am-budget-pill${over ? " over" : ""}`,
          textContent: over ? `£${(total - budget).toFixed(2)} over budget` : `£${(budget - total).toFixed(2)} left to spend`,
        })
      ] : []),
      btn(budget > 0 ? "Edit spend budget" : "+ Set spend budget", () => { budgetEditing = true; renderBudgetBar(); }, "am-link-btn")
    );

    const parts = [
      make("div", { className: "am-hero-top" },
        make("div", { className: "am-price-row" },
          make("span", { className: "am-budget-money-icon", ariaHidden: "true", textContent: "💷" }),
          make("span", { className: "am-budget-cost-label", textContent: "Est. cost:" }),
          make("strong", { textContent: `£${total.toFixed(2)}${budget > 0 ? ` of £${budget.toFixed(2)} budget` : ""}` }),
          make("button", {
            type: "button",
            className: "am-info-btn sm",
            textContent: "i",
            ariaLabel: "How UK grocery prices work",
            title: "How UK grocery prices work",
            onclick: openPriceInfo,
          }),
          ...(subtitle ? [make("small", { textContent: `· ${subtitle}` })] : [])
        ),
        ...(rightActions ? [rightActions] : [])
      ),
    ];
    if (budget > 0) {
      parts.push(
        make("div", { className: `am-budget-bar${over ? " over" : ""}` }, make("i", { style: `width:${pct}%` }))
      );
    }
    if (budgetEditing) {
      const budgetInput = make("input", {
        type: "number", min: 0, step: "1",
        value: budget || "", placeholder: "e.g. 60", ariaLabel: "Spending budget limit in GBP (£)",
      });
      const saveBudget = () => {
        const val = Number(budgetInput.value);
        if (val > 0) store.budgets[list.id] = val;
        else delete store.budgets[list.id];
        budgetEditing = false;
        saveStore();
        renderBudgetBar();
      };
      budgetInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); saveBudget(); }
        else if (e.key === "Escape") { budgetEditing = false; renderBudgetBar(); }
      });
      parts.push(
        make("div", { className: "am-budget-edit" },
          make("span", { style: "font-weight:750;font-size:.82rem;color:var(--muted);white-space:nowrap", textContent: "Budget: £" }),
          budgetInput,
          btn("Save budget", saveBudget, ""),
          btn("Cancel", () => { budgetEditing = false; renderBudgetBar(); }, "ghost")
        )
      );
      setTimeout(() => budgetInput.focus(), 20);
    }
    budgetBox.replaceChildren(...parts);
  }

  // Add product / Add items manually (uses shared AisleAddProduct component)
  const quickTypoHint = make("div", { className: "am-typo-hint", hidden: true });
  const quickAddMount = make("div");
  const quickAddWidget = window.AisleAddProduct?.mount?.({
    container: quickAddMount,
    compact: true,
    openOnFocus: true,
    targetLabel: "list",
    placeholder: "Add product (e.g. milk, 2 tins beans)…",
    ariaLabel: "Add items manually",
    getExistingItems: () => (activeList().sections || []).flatMap((s) => s.items || []),
    onAddProduct: (product, name) => {
      const ok = addCatalogProductToList(product, name);
      if (ok) {
        quickTypoHint.hidden = true;
        quickTypoHint.replaceChildren();
        quickAddWidget?.input?.focus();
      }
      return ok;
    },
    onAddCustom: (typed, helpers) => {
      const res = addCustomOrParsedToList(typed, { statusEl: helpers?.statusEl });
      if (!res) return false;
      const added = Array.isArray(res.added) ? res.added : [{ name: typed, unit: "each" }];
      if (added.length === 1) {
        const firstAisle = resolveAisle(added[0].name, [], activeStoreId(), added[0].unit).aisleId;
        const singleTypo = ShoppingCore.suggestTypoCorrection?.(added[0].name);
        if (singleTypo && typeof window._amRenameListItem === "function") {
          quickTypoHint.hidden = false;
          quickTypoHint.replaceChildren(
            make("span", { textContent: `Did you mean “${singleTypo.suggestion}”?` }),
            btn(`Fix to ${singleTypo.suggestion}`, () => {
              window._amRenameListItem(firstAisle, added[0].name, singleTypo.suggestion, singleTypo.aisleId);
              quickTypoHint.hidden = true;
              quickTypoHint.replaceChildren();
              toast(`Updated to ${singleTypo.suggestion}`);
            }, "")
          );
        } else {
          quickTypoHint.hidden = true;
          quickTypoHint.replaceChildren();
        }
      } else {
        quickTypoHint.hidden = true;
        quickTypoHint.replaceChildren();
      }
      quickAddWidget?.input?.focus();
      return true;
    },
  }) || null;
  if (quickAddWidget?.input) {
    quickAddWidget.input.addEventListener("input", () => {
      const raw = quickAddWidget.input.value.trim();
      if (!raw || /[,;]/.test(raw) || !ShoppingCore.suggestTypoCorrection) {
        quickTypoHint.hidden = true;
        quickTypoHint.replaceChildren();
        return;
      }
      const parsedOne = ShoppingCore.parseIngredient ? ShoppingCore.parseIngredient(raw) : { name: raw };
      const typo = ShoppingCore.suggestTypoCorrection(parsedOne.name || raw);
      if (!typo) {
        quickTypoHint.hidden = true;
        quickTypoHint.replaceChildren();
        return;
      }
      quickTypoHint.hidden = false;
      quickTypoHint.replaceChildren(
        make("span", { textContent: `Did you mean “${typo.suggestion}”?` }),
        btn(`Use “${typo.suggestion}”`, () => {
          const prefix = parsedOne.qty && parsedOne.qty !== 1 ? `${parsedOne.qty} ` : "";
          const unitPart = parsedOne.unit && parsedOne.unit !== "each" ? `${parsedOne.unit} ` : "";
          quickAddWidget.input.value = `${prefix}${unitPart}${typo.suggestion}`.trim();
          quickTypoHint.hidden = true;
          quickTypoHint.replaceChildren();
          quickAddWidget.input.focus();
          quickAddWidget.search(false);
        }, "")
      );
    });
  }

  const detailsToggleBtn = make("button", {
    type: "button",
    className: "am-details-toggle",
    ariaExpanded: "false",
    onclick: () => {
      if (!hubDetails) return;
      hubDetails.hidden = !hubDetails.hidden;
      detailsToggleBtn.setAttribute("aria-expanded", String(!hubDetails.hidden));
      if (!hubDetails.hidden) $("#manualName")?.focus();
    },
  });
  detailsToggleBtn.innerHTML = `More details${CHEVRON_ICON_SVG}`;

  const captureBtn = (label, svg, ariaLabel, onclick, primary = false) => {
    const b = make("button", {
      type: "button",
      className: `am-capture-btn${primary ? " primary" : ""}`,
      ariaLabel,
      onclick,
    });
    b.innerHTML = `${svg}<span>${label}</span>`;
    return b;
  };
  const quickToolbar = make("div", { className: "am-capture-bar" },
    captureBtn("Voice", MIC_ICON_SVG, "Add items by voice", openVoiceEntry),
    captureBtn("Photo item", CAMERA_ICON_SVG, "Take a photo or choose from files", openPhotoChoice),
    captureBtn("Barcode", BARCODE_ICON_SVG, "Scan a barcode", openBarcodeScanner, true)
  );

  const searchInput = make("input", { type: "search", placeholder: "Filter list…", ariaLabel: "Filter list items" });
  const searchClearBtn = make("button", {
    type: "button",
    className: "am-search-clear",
    textContent: "×",
    ariaLabel: "Clear filter",
    hidden: true,
    onclick: () => {
      searchInput.value = "";
      listFilterQuery = "";
      searchClearBtn.hidden = true;
      searchWrap.hidden = false;
      renderFullList();
    },
  });
  const filterAllCount = make("span", { className: "am-seg-count", textContent: "0" });
  const filterRemCount = make("span", { className: "am-seg-count", textContent: "0" });
  const filterAllBtn = make("button", {
    type: "button",
    className: "am-seg-btn",
    ariaPressed: "true",
    onclick: () => {
      if (!showOnlyRemaining) return;
      showOnlyRemaining = false;
      syncRemainingBtn();
      renderFullList();
    },
  }, "All", filterAllCount);
  const filterRemBtn = make("button", {
    type: "button",
    className: "am-seg-btn",
    ariaPressed: "false",
    onclick: () => {
      if (showOnlyRemaining) return;
      showOnlyRemaining = true;
      syncRemainingBtn();
      renderFullList();
    },
  }, "Remaining", filterRemCount);
  function getListFilterCounts() {
    const done = doneSet();
    let total = 0;
    let remaining = 0;
    for (const sec of sections()) {
      for (const it of sec.items) {
        total += 1;
        if (!done.has(itemKey(sec.id, it.name))) remaining += 1;
      }
    }
    return { total, remaining };
  }
  function syncRemainingBtn() {
    const { total, remaining } = getListFilterCounts();
    filterAllCount.textContent = String(total);
    filterRemCount.textContent = String(remaining);
    filterAllBtn.classList.toggle("active", !showOnlyRemaining);
    filterAllBtn.setAttribute("aria-pressed", String(!showOnlyRemaining));
    filterRemBtn.classList.toggle("active", showOnlyRemaining);
    filterRemBtn.setAttribute("aria-pressed", String(showOnlyRemaining));
  }
  const hideAislesBtn = make("button", {
    type: "button",
    className: "am-aisles-btn",
    ariaPressed: String(hideAisles),
    onclick: () => {
      hideAisles = !hideAisles;
      if (canSaveAndShare()) {
        try { localStorage.setItem("aislemate-hide-aisles", hideAisles ? "1" : "0"); } catch {}
      }
      syncHideAislesBtn();
      renderFullList();
    },
  }, "Hide aisles");
  function syncHideAislesBtn() {
    hideAislesBtn.textContent = hideAisles ? "Show aisles" : "Hide aisles";
    hideAislesBtn.classList.toggle("active", hideAisles);
    hideAislesBtn.setAttribute("aria-pressed", String(hideAisles));
    hideAislesBtn.title = hideAisles
      ? "Group items by supermarket aisle"
      : "Hide aisle headings and show one flat list";
    hideAislesBtn.setAttribute("aria-label", hideAislesBtn.title);
    const nonEmptyCount = sections().filter((s) => s.items.length).length;
    hideAislesBtn.hidden = nonEmptyCount < 2 && !hideAisles;
  }
  const searchWrap = make("div", { className: "am-search-wrap" }, searchInput, searchClearBtn);
  const filterSearchBtn = make("button", {
    type: "button",
    className: "am-filter-search-btn",
    ariaLabel: "Filter list",
    title: "Filter list",
    hidden: true,
    onclick: () => {
      searchInput.focus();
    },
  });
  filterSearchBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;
  filterSearchBtn.setAttribute("aria-expanded", "false");
  searchWrap.hidden = true; // backward-compat: keep searchWrap.hidden = true for tests
  searchWrap.hidden = false; // Persistent search bar underneath All & Remaining
  const searchBar = make("div", { className: "am-search-row" },
    make("div", { className: "am-filter-row" },
      make("div", { className: "am-filter-seg", role: "group", ariaLabel: "Filter items by status" },
        filterAllBtn,
        filterRemBtn
      )
    ),
    make("div", { className: "am-search-subrow" },
      searchWrap,
      hideAislesBtn
    ),
    filterSearchBtn
  );
  syncRemainingBtn();
  syncHideAislesBtn();
  searchInput.addEventListener("input", () => {
    listFilterQuery = searchInput.value.trim().toLowerCase();
    searchClearBtn.hidden = !searchInput.value.length;
    searchWrap.hidden = false;
    renderFullList();
  });

  const favBox = make("div", { className: "am-fav-empty", id: "amFavBox", hidden: true });
  function renderFavouritesBar() {
    const on = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const favs = (store.favourites || []).filter((f) => f && f.name && !on.has(ShoppingCore.normalizeName(f.name)));
    favBox.hidden = false;
    if (!favs.length) {
      favBox.hidden = true;
      favBox.replaceChildren();
      return;
    }
    favBox.className = "add-panel";
    favBox.replaceChildren(
      make("h3", { textContent: "Favourites" }),
      make("div", { className: "chips" },
        ...favs.map((f) => btn(`★ ${f.name}`, () => {
          addSmartItems([{ name: f.name, qty: f.qty || 1, unit: f.unit || "each", price: f.price }]);
          toast(`Added ${f.name}`);
        }, ""))
      )
    );
  }

  // ---------- 5b. STRONGER "USUALS / RUNNING LOW" SURFACE ----------
  function getRankedUsuals(limit = 10) {
    const on = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const byKey = new Map();
    const now = Date.now();
    for (const [k, u] of Object.entries(store.usage || {})) {
      if (!u || !u.name) continue;
      byKey.set(k, { key: k, name: u.name, aisleId: u.aisleId, count: Number(u.count) || 1, times: [], paired: 0 });
    }
    for (const trip of store.history || []) {
      const t = Number(trip?.t) || 0;
      const items = Array.isArray(trip?.items) && trip.items.length
        ? trip.items
        : (trip?.names || []).map((name) => ({ name }));
      const shares = items.some((it) => it?.name && on.has(ShoppingCore.normalizeName(it.name)));
      for (const it of items) {
        if (!it?.name) continue;
        const k = ShoppingCore.normalizeName(it.name);
        const rec = byKey.get(k) || { key: k, name: it.name, aisleId: it.aisleId, count: 0, times: [], paired: 0 };
        rec.count = Math.max(rec.count, 1);
        if (t > 0) rec.times.push(t);
        if (shares && !on.has(k)) rec.paired++;
        if (!rec.aisleId && it.aisleId) rec.aisleId = it.aisleId;
        byKey.set(k, rec);
      }
    }
    const list = [];
    for (const rec of byKey.values()) {
      if (on.has(rec.key)) continue;
      const times = [...rec.times].sort((a, b) => a - b);
      let due = false;
      if (times.length >= 2) {
        const last = times[times.length - 1];
        const avgGap = (last - times[0]) / (times.length - 1);
        if (avgGap > 0 && now - last >= avgGap * 0.85) due = true;
      }
      list.push({ ...rec, due, lastSeen: times[times.length - 1] || 0 });
    }
    list.sort((a, b) => {
      if (a.due !== b.due) return a.due ? -1 : 1;
      const aScore = a.count + (a.paired >= 2 ? 2 : 0);
      const bScore = b.count + (b.paired >= 2 ? 2 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.lastSeen - b.lastSeen;
    });
    return list.slice(0, limit);
  }
  function getRepeatLastShopItems() {
    const on = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const hist = store.history || [];
    const last = hist[hist.length - 1];
    if (!last) return [];
    const raw = Array.isArray(last.items) && last.items.length
      ? last.items
      : (last.names || []).map((name) => ({ name, qty: 1, unit: "each" }));
    return raw.filter((it) => it && it.name && !on.has(ShoppingCore.normalizeName(it.name)));
  }

  const STARTER_USUALS = [
    "Semi-skimmed milk",
    "Bread",
    "Eggs",
    "Butter",
    "Bananas",
    "Cheddar cheese",
    "Baked beans",
    "Tea bags",
    "Chicken breasts",
    "Toilet roll",
  ];
  const usualsCard = make("div", { className: "am-usuals-card", id: "amUsualsCard", hidden: true });
  const pendingAddedUsuals = new Set();
  let usualsRebuildTimer = 0;
  function scheduleUsualsRebuild() {
    clearTimeout(usualsRebuildTimer);
    usualsRebuildTimer = setTimeout(() => {
      usualsRebuildTimer = 0;
      pendingAddedUsuals.clear();
      renderUsualsCard({ force: true });
    }, 900);
  }
  function renderUsualsCard({ force = false } = {}) {
    if (!force && usualsRebuildTimer) {
      for (const chipEl of usualsCard.querySelectorAll(".am-usual-chip")) {
        const key = chipEl.dataset?.norm;
        if (key && pendingAddedUsuals.has(key)) {
          chipEl.disabled = true;
          chipEl.setAttribute("aria-pressed", "true");
          chipEl.style.opacity = "0.55";
        }
      }
      return;
    }
    const learned = getRankedUsuals(8);
    const repeatItems = getRepeatLastShopItems();
    const onList = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const recentRaw = getRecentItemsList()
      .filter((name) => !onList.has(ShoppingCore.normalizeName(name)))
      .map((name) => ({ name, due: false, recent: true }));
    const baseUsuals = (!learned.length && !repeatItems.length)
      ? STARTER_USUALS
        .filter((name) => !onList.has(ShoppingCore.normalizeName(name)))
        .slice(0, 8)
        .map((name) => ({ name, due: false, starter: true }))
      : learned;
    const seenKeys = new Set();
    const items = [];
    for (const u of [...baseUsuals.filter((i) => i.due), ...recentRaw, ...baseUsuals.filter((i) => !i.due)]) {
      const k = ShoppingCore.normalizeName(u.name);
      if (!k || onList.has(k) || seenKeys.has(k)) continue;
      seenKeys.add(k);
      items.push(u);
      if (items.length >= 10) break;
    }
    const hasDue = items.some((i) => i.due);
    if (!items.length && !repeatItems.length) {
      usualsCard.hidden = true;
      return;
    }
    const searching = Boolean((productSearch?.value || "").trim() || (quickAddWidget?.input?.value || "").trim());
    usualsCard.hidden = searching;
    if (searching) return;
    const head = make("div", { className: "am-usuals-head" },
      make("h3", { textContent: hasDue ? "Quick add · Running low" : "Recents & Favourites" }),
      ...(repeatItems.length ? [btn(`Repeat last (${repeatItems.length})`, () => {
        if (!addSmartItems(repeatItems.map((it) => ({
          name: it.name,
          qty: it.qty || 1,
          unit: it.unit || "each",
          aisleId: it.aisleId,
        })))) return;
        toast(`Re-added ${repeatItems.length} item${repeatItems.length === 1 ? "" : "s"}`);
      }, "am-link-btn")] : [])
    );
    const chips = make("div", { className: "am-usual-chips" },
      ...items.map((u) => {
        const norm = ShoppingCore.normalizeName(u.name);
        const alreadyTapped = pendingAddedUsuals.has(norm);
        const chip = make("button", {
          type: "button",
          className: `am-usual-chip${u.due ? " due" : ""}`,
          disabled: alreadyTapped,
          onclick: () => {
            if (chip.disabled) return;
            const list = activeList();
            const before = JSON.stringify(list);
            pendingAddedUsuals.add(norm);
            chip.disabled = true;
            chip.setAttribute("aria-pressed", "true");
            chip.style.opacity = "0.55";
            chip.textContent = `✓ ${u.name}`;
            scheduleUsualsRebuild();
            if (!addSmartItems([{ name: u.name, qty: 1, unit: "each", aisleId: u.aisleId }])) {
              pendingAddedUsuals.delete(norm);
              clearTimeout(usualsRebuildTimer);
              usualsRebuildTimer = 0;
              chip.disabled = false;
              chip.style.opacity = "";
              chip.textContent = `+ ${u.name}`;
              return;
            }
            const destId = resolveAisle(u.name, [], activeStoreId()).aisleId;
            toast(`Added ${u.name} → ${aisleTitleFor(destId)}`, () => {
              Object.assign(list, JSON.parse(before));
              list._done = null;
              pendingAddedUsuals.delete(norm);
              clearTimeout(usualsRebuildTimer);
              usualsRebuildTimer = 0;
              redrawAll();
              renderUsualsCard({ force: true });
            });
          },
        },
          alreadyTapped ? `✓ ${u.name}` : `+ ${u.name}`,
          ...(u.due && !alreadyTapped ? [make("span", { className: "am-usual-low", textContent: "low" })] : [])
        );
        chip.dataset.norm = norm;
        if (alreadyTapped) {
          chip.setAttribute("aria-pressed", "true");
          chip.style.opacity = "0.55";
        }
        return chip;
      })
    );
    usualsCard.replaceChildren(
      head,
      ...(items.length ? [chips] : [])
    );
  }

  // Remove duplicate legacy panels ("Your usuals", "Often bought", and top #reset) so c.js never re-reveals them
  const manualPanel = $("#manualForm")?.closest(".add-panel");
  const browsePanel = $("#supermarketSelect")?.closest(".add-panel");
  const resetBtn = $("#reset");
  for (const panel of [...viewList.querySelectorAll(".add-panel")]) {
    if (panel !== manualPanel && panel !== browsePanel && !panel.classList.contains("meal-panel")) {
      panel.remove();
    }
  }
  if (resetBtn) resetBtn.remove();

  const manualNameIn = $("#manualName");
  const manualQtyIn = $("#manualQty");
  const manualUnitIn = $("#manualUnit");
  const manualAisleIn = $("#manualAisle");
  const manualNoteIn = $("#manualNote");
  const manualSubmitBtn = $("#manualSubmit");
  const manualFormEl = $("#manualForm");
  const manualStatusEl = $("#manualStatus");

  let hubDetails = null;
  let pendingManualPrice;
  let manualAddWidget = null;
  if (manualPanel) {
    if (manualPanel.querySelector("h3")) manualPanel.querySelector("h3").remove();
    const manualLookupResults = make("div", { className: "am-price-lookup" });
    const manualLookupStatus = make("p", { className: "catalog-status", style: "margin:.25rem 0 0" });
    if (manualNameIn && manualFormEl && window.AisleAddProduct?.mount) {
      manualAddWidget = window.AisleAddProduct.mount({
        preserveInputHost: true,
        preserveFormSubmit: true,
        inputEl: manualNameIn,
        statusEl: manualStatusEl || undefined,
        mountAfterEl: manualNameIn,
        targetLabel: "list",
        compact: true,
        openOnFocus: true,
        getExistingItems: () => (activeList().sections || []).flatMap((s) => s.items || []),
        onAddProduct: (product, name) => {
          const dup = findDuplicateOnActiveList(name, product?.code);
          if (dup) {
            const msg = `“${dup.item.name}” is already in ${dup.sec.title}.`;
            if (manualStatusEl) manualStatusEl.textContent = msg;
            toast(msg);
            return false;
          }
          const q = Math.max(0.1, Number(manualQtyIn?.value) || 1);
          const u = manualUnitIn?.value || product?.unit || "each";
          const pickedAisle = manualAisleIn?.value || "";
          const noteVal = (manualNoteIn?.value || "").trim();
          const chosenPrice = pendingManualPrice;
          pendingManualPrice = undefined;
          const sid = activeStoreId();
          const resolved = pickedAisle
            ? { aisleId: pickedAisle, verified: true }
            : resolveAisle(name, product?.categories_tags || [], sid, u);
          const noteParts = [noteVal, product?.quantity, product?.brands && !/^(offline example|uk staple|uk reported price|uk guide)$/i.test(product.brands) ? product.brands : ""].filter(Boolean);
          const ok = addSmartItems([{
            name,
            qty: q,
            unit: u,
            aisleId: resolved.aisleId,
            verified: resolved.verified,
            productCode: String(product?.code || ""),
            ...(noteParts.length ? { note: noteParts.join(" · ") } : {}),
            ...(typeof chosenPrice === "number" ? { price: chosenPrice } : typeof product?._livePrice === "number" ? { price: product._livePrice } : {}),
          }]);
          if (!ok) return false;
          manualFormEl.reset();
          manualLookupResults.replaceChildren();
          manualLookupStatus.textContent = "";
          if (manualStatusEl) manualStatusEl.textContent = `Added “${name}” to ${aisleTitleFor(resolved.aisleId)}.`;
          toast(`Added “${name}” → ${aisleTitleFor(resolved.aisleId)}`);
          manualNameIn.focus();
          return true;
        },
        onAddCustom: (typed) => {
          const clean = String(typed || "").trim();
          if (!clean) return false;
          manualNameIn.value = clean;
          const dup = findDuplicateOnActiveList(clean);
          if (dup) {
            const msg = `“${dup.item.name}” is already in ${dup.sec.title}.`;
            if (manualStatusEl) manualStatusEl.textContent = msg;
            toast(msg);
            return false;
          }
          if (typeof manualFormEl.requestSubmit === "function") manualFormEl.requestSubmit();
          else manualFormEl.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
          return true;
        },
      });
    }
    const manualCheckBtn = btn("Check live UK prices", async () => {
      const q = (manualNameIn?.value || "").trim();
      if (q.length < 2) {
        manualLookupStatus.textContent = "Type item name above first.";
        manualNameIn?.focus();
        return;
      }
      if (!navigator.onLine) {
        manualLookupStatus.textContent = "Offline — using local UK price estimates.";
        return;
      }
      const sid = activeStoreId();
      manualLookupStatus.textContent = `Checking live UK prices for “${q}”…`;
      manualLookupResults.replaceChildren();
      const { matches, summary } = await fetchLivePrices({ query: q, shopId: sid });
      if (!matches.length) {
        manualLookupStatus.textContent = `No recent crowd-sourced UK reports for “${q}” yet.`;
        return;
      }
      manualLookupStatus.textContent = summary
        ? `${matches.length} UK report${matches.length === 1 ? "" : "s"} · median £${summary.medianPrice.toFixed(2)}. Tap to apply:`
        : `${matches.length} live UK price report${matches.length === 1 ? "" : "s"}. Tap to apply:`;
      manualLookupResults.replaceChildren(
        ...matches.slice(0, 5).map((m) => {
          const rowBtn = make("button", {
            type: "button",
            className: `am-price-pick${pendingManualPrice === m.price ? " picked" : ""}`,
            onclick: () => {
              pendingManualPrice = m.price;
              manualLookupResults.querySelectorAll(".am-price-pick").forEach((b) => b.classList.remove("picked"));
              rowBtn.classList.add("picked");
              if (manualNoteIn && !manualNoteIn.value.trim()) {
                manualNoteIn.value = [m.store, m.quantity].filter(Boolean).join(" · ");
              }
              toast(`Will save live price £${m.price.toFixed(2)} (${m.store})`);
            },
          },
            make("span", { className: "am-price-pick-copy" },
              make("strong", { textContent: m.name + (m.quantity ? ` (${m.quantity})` : "") }),
              make("small", { textContent: formatLiveSource(m) })
            ),
            make("span", { className: "am-price-pick-val", textContent: `£${m.price.toFixed(2)}` })
          );
          return rowBtn;
        })
      );
    }, "list-btn", { style: "margin-top:.45rem" });
    manualPanel.append(manualCheckBtn, manualLookupStatus, manualLookupResults);
    hubDetails = make("div", { className: "am-hub-details", hidden: true }, manualPanel);
  }

  const addHub = make("div", { className: "am-add-hub", id: "amAddHub", hidden: true },
    make("div", { className: "am-add-hub-head" },
      make("h3", { textContent: "Add items manually" }),
    ),
    quickAddMount,
    quickTypoHint
  );

  if (browsePanel) browsePanel.remove();

  // Clean list footer actions: Clear ticked items (with Undo) + Untick everything (with confirm + Undo)
  const clearTickedBtn = btn("Clear ticked", () => {
    const list = activeList();
    const done = doneSet();
    const n = doneCount();
    if (!n) return;
    const before = JSON.stringify(list);
    for (const sec of list.sections) {
      sec.items = sec.items.filter((it) => !done.has(itemKey(sec.id, it.name)));
    }
    done.clear();
    list.done = [];
    aisleIndex = -1;
    persistDone();
    redrawAll();
    toast(`Cleared ${n} ticked item${n === 1 ? "" : "s"}`, () => {
      Object.assign(list, JSON.parse(before));
      list._done = null;
      redrawAll();
    });
  }, "ghost-btn");
  clearTickedBtn.hidden = true;

  const safeResetBtn = btn("Untick everything", () => {
    const list = activeList();
    const n = doneCount();
    if (!n) { toast("Nothing is ticked off yet."); return; }
    const before = JSON.stringify(list);
    showConfirm(
      "Untick everything?",
      `Resets all ${n} ticked item${n === 1 ? "" : "s"} on “${list.name}” so you can shop this list again.`,
      "Untick all",
      () => {
        doneSet().clear();
        list.done = [];
        lastSummaryListKey = "";
        aisleIndex = -1;
        persistDone();
        redrawAll();
        toast("Ticks cleared", () => {
          Object.assign(list, JSON.parse(before));
          list._done = null;
          redrawAll();
        });
      }
    );
  }, "ghost-btn", { id: "amResetSafe" });

  const listShareBtn = btn("Share list", () => {
    if (typeof window._amOpenShareList === "function") window._amOpenShareList();
  }, "ghost-btn", { id: "amListShareBtn" });

  const listFooterActions = make("div", { className: "am-list-footer" },
    listShareBtn,
    clearTickedBtn,
    safeResetBtn
  );

  function syncListFooterActions() {
    const totalN = totalItems();
    const doneN = doneCount();
    listShareBtn.hidden = totalN === 0;
    clearTickedBtn.hidden = doneN === 0;
    if (doneN > 0) clearTickedBtn.textContent = `Clear ticked (${doneN})`;
    safeResetBtn.hidden = totalN === 0;
    listFooterActions.hidden = activeListSubtab !== "list" || totalN === 0;
  }

  const jumpToManualAdd = (prefill = "") => {
    const term = String(prefill || productSearch?.value || "").trim();
    if (term && quickAddWidget?.input && !quickAddWidget.input.value.trim()) {
      quickAddWidget.input.value = term;
    }
    (browseWrap || addHub).scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => (productSearch || quickAddWidget?.input)?.focus(), 80);
  };
  const browseWrap = browsePanel ? make("div", { className: "am-add-hub am-unified-add", id: "amBrowseWrap" },
    browsePanel
  ) : null;
  if (browsePanel?.querySelector("h3")) browsePanel.querySelector("h3").remove();
  if (browsePanel) {
    browsePanel.classList.add("am-unified-add-panel");
    const catalogNote = browsePanel.querySelector(".catalog-note");
    if (catalogNote) catalogNote.textContent = "Prices are estimates unless marked Live · not live stock";
    const controls = browsePanel.querySelector(".catalog-controls");
    if (controls && productSearch && supermarketSelect) {
      const qtyBox = controls.querySelector(".catalog-quantity");
      if (qtyBox) qtyBox.remove();
      controls.replaceChildren(
        productSearch,
        supermarketSelect
      );
    }
    const addHead = make("div", { className: "am-add-hub-head" },
      make("h3", { textContent: "＋ Add items" }),
      detailsToggleBtn
    );
    browsePanel.prepend(addHead);
    // First-time coach hint: dismissible, remembered, never blocks the field.
    let addHintSeen = false;
    try { addHintSeen = localStorage.getItem("aislemate-add-items-hint-v1") === "1"; } catch {}
    const addHint = make("div", { className: "am-add-first-hint", hidden: addHintSeen, role: "note" },
      make("span", { textContent: "👋 New here? This is where you add things — type “milk”, “eggs”, anything you need." }),
      btn("Got it", () => {
        addHint.hidden = true;
        try { localStorage.setItem("aislemate-add-items-hint-v1", "1"); } catch {}
        productSearch?.focus();
      }, "")
    );
    addHead.after(addHint);
    if (productSearch) {
      productSearch.placeholder = "Search or add an item…";
      productSearch.setAttribute("aria-label", "Search or add an item");
      productSearch.setAttribute("enterkeyhint", "search");
      productSearch.autocomplete = "off";
      const searchRow = make("div", { className: "am-add-search-row" });
      const searchIcon = make("span", { className: "am-add-search-icon", ariaHidden: "true" });
      searchIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;
      productSearch.before(searchRow);
      searchRow.append(searchIcon, productSearch);
      productSearch.addEventListener("focus", () => {
        setTimeout(() => productSearch.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
      });
    }
    const catalogNoteEl = browsePanel.querySelector(".catalog-note");
    if (catalogNoteEl) catalogNoteEl.remove();
    const captureCaption = make("div", { className: "am-capture-caption", textContent: "Quick capture (Voice, Photo, Barcode)" });
    browsePanel.append(captureCaption, quickToolbar, usualsCard);
    if (hubDetails) browsePanel.append(hubDetails);
    productSearch?.addEventListener("input", () => {
      renderUsualsCard({ force: true });
      if (!String(productSearch.value || "").trim()) {
        document.querySelectorAll(".am-unified-add .am-live-strip").forEach((el) => el.remove());
      }
    });
  }

  let addItemsSession = null;
  const addSessionRows = make("div", { id: "amAddSessionRows" });
  const addSessionEmpty = make("p", { className: "catalog-status", textContent: "Items added or changed in this session will appear here." });
  const addSessionReview = make("section", { className: "add-panel am-session-review", id: "amAddSessionReview", ariaLabel: "Items changed this session" },
    make("h3", { id: "amAddSessionTitle", textContent: "This session" }),
    make("p", { className: "catalog-status", textContent: "Changes are saved to your list immediately." }),
    addSessionEmpty,
    addSessionRows
  );
  function syncAddItemsReview() {
    const list = activeList();
    if (viewList.hidden || activeListSubtab !== "add" || list._isPlaceholder) {
      addItemsSession = null;
      addSessionRows.replaceChildren();
      addSessionEmpty.hidden = false;
      return;
    }
    if (!addItemsSession || addItemsSession.listId !== list.id) {
      addItemsSession = ShoppingCore.createAddItemsSession(list);
    }
    const entries = addItemsSession.sync(list);
    const focused = document.activeElement;
    const focusedLabel = addSessionRows.contains(focused) ? focused.getAttribute("aria-label") : null;
    addSessionRows.replaceChildren(...entries.map(({ section, item }) => renderReviewListRow(section, item)));
    addSessionEmpty.hidden = entries.length > 0;
    if (focusedLabel) {
      [...addSessionRows.querySelectorAll("[aria-label]")].find((el) => el.getAttribute("aria-label") === focusedLabel)?.focus();
    }
  }

  addDrawer = make("div", { className: "am-add-drawer", id: "amAddDrawer" },
    ...(browseWrap ? [browseWrap] : []),
    addSessionReview,
    addHub,
    ...(!browsePanel ? [usualsCard] : []),
    favBox
  );
  syncAddDrawer();

  let lastListRemoved = null;
  let listUndoTimer = null;
  let listUndoFor = null;
  const listUndoBanner = make("div", { className: "am-list-undo", hidden: true, role: "status" });
  function clearListUndo() {
    lastListRemoved = null;
    listUndoFor = null;
    if (listUndoTimer) { clearTimeout(listUndoTimer); listUndoTimer = null; }
    listUndoBanner.hidden = true;
    listUndoBanner.replaceChildren();
  }
  function syncListUndo() {
    if (!lastListRemoved) {
      if (listUndoTimer) { clearTimeout(listUndoTimer); listUndoTimer = null; }
      listUndoFor = null;
      listUndoBanner.hidden = true;
      listUndoBanner.replaceChildren();
      return;
    }
    // 8s auto-expire, once per removal; expiry clears state so
    // renderFullList()/syncListUndo() cannot resurrect the banner.
    if (listUndoFor !== lastListRemoved) {
      listUndoFor = lastListRemoved;
      if (listUndoTimer) clearTimeout(listUndoTimer);
      const removal = lastListRemoved;
      listUndoTimer = setTimeout(() => {
        listUndoTimer = null;
        if (lastListRemoved === removal) clearListUndo();
      }, 8000);
    }
    listUndoBanner.hidden = false;
    const itemName = lastListRemoved.item.name;
    const undoBtn = btn("Undo", () => {
      if (!lastListRemoved) return;
      const curList = activeList();
      const sec = curList.sections.find((s) => s.id === lastListRemoved.secId) || curList.sections[0];
      if (sec) {
        const at = Math.min(Math.max(0, lastListRemoved.idx), sec.items.length);
        sec.items.splice(at, 0, lastListRemoved.item);
        if (Array.isArray(lastListRemoved.prevMeals)) {
          curList.meals = Array.isArray(curList.meals) ? curList.meals : [];
          for (const pm of lastListRemoved.prevMeals) {
            if (pm && !curList.meals.some((m) => m.id === pm.id)) curList.meals.push(pm);
          }
        }
        if (lastListRemoved.wasDone) doneSet().add(itemKey(sec.id, lastListRemoved.item.name));
        persistDone();
        saveStore();
        redrawAll();
      }
      clearListUndo();
    }, "am-undo-back-btn");
    undoBtn.setAttribute("aria-label", `Undo removing ${itemName}`);
    const confirmBtn = btn("✓ Confirm", () => clearListUndo(), "am-undo-confirm-btn");
    confirmBtn.setAttribute("aria-label", "Dismiss");
    listUndoBanner.replaceChildren(
      make("span", { textContent: `🗑 Removed — ${itemName}` }),
      make("div", { className: "am-list-undo-actions" }, undoBtn, confirmBtn)
    );
  }
  const listFullSubBtn = make("button", {
    type: "button",
    className: "am-subtab-btn active",
    textContent: "📋 Full list",
  });
  listFullSubBtn.dataset.listSub = "list";
  const listAddSubBtn = make("button", {
    type: "button",
    className: "am-subtab-btn",
    textContent: "＋ Add items",
  });
  listAddSubBtn.dataset.listSub = "add";
  const listSubtabsBar = make("div", { className: "am-recipe-subtabs am-list-subtabs", role: "tablist", ariaLabel: "List view sections" },
    listFullSubBtn,
    listAddSubBtn
  );
  const listForgotBtn = btn("+ Forgot to add something?", () => {
    switchListSubtab("add", { focusSearch: true });
  }, "am-forgot-btn", { id: "amListForgotBtn" });
  const listForgotBar = make("div", { className: "am-list-forgot-bar", id: "amListForgotBar", hidden: true },
    listForgotBtn
  );
  const listAddEmptyCard = make("div", { className: "add-panel", id: "amListAddEmpty", hidden: true },
    make("p", { className: "catalog-status", style: "margin:0 0 .65rem", textContent: "Create or select a shopping list first before adding items." }),
    btn("Go to Full list", () => switchListSubtab("list"), "list-btn")
  );
  function syncListSubtabUI() {
    const count = totalItems();
    const hasList = isAddDrawerVisible();
    if (activeListSubtab === "add") addSessionReview.append(listUndoBanner);
    else viewList.insertBefore(listUndoBanner, fullList);
    listFullSubBtn.textContent = count > 0 ? `📋 Full list (${count})` : "📋 Full list";
    listFullSubBtn.classList.toggle("active", activeListSubtab === "list");
    listAddSubBtn.classList.toggle("active", activeListSubtab === "add");
    listFullSubBtn.setAttribute("aria-selected", String(activeListSubtab === "list"));
    listAddSubBtn.setAttribute("aria-selected", String(activeListSubtab === "add"));

    syncAddDrawer();
    listAddEmptyCard.hidden = activeListSubtab !== "add" || hasList;
    listForgotBar.hidden = activeListSubtab !== "list" || !hasList || count === 0;
    searchBar.hidden = activeListSubtab !== "list" || count === 0;
    fullList.hidden = activeListSubtab !== "list";
    listUndoBanner.hidden = !lastListRemoved;
    renderBudgetBar();
    syncListFooterActions();
  }
  function switchListSubtab(tab, { focusSearch = false } = {}) {
    activeListSubtab = tab === "add" ? "add" : "list";
    try { sessionStorage.setItem("aislemate-active-list-subtab-v1", activeListSubtab); } catch {}
    syncAddItemsReview();
    syncListSubtabUI();
    if (activeListSubtab === "add") {
      renderUsualsCard({ force: true });
      renderFavouritesBar();
      if (focusSearch) {
        try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
        setTimeout(() => (productSearch || quickAddWidget?.input)?.focus(), 120);
      }
    }
  }
  listSubtabsBar.onclick = (e) => {
    const target = e.target.closest(".am-subtab-btn");
    if (target?.dataset?.listSub) switchListSubtab(target.dataset.listSub);
  };
  window._amSwitchListSubtab = switchListSubtab;

  // Mount in clean subtabs: segmented bar -> Add items drawer -> Full list summary, filter, undo, list, forgot button, footer
  viewList.append(
    listSubtabsBar,
    addDrawer,
    listAddEmptyCard,
    budgetBox,
    searchBar,
    listUndoBanner,
    fullList,
    listForgotBar,
    listFooterActions
  );
  syncListSubtabUI();

  // Refresh budget/favourites/footer (and apply any chosen live price) when manualForm is submitted
  const manualForm = $("#manualForm");
  if (manualForm) {
    manualForm.addEventListener("submit", () => {
      if (!viewList.hidden && addDrawer && !addDrawer.hidden) addPanelOpen = true;
      const addedName = ($("#manualName")?.value || "").trim();
      const chosenPrice = pendingManualPrice;
      pendingManualPrice = undefined;
      setTimeout(() => {
        if (typeof chosenPrice === "number" && addedName) {
          const norm = ShoppingCore.normalizeName(addedName);
          for (const sec of activeList().sections) {
            const match = sec.items.find((it) => ShoppingCore.normalizeName(it.name) === norm);
            if (match) {
              match.price = chosenPrice;
              break;
            }
          }
          saveStore();
        }
        const manualBox = $("#manualForm")?.closest(".add-panel");
        manualBox?.querySelectorAll(".am-price-lookup").forEach((el) => el.replaceChildren());
        manualBox?.querySelectorAll(".catalog-status:not(#manualStatus)").forEach((el) => { el.textContent = ""; });
        if (manualNameIn && !manualNameIn.value.trim()) {
          manualAddWidget?.clear(manualStatusEl?.textContent || "");
        }
        syncAddDrawer();
        renderBudgetBar();
        renderFavouritesBar();
        renderFullList();
        syncListFooterActions();
      }, 20);
    }, { capture: true });
  }

  // ---------- LIVE UK PRICE INTEGRATION IN BROWSE PRODUCTS ----------
  if (productResults) {
    const baseRenderProducts = typeof renderProductResults === "function" ? renderProductResults : null;
    const uomLabel = (u) => (u === "l" ? "litres" : u);
    const formatQtyDisplay = (qty) => (ShoppingCore.formatQtyValue ? ShoppingCore.formatQtyValue(qty) : String(qty));
    const unitStepCfg = (u) => (ShoppingCore.getUnitStepConfig ? ShoppingCore.getUnitStepConfig(u) : { unit: u || "each", step: 1, defaultQty: 1, decimals: 0 });
    const stepQty = (qty, u, dir) => (ShoppingCore.stepItemQty ? ShoppingCore.stepItemQty(qty, u, dir) : Math.max(0, (Number(qty) || 1) + dir));
    const convertQty = (qty, fromU, toU) => (ShoppingCore.convertQtyForUnitChange ? ShoppingCore.convertQtyForUnitChange(qty, fromU, toU) : (Number(qty) || 1));

    const findListItemForProduct = (product, name) => {
      const list = activeList();
      if (!list || list._isPlaceholder) return null;
      const code = String(product?.code || "").trim();
      const norm = ShoppingCore.normalizeName(name);
      for (const sec of list.sections || []) {
        for (const it of sec.items || []) {
          if (code && it.productCode) {
            if (String(it.productCode).trim() === code) return { sec, item: it };
          } else if (ShoppingCore.normalizeName(it.name) === norm) {
            return { sec, item: it };
          }
        }
      }
      return null;
    };

    const cardSyncFns = new Set();
    const syncAllProductCardControls = () => {
      for (const fn of cardSyncFns) {
        try { fn(); } catch (_) {}
      }
    };
    window._amSyncProductCards = syncAllProductCardControls;

    const syncProductCardControl = (card, product, name) => {
      if (!card) return;
      const found = findListItemForProduct(product, name);
      const existingBar = card.querySelector(".am-catalog-qtybar");
      if (!found) {
        card.classList.remove("is-added");
        if (existingBar) existingBar.remove();
        return;
      }
      const { item } = found;
      card.classList.add("is-added");
      const currentUnit = item.unit || "each";
      const currentQty = Number(item.qty) || 0;
      const cfg = unitStepCfg(currentUnit);
      const willRemove = stepQty(currentQty, currentUnit, -1) <= 0;

      const bar = existingBar || make("div", { className: "am-catalog-qtybar", role: "group", ariaLabel: `Quantity and unit for ${name}` });
      let sel = bar.querySelector(".am-uom-select");
      let minusBtn = bar.querySelector(".am-qty-step-btn.minus");
      let valEl = bar.querySelector(".am-qty-step-val");
      let plusBtn = bar.querySelector(".am-qty-step-btn.plus");

      const refreshBarUI = () => {
        const latest = findListItemForProduct(product, name);
        if (!latest) {
          card.classList.remove("is-added");
          bar.remove();
          return;
        }
        const u = latest.item.unit || "each";
        const q = Number(latest.item.qty) || 0;
        const c = unitStepCfg(u);
        const rm = stepQty(q, u, -1) <= 0;
        if (![...sel.options].some((opt) => opt.value === u)) sel.add(new Option(uomLabel(u), u));
        sel.value = u;
        valEl.textContent = formatQtyDisplay(q);
        minusBtn.classList.toggle("is-remove", rm);
        minusBtn.setAttribute("aria-label", rm ? `Remove ${name} from list` : `Decrease ${name} by ${c.step} ${uomLabel(u)}`);
        minusBtn.title = rm ? "Remove from list" : `-${c.step} ${uomLabel(u)}`;
        plusBtn.setAttribute("aria-label", `Increase ${name} by ${c.step} ${uomLabel(u)}`);
        plusBtn.title = `+${c.step} ${uomLabel(u)}`;
      };

      const applyQtyAndUnit = (nextQty, nextUnit, isUnitSwitch = false) => {
        const latest = findListItemForProduct(product, name);
        if (!latest) {
          syncAllProductCardControls();
          return;
        }
        if (nextQty <= 0) {
          const snapshot = {
            secId: latest.sec.id,
            item: { ...latest.item },
            wasTicked: doneSet().delete(itemKey(latest.sec.id, latest.item.name)),
          };
          const idx = latest.sec.items.indexOf(latest.item);
          if (idx >= 0) latest.sec.items.splice(idx, 1);
          persistDone();
          updateHeader();
          renderBudgetBar();
          renderFullList();
          syncListFooterActions();
          if (productStatus) productStatus.textContent = `Removed “${name}” from ${latest.sec.title}.`;
          syncAllProductCardControls();
          toast(`Removed “${name}”`, () => {
            const targetSec = activeList().sections.find((s) => s.id === snapshot.secId) || activeList().sections[0];
            if (!targetSec) return;
            targetSec.items.push(snapshot.item);
            if (snapshot.wasTicked) doneSet().add(itemKey(targetSec.id, snapshot.item.name));
            persistDone();
            updateHeader();
            renderBudgetBar();
            renderFullList();
            syncListFooterActions();
            syncAllProductCardControls();
            if (productStatus) productStatus.textContent = `Restored “${name}” to ${targetSec.title}.`;
          }, "Undo");
          return;
        }
        const prevQty = latest.item.qty;
        const prevUnit = latest.item.unit;
        latest.item.qty = nextQty;
        latest.item.unit = nextUnit;
        // More needed than ticked off = back on the list (unit switch alone won't untick)
        ShoppingCore.untickIfQtyIncreased?.(activeList(), latest.sec.id, latest.item.name, prevQty, prevUnit, nextQty, nextUnit);
        if (Array.isArray(latest.item.sources) && latest.item.sources.length) {
          if (isUnitSwitch) {
            latest.item.sources = latest.item.sources.map((s) =>
              s && s.type === "meal" ? { ...s, unit: nextUnit, qty: nextQty } : { ...s, unit: nextUnit }
            );
          }
          if (ShoppingCore?.syncSources) {
            latest.item.sources = ShoppingCore.syncSources(latest.item).sources;
          }
        }
        saveStore();
        updateHeader();
        renderBudgetBar();
        renderFullList();
        syncListFooterActions();
        if (productStatus) {
          productStatus.textContent = isUnitSwitch
            ? `Updated “${name}” to ${formatQtyDisplay(nextQty)} ${uomLabel(nextUnit)}.`
            : `Updated “${name}” → ${formatQtyDisplay(nextQty)} ${uomLabel(nextUnit)}.`;
        }
        refreshBarUI();
      };

      if (!sel) {
        sel = make("select", { className: "am-uom-select", ariaLabel: `Unit for ${name}` },
          ...UNITS.map((u) => new Option(uomLabel(u), u))
        );
        sel.addEventListener("change", () => {
          const latest = findListItemForProduct(product, name);
          if (!latest) return;
          const prevUnit = latest.item.unit || "each";
          const nextUnit = sel.value || "each";
          const converted = convertQty(latest.item.qty, prevUnit, nextUnit);
          applyQtyAndUnit(converted, nextUnit, true);
        });

        minusBtn = make("button", { type: "button", className: "am-qty-step-btn minus", textContent: "−" });
        minusBtn.addEventListener("click", () => {
          const latest = findListItemForProduct(product, name);
          if (!latest) return;
          const u = latest.item.unit || "each";
          applyQtyAndUnit(stepQty(latest.item.qty, u, -1), u);
        });

        valEl = make("span", { className: "am-qty-step-val", ariaLive: "polite" });

        plusBtn = make("button", { type: "button", className: "am-qty-step-btn plus", textContent: "+" });
        plusBtn.addEventListener("click", () => {
          const latest = findListItemForProduct(product, name);
          if (!latest) return;
          const u = latest.item.unit || "each";
          applyQtyAndUnit(stepQty(latest.item.qty, u, 1), u);
        });

        const stepper = make("div", { className: "am-qty-stepper" }, minusBtn, valEl, plusBtn);
        bar.append(sel, stepper);
        card.append(bar);
      }

      if (![...sel.options].some((opt) => opt.value === currentUnit)) sel.add(new Option(uomLabel(currentUnit), currentUnit));
      sel.value = currentUnit;
      valEl.textContent = formatQtyDisplay(currentQty);
      minusBtn.classList.toggle("is-remove", willRemove);
      minusBtn.setAttribute("aria-label", willRemove ? `Remove ${name} from list` : `Decrease ${name} by ${cfg.step} ${uomLabel(currentUnit)}`);
      minusBtn.title = willRemove ? "Remove from list" : `-${cfg.step} ${uomLabel(currentUnit)}`;
      plusBtn.setAttribute("aria-label", `Increase ${name} by ${cfg.step} ${uomLabel(currentUnit)}`);
      plusBtn.title = `+${cfg.step} ${uomLabel(currentUnit)}`;
    };

    const baseAddProduct = typeof addProductToList === "function" ? addProductToList : null;
    if (baseAddProduct) {
      addProductToList = (product, name) => {
        if (!viewList.hidden && addDrawer && !addDrawer.hidden) addPanelOpen = true;
        const ok = baseAddProduct(product, name);
        if (!ok) {
          syncAllProductCardControls();
          return false;
        }
        if (typeof product?._livePrice === "number" && Number.isFinite(product._livePrice)) {
          const norm = ShoppingCore.normalizeName(name);
          for (const sec of activeList().sections) {
            const it = sec.items.find((x) => ShoppingCore.normalizeName(x.name) === norm && (!product.code || x.productCode === String(product.code)));
            if (it) {
              it.price = product._livePrice;
              saveStore();
              renderFullList();
              break;
            }
          }
        }
        syncAddDrawer();
        renderBudgetBar();
        syncAllProductCardControls();
        toast(`Added ${name}${typeof product?._livePrice === "number" ? ` (£${product._livePrice.toFixed(2)})` : ""}`);
        return true;
      };
    }

    const baseAddCustomFromBrowse = typeof window._amAddCustomToActiveList === "function" ? window._amAddCustomToActiveList : null;
    if (baseAddCustomFromBrowse) {
      window._amAddCustomToActiveList = (rawText, opts) => {
        if (!viewList.hidden && addDrawer && !addDrawer.hidden) addPanelOpen = true;
        const ok = baseAddCustomFromBrowse(rawText, opts);
        if (!ok) return false;
        syncAddDrawer();
        renderBudgetBar();
        renderFavouritesBar();
        syncAllProductCardControls();
        return true;
      };
    }

    const enhanceBrowseResults = ({ query = "", matches = [], listEl = productResults, statusEl = productStatus } = {}) => {
      const seq = ++productLiveSeq;
      cardSyncFns.clear();
      const targetList = listEl || productResults;
      const cards = [...targetList.querySelectorAll(".am-ap-row:not(.am-ap-custom-btn)")];
      const shown = Array.isArray(matches) ? matches : [];

      cards.forEach((card, idx) => {
        const prod = shown[idx];
        if (!prod) return;
        const pName = String(prod.product_name || prod.product_name_en || "").trim();
        const priceHost = card.querySelector(".am-ap-copy") || card.querySelector(".am-ap-meta-row") || card;
        const existingPrices = card.querySelectorAll(".price");
        if (existingPrices.length > 1) {
          for (let i = 1; i < existingPrices.length; i++) existingPrices[i].remove();
        }
        let pr = card.querySelector(".price");
        if (!pr) {
          const est = estimatePrice({ name: pName, aisleId: prod.aisleId || productAisleId(prod), quantity: prod.quantity, _estPrice: prod._estPrice });
          pr = make("small", {
            className: "price",
            textContent: `~£${est.unit.toFixed(2)} est.`,
          });
          priceHost.append(pr);
        } else if (pr.textContent.startsWith("~") && !pr.textContent.includes("est.")) {
          pr.textContent = `${pr.textContent} est.`;
        }
        const syncFn = () => syncProductCardControl(card, prod, pName);
        cardSyncFns.add(syncFn);
        syncFn();
      });

      const applyLiveCardPrice = (card, product, info) => {
        if (!card || !info) return;
        product._livePrice = info.latestPrice;
        product._livePriceInfo = info;
        const priceHost = card.querySelector(".am-ap-copy") || card.querySelector(".am-ap-meta-row") || card;
        let pr = card.querySelector(".price");
        if (!pr) {
          pr = make("small", { className: "price" });
          priceHost.append(pr);
        }
        pr.className = "price am-live-price";
        pr.textContent = `£${info.latestPrice.toFixed(2)}`;
        const metaRow = card.querySelector(".am-ap-meta-row");
        let meta = metaRow?.querySelector(".am-ap-meta");
        const srcText = `Live · ${formatLiveSource(info)}`;
        if (!meta && metaRow) {
          meta = make("span", { className: "am-ap-meta", textContent: srcText });
          metaRow.append(meta);
        } else if (meta && !meta.textContent.includes(srcText)) {
          meta.textContent = meta.textContent ? `${meta.textContent} · ${srcText}` : srcText;
        }
      };

      const sid = activeStoreId();
      const codes = shown.map((p) => String(p.code || "").replace(/\D/g, "")).filter((c) => c.length >= 6);
      const q = String(query || productSearch?.value || "").trim();

      shown.forEach((p, idx) => {
        const c = String(p.code || "").replace(/\D/g, "");
        const hit = c ? liveCodePriceCache.get(`${c}|${sid}`)?.data : null;
        if (hit) applyLiveCardPrice(cards[idx], p, hit);
      });

      if (!navigator.onLine || (!codes.length && q.length < 2)) return;
      fetchLivePrices({ codes, query: q, shopId: sid }).then(({ prices, matches: liveMatches, summary }) => {
        if (seq !== productLiveSeq) return;
        let liveCards = 0;
        const shownCodes = new Set();
        shown.forEach((p, idx) => {
          const c = String(p.code || "").replace(/\D/g, "");
          if (c) shownCodes.add(c);
          const info = c ? prices[c] : null;
          if (info) {
            applyLiveCardPrice(cards[idx], p, info);
            liveCards++;
          }
        });

        document.querySelectorAll(".am-unified-add .am-live-strip, .am-ap-results .am-live-strip").forEach((el) => el.remove());
        if (liveCards > 0 && statusEl && !statusEl.textContent.includes("live ")) {
          statusEl.textContent += ` · ${liveCards} live ${activeStoreName(sid)} price${liveCards === 1 ? "" : "s"} found.`;
        }
      });
    };

    window._amEnhanceBrowseResults = enhanceBrowseResults;
    if (baseRenderProducts) {
      renderProductResults = (list) => {
        baseRenderProducts(list);
        const sid = activeStoreId();
        const named = (list || []).filter((x) => String(x.product_name || x.product_name_en || "").trim() && (!ProductCatalog.matchesStoreFilter || ProductCatalog.matchesStoreFilter(x, sid, RETAILERS)));
        const ranked = ProductCatalog.rank(named, productSearch.value.trim(), productStoreMatches);
        const collapsed = ProductCatalog.rankCollapsedResults
          ? ProductCatalog.rankCollapsedResults(ranked.length ? ranked : named, productSearch.value.trim(), productStoreMatches)
          : (ranked.length ? ranked : named);
        enhanceBrowseResults({
          query: productSearch.value.trim(),
          matches: collapsed,
          listEl: productResults,
          statusEl: productStatus,
        });
      };
    }
  }

  // ---------- GAMIFICATION: AUDIO-HAPTIC FEEDBACK, CONFETTI & MILESTONES (NO TIMERS) ----------
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTrolleyTone(type = "ding") {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const t = ctx.currentTime;
      if (type === "ding") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, t);
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      } else if (type === "aisle_clear") {
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t + idx * 0.06);
          gain.gain.setValueAtTime(0.13, t + idx * 0.06);
          gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.28);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + idx * 0.06);
          osc.stop(t + idx * 0.06 + 0.3);
        });
      } else if (type === "fanfare") {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, t + idx * 0.08);
          gain.gain.setValueAtTime(0.14, t + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + idx * 0.08);
          osc.stop(t + idx * 0.08 + 0.38);
        });
      } else if (type === "untick") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(392, t);
        osc.frequency.exponentialRampToValueAtTime(311.13, t + 0.08);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      }
    } catch {}
  }

  function hapticTick(type = "tick") {
    try {
      if (!navigator.vibrate) return;
      if (type === "tick") navigator.vibrate(15);
      else if (type === "aisle_clear") navigator.vibrate([25, 35, 45]);
      else if (type === "fanfare") navigator.vibrate([35, 30, 45, 30, 60]);
    } catch {}
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function isCelebrationsEnabled() {
    return store.showCelebrations !== false;
  }

  function launchConfetti(opts = {}) {
    if (!isCelebrationsEnabled() || prefersReducedMotion()) return;
    try {
      const existing = $(".am-confetti-canvas");
      if (existing) {
        if (opts.force) existing.remove();
        else return;
      }
      const isMini = opts.spread === "mini";
      const count = Number(opts.count) || (isMini ? 28 : 84);
      const duration = isMini ? 1650 : 2700;
      const canvas = document.createElement("canvas");
      canvas.className = "am-confetti-canvas";
      canvas.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;";
      document.body.append(canvas);
      const ctx = canvas.getContext("2d");
      if (!ctx) { canvas.remove(); return; }
      const width = (canvas.width = window.innerWidth);
      const height = (canvas.height = window.innerHeight);
      const colors = ["#146B46", "#7BD8AB", "#D2ECD9", "#B86800", "#F2B463", "#FFD700", "#FFFFFF"];
      const particles = Array.from({ length: count }, () => ({
        x: isMini ? width * (0.2 + Math.random() * 0.6) : Math.random() * width,
        y: isMini ? -8 - Math.random() * 20 : -10 - Math.random() * 50,
        w: (isMini ? 5 : 6) + Math.random() * 7,
        h: (isMini ? 7 : 8) + Math.random() * 10,
        vx: (Math.random() - 0.5) * (isMini ? 4.5 : 4.2),
        vy: (isMini ? 2.8 : 2.3) + Math.random() * 3.4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        color: colors[Math.floor(Math.random() * colors.length)],
        opacity: 1,
      }));
      let start = null;
      function step(now) {
        if (!start) start = now;
        const elapsed = now - start;
        ctx.clearRect(0, 0, width, height);
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vrot;
          const fadeStart = duration * 0.62;
          if (elapsed > fadeStart) p.opacity = Math.max(0, 1 - (elapsed - fadeStart) / (duration - fadeStart));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.opacity;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
        if (elapsed < duration) {
          requestAnimationFrame(step);
        } else {
          canvas.remove();
        }
      }
      requestAnimationFrame(step);
    } catch {}
  }

  let achievementTimer = null;
  function showAchievementBanner({ icon = "🏅", kicker = "Achievement unlocked", title = "", message = "", points = 0, tone = "mint" } = {}) {
    if (!isCelebrationsEnabled() || !title) return;
    try {
      clearTimeout(achievementTimer);
      $(".am-achievement-banner")?.remove();
      const banner = make("div", {
        className: `am-achievement-banner${tone === "gold" ? " tone-gold" : ""}`,
        role: "status",
        ariaLive: "polite",
        onclick: () => banner.remove(),
      },
        make("span", { className: "am-achievement-icon", textContent: icon, ariaHidden: "true" }),
        make("div", { className: "am-achievement-copy" },
          make("span", { className: "am-achievement-kicker", textContent: kicker }),
          make("strong", { className: "am-achievement-title", textContent: title }),
          message ? make("span", { className: "am-achievement-msg", textContent: message }) : null
        ),
        points > 0 ? make("span", { className: "am-achievement-pts", textContent: `+${points} pts` }) : null
      );
      document.body.append(banner);
      achievementTimer = setTimeout(() => {
        if (!banner.isConnected) return;
        banner.classList.add("is-leaving");
        setTimeout(() => banner.remove(), 240);
      }, 2800);
    } catch {}
  }

  const seenMilestonesByList = new Map();
  const tickStreakByList = new Map();
  function recordTickMomentum(listId, doneCount, totalCount) {
    if (!listId || !isCelebrationsEnabled()) return false;
    const now = Date.now();
    const prev = tickStreakByList.get(listId) || { count: 0, lastAt: 0 };
    const nextCount = now - prev.lastAt <= 25000 ? prev.count + 1 : 1;
    tickStreakByList.set(listId, { count: nextCount, lastAt: now });
    let seen = seenMilestonesByList.get(listId);
    if (!seen) { seen = new Set(); seenMilestonesByList.set(listId, seen); }
    if (nextCount === 5 && totalCount >= 6 && !seen.has(`${listId}:streak_5`)) {
      seen.add(`${listId}:streak_5`);
      playTrolleyTone("aisle_clear");
      hapticTick("aisle_clear");
      showAchievementBanner({
        icon: "⚡",
        kicker: "Streak unlocked",
        title: "Unstoppable!",
        message: "5 items bagged back-to-back.",
        points: 20,
        tone: "gold",
      });
      return true;
    }
    if (nextCount === 3 && totalCount >= 4 && doneCount < totalCount && !seen.has(`${listId}:streak_3`)) {
      seen.add(`${listId}:streak_3`);
      hapticTick("aisle_clear");
      showAchievementBanner({
        icon: "🔥",
        kicker: "Streak unlocked",
        title: "On a roll!",
        message: "3 items ticked in a row.",
        points: 10,
      });
      return true;
    }
    return false;
  }

  function celebrateAisleCleared(listId, aisleTitle, hasRemainingElsewhere) {
    if (!isCelebrationsEnabled()) return;
    const line = window.ShoppingCore?.pickRotatingLine?.("aisle_cleared") || "Aisle cleared! On to the next one.";
    if (hasRemainingElsewhere) {
      launchConfetti({ count: 26, spread: "mini" });
      showAchievementBanner({
        icon: "🧹",
        kicker: "Aisle cleared",
        title: `${aisleTitle || "Aisle"} done!`,
        message: line,
        points: 15,
      });
    }
  }

  function checkMilestone(listId, doneCount, totalCount) {
    if (!totalCount || doneCount <= 0) return false;
    const core = window.ShoppingCore;
    if (!core || typeof core.trolleyMilestone !== "function") return false;
    let seen = seenMilestonesByList.get(listId);
    if (!seen) { seen = new Set(); seenMilestonesByList.set(listId, seen); }

    const res = core.trolleyMilestone(doneCount, totalCount);
    if (!res || !res.milestone) {
      if (doneCount === 1 && totalCount >= 4 && !seen.has(`${listId}:first_item`)) {
        seen.add(`${listId}:first_item`);
        if (isCelebrationsEnabled()) {
          showAchievementBanner({
            icon: "🛒",
            kicker: "First pick",
            title: "Off the mark!",
            message: "First item in the trolley — nice start.",
            points: 5,
          });
          return true;
        }
      }
      return false;
    }

    const key = `${listId}:${res.milestone.id}`;
    if (seen.has(key)) return false;
    seen.add(key);

    if (!isCelebrationsEnabled()) {
      if (res.milestone.id === "complete") toast("All items ticked off.");
      return true;
    }

    if (res.milestone.id === "complete") {
      playTrolleyTone("fanfare");
      hapticTick("fanfare");
      launchConfetti({ count: 84, spread: "full", force: true });
      const stats = core.calculateShoppingRunStats?.({
        doneCount,
        totalCount,
        estimatedTotal: basketTotal(),
        budget: Number(store.budgets?.[listId]) || 0,
      });
      const isBudgetAce = stats?.badgeTitle === "Budget & Trolley Ace";
      showAchievementBanner({
        icon: isBudgetAce ? "🎯" : "🏆",
        kicker: "Shop complete",
        title: isBudgetAce ? "Budget & Trolley Ace!" : "Trolley Master!",
        message: res.milestone.message,
        points: res.milestone.bonusPts || 100,
        tone: "gold",
      });
    } else if (res.milestone.id === "final_stretch") {
      playTrolleyTone("aisle_clear");
      hapticTick("aisle_clear");
      launchConfetti({ count: 30, spread: "mini" });
      showAchievementBanner({
        icon: res.milestone.icon || "🏁",
        kicker: `${res.percent}% done`,
        title: res.milestone.title || "Final Stretch",
        message: res.milestone.message,
        points: res.milestone.bonusPts || 30,
        tone: "gold",
      });
    } else if (res.milestone.id === "halfway") {
      playTrolleyTone("aisle_clear");
      hapticTick("aisle_clear");
      launchConfetti({ count: 28, spread: "mini" });
      showAchievementBanner({
        icon: res.milestone.icon || "🎉",
        kicker: `${res.percent}% done`,
        title: res.milestone.title || "Halfway Hero",
        message: res.milestone.message,
        points: res.milestone.bonusPts || 25,
      });
    } else {
      playTrolleyTone("aisle_clear");
      hapticTick("tick");
      showAchievementBanner({
        icon: res.milestone.icon || "🚀",
        kicker: `${res.percent}% done`,
        title: res.milestone.title || "Good Start",
        message: res.milestone.message,
        points: res.milestone.bonusPts || 15,
      });
    }
    return true;
  }

  // ---------- 5a-extra. LIST CHANGE LOG BUTTON & MODAL ----------
  const listLogDialog = make("dialog", { id: "amListLogDialog", className: "am-dialog" });
  listLogDialog.setAttribute("aria-labelledby", "amListLogTitle");
  listLogDialog.addEventListener("click", (e) => {
    if (e.target === listLogDialog) listLogDialog.close();
  });
  document.body.append(listLogDialog);

  function formatChangeLogWhen(ts) {
    const t = Number(ts) || 0;
    if (!t) return "";
    const diffMs = Date.now() - t;
    if (diffMs < 60000) return "Just now";
    if (diffMs < 3600000) return `${Math.max(1, Math.floor(diffMs / 60000))}m ago`;
    const d = new Date(t);
    const today = new Date();
    const hhmm = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === today.toDateString()) return `Today ${hhmm}`;
    return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${hhmm}`;
  }

  function openListChangeLogDialog() {
    const list = activeList();
    if (!list) return;
    const rawLog = Array.isArray(list.changeLog) ? list.changeLog : [];
    const entries = (window.ShoppingCore?.normalizeChangeLog?.(rawLog) || rawLog.slice())
      .slice()
      .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    const myName = String(window.AisleHouseholdSync?.getMyDisplayName?.() || "").trim().toLowerCase();
    const closeBtn = btn("Close", () => listLogDialog.close(), "list-btn");
    closeBtn.style.minHeight = "48px";
    const body = make("div", { className: "am-log-list" });
    if (!entries.length) {
      body.append(make("p", { className: "catalog-status", textContent: "No changes yet" }));
    } else {
      for (const entry of entries) {
        const rawActor = String(entry.actor || "You").trim();
        const isMe = !rawActor || rawActor.toLowerCase() === "you" || (myName && rawActor.toLowerCase() === myName);
        const actorLabel = isMe ? "You" : rawActor.replace(/@.*/, "");
        body.append(
          make("div", { className: "am-log-row" },
            make("div", { className: "am-log-text", textContent: String(entry.text || "Updated list") }),
            make("div", { className: "am-log-meta", textContent: `${actorLabel}${entry.at ? ` · ${formatChangeLogWhen(entry.at)}` : ""}` })
          )
        );
      }
    }
    listLogDialog.replaceChildren(
      make("h3", { id: "amListLogTitle", textContent: `${list.name} · Changes` }),
      body,
      make("div", { className: "am-actions", style: "margin-top:.55rem" }, closeBtn)
    );
    if (!listLogDialog.open) listLogDialog.showModal();
    setTimeout(() => { try { closeBtn.focus(); } catch {} }, 10);
  }

  let listLogBtn = document.getElementById("amListLogBtn");
  if (!listLogBtn) {
    const listNameBtn = document.getElementById("listName");
    if (listNameBtn && listNameBtn.parentElement) {
      const wrap = make("div", { className: "am-list-switch-row" });
      listNameBtn.parentElement.insertBefore(wrap, listNameBtn);
      wrap.append(listNameBtn);
      listLogBtn = make("button", {
        type: "button",
        id: "amListLogBtn",
        ariaLabel: "View list change log",
        title: "View list change log",
        hidden: true,
        onclick: openListChangeLogDialog,
      });
      {
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", "20");
        svg.setAttribute("height", "20");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        const p1 = document.createElementNS(NS, "path");
        p1.setAttribute("d", "M3 12a9 9 0 1 0 3-6.7L3 8");
        const p2 = document.createElementNS(NS, "path");
        p2.setAttribute("d", "M3 3v5h5");
        const p3 = document.createElementNS(NS, "path");
        p3.setAttribute("d", "M12 7v5l3 2");
        svg.append(p1, p2, p3);
        listLogBtn.append(svg);
      }
      wrap.append(listLogBtn);
    }
  }
  window._amSyncListLogBtn = (list) => {
    if (!listLogBtn) return;
    const show = Boolean(list && !list._isPlaceholder);
    listLogBtn.hidden = !show;
  };
  {
    const curList = activeList?.();
    const curOwner = curList && window.AisleHouseholdSync?.getListOwnerInfo?.(curList.id);
    if (curList && !curList._isPlaceholder) window._amSyncListLogBtn(curList, curOwner);
  }


  // Long-press action sheet shared by List and Shop (tour) views.
  // "Didn't have" lives only in this modal, opened from the Shop aisle
  // view (owner, 31 Dec 2026) — no button on the Shop row (it took too
  // much row space), nothing on the List view, Edit / Delete only there
  // and on end-of-shop leftovers.
  const itemActionDialog = make("dialog", { id: "amItemActionDialog", className: "am-dialog" });
  itemActionDialog.setAttribute("aria-labelledby", "amItemActionTitle");
  document.body.append(itemActionDialog);

  const baseRemainingIn = remainingIn;
  remainingIn = (sec) => baseRemainingIn(sec).filter((it) => !isItemMissing(sec, it));

  function toggleItemMissing(sec, it, { onChanged, autoAdvance = true } = {}) {
    const list = activeList();
    if (!list || list._isPlaceholder || !sec || !it) return;
    const key = itemKey(sec.id, it.name);
    const miss = missingSet(list);
    const done = doneSet();
    const wasMissing = miss.has(key);
    const wasDone = done.has(key);
    if (wasMissing) {
      miss.delete(key);
      persistMissing(list);
      redrawAll();
      onChanged?.(false);
      toast(`↩ Back on the list — ${it.name}`, () => {
        missingSet(list).add(key);
        persistMissing(list);
        redrawAll();
      });
      return;
    }
    miss.add(key);
    if (wasDone) {
      done.delete(key);
      persistDone();
    }
    persistMissing(list);
    redrawAll();
    onChanged?.(true);
    toast(`Didn't have — ${it.name} (saved for later)`, () => {
      missingSet(list).delete(key);
      if (wasDone) {
        doneSet().add(key);
        persistDone();
      }
      persistMissing(list);
      redrawAll();
    });
    if (autoAdvance && !viewTour.hidden && aisleIndex >= 0) {
      const secs = sections();
      const curSec = secs[aisleIndex];
      if (curSec && curSec.id === sec.id && remainingIn(curSec).length === 0) {
        clearAutoSkip();
        autoSkipTimer = setTimeout(() => {
          autoSkipTimer = null;
          if (viewTour.hidden) return;
          const latestSecs = sections();
          const cur = latestSecs[aisleIndex];
          if (!cur || remainingIn(cur).length > 0) return;
          returnToMapOrFinish(latestSecs, cur.id, false);
        }, 380);
      }
    }
  }

  function createListFromMissing(sourceList, { finishSource = false, switchToNew = false } = {}) {
    const entries = getMissingEntries(sourceList);
    if (!entries.length) {
      toast("No out-of-stock items to move");
      return null;
    }
    const baseName = `Still to get — ${sourceList.name || "Shop"}`.slice(0, 72);
    const existingNames = new Set((store.lists || []).map((l) => String(l.name || "").toLowerCase()));
    let nextName = baseName;
    let n = 2;
    while (existingNames.has(nextName.toLowerCase())) {
      nextName = `${baseName.slice(0, 66)} (${n++})`;
    }
    const bySec = new Map();
    for (const { sec, it } of entries) {
      if (!bySec.has(sec.id)) {
        bySec.set(sec.id, { id: sec.id, title: sec.title, items: [] });
      }
      bySec.get(sec.id).items.push(JSON.parse(JSON.stringify(it)));
    }
    const newId = `l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newList = {
      id: newId,
      name: nextName,
      storeId: sourceList.storeId || activeStoreId(),
      meals: [],
      sections: [...bySec.values()],
      done: [],
      missing: [],
      aisleVersion: sourceList.aisleVersion || (typeof AISLE_VERSION !== "undefined" ? AISLE_VERSION : 1),
    };
    store.lists.push(newList);
    const movedKeys = new Set(entries.map((e) => e.key));
    const srcMiss = missingSet(sourceList);
    for (const k of movedKeys) srcMiss.delete(k);
    sourceList.missing = [...srcMiss];
    sourceList._missing = srcMiss;
    if (finishSource) {
      capturePostShopCookMeals(sourceList);
      store.noListSelected = true;
      lastSummaryListKey = "";
      endOfShopStep = 1;
      aisleIndex = -1;
      window.AisleAnalytics?.track?.("shop_finished");
      window._amOnFirstShopFinished?.();
    } else if (switchToNew) {
      setPostShopCookMeals([]);
      store.activeId = newId;
      store.noListSelected = false;
      lastSummaryListKey = "";
      endOfShopStep = 1;
      aisleIndex = -1;
    }
    saveStore();
    syncStoreSelects();
    syncAisleDropdowns();
    renderListsManager();
    redrawAll();
    toast(`Added ${entries.length} item${entries.length === 1 ? "" : "s"} to “${nextName}”`);
    return newList;
  }

  function confirmDeleteItem(sec, it, { onDeleted } = {}) {
    const qtyText = it.qty > 1 || (it.unit && it.unit !== "each")
      ? ` (${it.unit && it.unit !== "each" ? `${it.qty}${it.unit}` : `×${it.qty}`})`
      : "";
    showConfirm(
      `Delete “${it.name}”?`,
      `Remove “${it.name}”${qtyText} from ${sec.title}?`,
      "Delete",
      () => {
        const list = activeList();
        const before = JSON.stringify(list);
        const idx = sec.items.indexOf(it);
        if (idx >= 0) sec.items.splice(idx, 1);
        doneSet().delete(itemKey(sec.id, it.name));
        missingSet(list).delete(itemKey(sec.id, it.name));
        persistMissing(list);
        persistDone();
        redrawAll();
        onDeleted?.();
        toast(`Removed ${it.name}`, () => {
          Object.assign(list, JSON.parse(before));
          list._done = null;
          list._missing = null;
          persistDone();
          redrawAll();
        });
      },
      true
    );
  }

  function clearTextSelection() {
    try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
  }

  function openItemActionMenu(sec, it, { allowMissing = false } = {}) {
    clearTextSelection();
    try { navigator.vibrate?.(14); } catch {}
    const missing = isItemMissing(sec, it);
    const onShop = !viewTour.hidden && !document.body.classList.contains("in-end-of-shop");
    const cancelBtn = btn("Cancel", () => itemActionDialog.close(), "list-btn");
    cancelBtn.style.minHeight = "48px";
    const actionBtns = [];
    if (allowMissing && onShop) {
      actionBtns.push(btn(missing ? "Put back" : "Didn't have it", () => {
        itemActionDialog.close();
        toggleItemMissing(sec, it);
      }, missing ? "add-btn" : "list-btn"));
    }
    actionBtns.push(
      btn("Edit", () => {
        itemActionDialog.close();
        openEnhancedEdit(sec, it);
      }, "list-btn"),
      btn("Delete", () => {
        itemActionDialog.close();
        confirmDeleteItem(sec, it);
      }, "list-btn danger")
    );
    itemActionDialog.replaceChildren(
      make("h3", { id: "amItemActionTitle", textContent: it.name }),
      make("p", {
        className: "catalog-status",
        textContent: sec.title + (it.qty > 1 || (it.unit && it.unit !== "each") ? ` · ${it.unit && it.unit !== "each" ? `${it.qty}${it.unit}` : `×${it.qty}`}` : ""),
      }),
      make("div", { className: "am-item-action-list" }, ...actionBtns),
      make("div", { className: "am-actions", style: "margin-top:.55rem" }, cancelBtn)
    );
    itemActionDialog.showModal();
    itemActionDialog.querySelector(".am-item-action-list button")?.focus();
  }

  function attachItemLongPress(row, sec, it, { allowMissing = false } = {}) {
    let pressTimer = 0;
    let startX = 0;
    let startY = 0;
    let fired = false;
    let suppressUntil = 0;
    let activePointerId = null;

    const cancelPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = 0;
      }
      row.classList.remove("am-item-pressing");
      activePointerId = null;
    };

    const onScrollCancel = () => cancelPress();

    row.addEventListener("selectstart", (e) => {
      if (!e.target.closest("input[type=text], input[type=number], textarea")) e.preventDefault();
    });
    row.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest("button, a, select, input[type=text], input[type=number]")) return;
      fired = false;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      row.classList.add("am-item-pressing");
      window.addEventListener("scroll", onScrollCancel, { passive: true, once: true, capture: true });
      pressTimer = setTimeout(() => {
        pressTimer = 0;
        fired = true;
        suppressUntil = Date.now() + 700;
        row.classList.remove("am-item-pressing");
        window.removeEventListener("scroll", onScrollCancel, true);
        openItemActionMenu(sec, it, { allowMissing });
      }, 480);
    });

    row.addEventListener("pointermove", (e) => {
      if (!pressTimer || e.pointerId !== activePointerId) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        cancelPress();
        window.removeEventListener("scroll", onScrollCancel, true);
      }
    });

    const endPress = () => {
      cancelPress();
      window.removeEventListener("scroll", onScrollCancel, true);
    };
    row.addEventListener("pointerup", endPress);
    row.addEventListener("pointercancel", endPress);
    row.addEventListener("pointerleave", endPress);

    row.addEventListener("click", (e) => {
      if (fired || Date.now() < suppressUntil) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        fired = false;
      }
    }, true);

    row.addEventListener("contextmenu", (e) => {
      if (e.target.closest("input[type=text], input[type=number], textarea")) return;
      e.preventDefault();
      if (!fired && Date.now() >= suppressUntil) {
        suppressUntil = Date.now() + 400;
        openItemActionMenu(sec, it, { allowMissing });
      }
    });
  }

  // Override renderItemRow to show clean unboxed "Saved" status when remembered,
  // accurate GBP price, quiet within-aisle order tracking, Smart Aisle Skip, and long-press Edit/Delete.
  const baseRenderItemRow = renderItemRow;
  renderItemRow = (sec, it, opts) => {
    const row = baseRenderItemRow(sec, it, opts);
    // No "Didn't have" button on the row — modal only, and only from the
    // Shop aisle view; end-of-shop leftover rows reuse this without it.
    attachItemLongPress(row, sec, it, { allowMissing: Boolean(opts?.missingInModal) });
    const cb = row.querySelector("input[type=checkbox]");
    const itemIsMissing = isItemMissing(sec, it);
    if (itemIsMissing) row.classList.add("am-item-missing");
    if (cb) {
      cb.addEventListener("change", () => {
        if (cb.dataset.qtyConfirm === "1") return;
        if (cb.checked && isItemMissing(sec, it)) {
          missingSet().delete(itemKey(sec.id, it.name));
          persistMissing();
          row.classList.remove("am-item-missing");
        }
        trackTickOrder(sec, it.name, cb.checked);
        const cardEl = row.closest(".section-card");
        if (cardEl) {
          const secTotal = sec.items.length;
          const secRem = remainingIn(sec).length;
          const secCleared = secRem === 0 && secTotal > 0;
          cardEl.classList.toggle("am-sec-cleared", secCleared);
          const metaEl = cardEl.querySelector(".am-aisle-head-meta");
          if (metaEl) {
            metaEl.classList.toggle("am-aisle-cleared-badge", secCleared);
            const labelEl = metaEl.querySelector("span");
            if (labelEl) labelEl.textContent = secCleared ? `✓ Done (${secTotal})` : `${secRem}/${secTotal} left`;
          }
        }
        syncRemainingBtn();
        const inTour = !viewTour.hidden && aisleIndex >= 0;
        const secs = sections();
        const curSec = secs[aisleIndex];
        if (!cb.checked) {
          clearAutoSkip();
          playTrolleyTone("untick");
          toast(`↩ Back on the list — ${it.name}`, () => {
            doneSet().add(itemKey(sec.id, it.name));
            persistDone();
            redrawAll();
          });
          return;
        }
        toast(`✓ In the trolley — ${it.name}`, () => {
          doneSet().delete(itemKey(sec.id, it.name));
          persistDone();
          redrawAll();
        });

        // Ticked!
        playTrolleyTone("ding");
        hapticTick("tick");
        row.classList.add("am-item-popped");
        setTimeout(() => row.classList.remove("am-item-popped"), 240);

        const allItems = secs.flatMap((s) => s.items);
        const done = doneSet();
        const total = allItems.length;
        const ticked = allItems.filter((i) => done.has(itemKey(i.aisleId || sec.id, i.name)) || (i.name === it.name && (i.aisleId || sec.id) === sec.id)).length;
        const listId = activeList().id;
        const firedMilestone = checkMilestone(listId, ticked, total);
        if (!firedMilestone) recordTickMomentum(listId, ticked, total);

        if (inTour && curSec && curSec.id === sec.id && remainingIn(curSec).length === 0) {
          recordAisleOrder(curSec, activeStoreId());
          playTrolleyTone("aisle_clear");
          hapticTick("aisle_clear");
          const hasRemainingElsewhere = secs.some((s) => s.id !== curSec.id && remainingIn(s).length > 0);
          if (!firedMilestone) celebrateAisleCleared(listId, curSec.title, hasRemainingElsewhere);
          setGuide(hasRemainingElsewhere
            ? (ShoppingCore.pickRotatingLine?.("aisle_cleared") || "Aisle cleared! On to the next one.")
            : (ShoppingCore.pickRotatingLine?.("complete") || "Trolley Master! Every last item is in."));
          clearAutoSkip();
          autoSkipTimer = setTimeout(() => {
            autoSkipTimer = null;
            if (viewTour.hidden) return;
            const latestSecs = sections();
            const cur = latestSecs[aisleIndex];
            if (!cur || remainingIn(cur).length > 0) return;
            returnToMapOrFinish(latestSecs, cur.id, true);
          }, 420);
        } else if (remainingIn(sec).length === 0) {
          recordAisleOrder(sec, activeStoreId());
          playTrolleyTone("aisle_clear");
          hapticTick("aisle_clear");
          const hasRemainingElsewhere = secs.some((s) => s.id !== sec.id && remainingIn(s).length > 0);
          if (!firedMilestone) celebrateAisleCleared(listId, sec.title, hasRemainingElsewhere);
        }
      });
    }
    const nameEl = row.querySelector(".item-name");
    if (nameEl) {
      const verified = Boolean(it.aisleVerified || isAisleVerified(it.name));
      if (verified) {
        nameEl.append(make("span", {
          className: "am-badge verified",
          textContent: "· saved",
          title: `Remembered aisle for ${activeStoreName()}`,
        }));
      }
      const existingPrice = nameEl.querySelector(".price");
      const cost = itemTotalCost({ ...it, aisleId: sec.id });
      const label = `${cost.source === "estimate" ? "~" : ""}£${cost.total.toFixed(2)}`;
      if (existingPrice) existingPrice.textContent = label;
      else nameEl.append(make("small", { className: "price", style: "margin-left:.45rem;opacity:.72;font-weight:600", textContent: label }));
      if (window.ShoppingCore?.estimateItemShelfSpot) {
        const spot = window.ShoppingCore.estimateItemShelfSpot(it.name, sec.id, activeStoreId(), store.shelfSpots);
        if (spot?.verified && spot.shortLabel) {
          nameEl.append(make("span", {
            className: "am-spot-chip",
            textContent: `📍 ${spot.shortLabel}`,
            title: `Saved shelf spot for ${activeStoreName()}`,
          }));
        }
      }
      const sources = ShoppingCore?.getRecipeSources ? ShoppingCore.getRecipeSources(it, activeList()?.meals) : [];
      if (sources.length) {
        const pills = make("div", { className: "am-item-meal-pills" });
        sources.forEach((src) => {
          const pill = make("button", {
            type: "button",
            className: "am-lr-recipe",
            title: `View recipe: ${src.name}`,
            ariaLabel: `View recipe: ${src.name}`,
            onclick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              openMealFromListSource(src);
            },
          });
          pill.append(make("span", { textContent: src.name }));
          pills.append(pill);
        });
        row.querySelector(".item-body")?.append(pills);
      }
      if (itemIsMissing) {
        nameEl.append(make("span", {
          className: "am-missing-badge",
          textContent: "· didn't have",
        }));
      }
    }
    return row;
  };

  function returnToMapOrFinish(secs, clearedSecId, speakAnnouncement = true) {
    const clearedSec = secs.find((s) => s.id === clearedSecId);
    const hasRemainingElsewhere = secs.some((s) => s.id !== clearedSecId && remainingIn(s).length > 0);
    if (hasRemainingElsewhere) {
      aisleIndex = -1;
      const msg = ShoppingCore.pickRotatingLine?.("aisle_cleared") || "Aisle done. Pick the next one.";
      setGuide(msg);
      if (speakAnnouncement) window.AisleMateVoice?.speakOnce(msg);
      refreshCurrent();
      return;
    }
    aisleIndex = secs.length;
    refreshCurrent();
  }

  function makeOrderBar(sec) {
    const sid = activeStoreId();
    if (!hasLearnedOrderDiff(sec, sid)) return null;
    const active = Boolean(store.useLearnedOrder?.[sid]);
    return make("div", { className: "am-order-bar" },
      make("span", { textContent: active ? "Using your usual order" : "Order learned from past shops" }),
      btn(active ? "Reset" : "Sort by usual order", () => {
        store.useLearnedOrder[sid] = !active;
        saveStore();
        renderFullList();
        refreshCurrent();
      }, "")
    );
  }

  function openMealFromListSource(src) {
    if (!src) return;
    const listMeals = activeList()?.meals || [];
    const normSrc = ShoppingCore.normalizeName(src.name || "");
    const planned = listMeals.find((m) =>
      (src.mealId && m.id === src.mealId) ||
      (src.recipeId && m.recipeId === src.recipeId) ||
      (normSrc && ShoppingCore.normalizeName(m.name) === normSrc)
    );
    const targetId = src.recipeId || planned?.recipeId || "";
    const pools = [
      ...(typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []),
      ...(typeof communityRecipes !== "undefined" ? communityRecipes : []),
      ...(Array.isArray(window.RECIPE_CATALOG?.recipes) ? window.RECIPE_CATALOG.recipes : []),
      ...(typeof customRecipeMeals === "function" ? customRecipeMeals("") : []),
    ];
    const isComm = String(targetId || "").startsWith("community-") || planned?.source === "user-community";
    const rich = pools.find((m) =>
      (targetId && (m.id === targetId || m.catalogRecipeId === targetId)) ||
      (!isComm && normSrc && ShoppingCore.normalizeName(m.name) === normSrc)
    );
    const meal = rich
      ? { ...rich, ...(planned?.servings ? { servings: planned.servings } : {}) }
      : (planned ? { ...planned, id: planned.recipeId || planned.id } : null);
    if (meal && typeof openRecipe === "function") {
      openRecipe(meal);
      return;
    }
    toast(`Recipe details for “${src.name}” aren’t available.`);
  }

  function renderReviewListRow(sec, it) {
    const key = itemKey(sec.id, it.name);
    const done = doneSet();
    const isTicked = done.has(key);
    const cost = itemTotalCost({ ...it, aisleId: sec.id });
    const priceLabel = `${cost.source === "estimate" ? "~" : ""}£${cost.total.toFixed(2)}`;
    const uom = it.unit && it.unit !== "each" ? it.unit : "";
    const qtyLabel = uom ? `${it.qty}${/^(g|kg|ml|l|cl|oz|lb)$/i.test(uom) ? "" : " "}${uom}` : String(it.qty);
    const stepCfg = ShoppingCore.getUnitStepConfig ? ShoppingCore.getUnitStepConfig(it.unit || "each") : { step: 1 };

    const removeThisItem = () => {
      const curIdx = sec.items.indexOf(it);
      if (curIdx < 0) return;
      const curDone = doneSet();
      const wasDone = curDone.has(key);
      lastListRemoved = {
        secId: sec.id,
        item: { ...it },
        idx: curIdx,
        wasDone,
        prevMeals: Array.isArray(activeList()?.meals) ? activeList().meals.map((m) => ({ ...m })) : [],
      };
      sec.items.splice(curIdx, 1);
      if (wasDone) curDone.delete(key);
      persistDone();
      saveStore();
      redrawAll();
      syncListUndo();
    };

    const cb = make("input", { type: "checkbox", className: "am-lr-check", ariaLabel: `Mark ${it.name} in trolley` });
    cb.checked = isTicked;

    const nameWrap = make("div", { className: "am-lr-name" }, document.createTextNode(it.name));
    const tagEl = make("span", { className: "am-lr-tag", textContent: "In trolley", hidden: !isTicked });
    nameWrap.append(tagEl);

    const subParts = [priceLabel];
    if (it.note) subParts.push(it.note);
    const subEl = make("span", { className: "am-lr-sub", textContent: subParts.join(" · ") });
    const getItemRecipeSources = (item, listMeals) => {
      if (ShoppingCore?.getRecipeSources) return ShoppingCore.getRecipeSources(item, listMeals);
      if (!item || !Array.isArray(item.sources)) return [];
      const seen = new Set();
      const out = [];
      for (const src of item.sources) {
        if (!src || src.type !== "meal" || (src.qty !== undefined && !(Number(src.qty) > 0))) continue;
        const name = String(src.mealName || src.label || "").trim();
        if (!name) continue;
        const key = src.recipeId || src.mealId || name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ mealId: src.mealId || "", recipeId: src.recipeId || "", name });
      }
      return out;
    };
    const recipeSources = getItemRecipeSources(it, activeList()?.meals);
    const recipeBtns = recipeSources.map((src) => {
      const b = make("button", {
        type: "button",
        className: "am-lr-recipe",
        title: `View recipe: ${src.name}`,
        ariaLabel: `View recipe: ${src.name}`,
        onclick: (e) => {
          e.stopPropagation();
          openMealFromListSource(src);
        },
      });
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
      b.append(make("span", { textContent: src.name }));
      return b;
    });
    // Missing-item state is set/shown in the Shop aisle view only
    // (owner, 31 Dec 2026) and handled at end of shop — not on List.
    const metaEl = make("div", { className: "am-lr-meta" }, subEl, ...recipeBtns);

    const row = make("div", { className: `am-lr-row${isTicked ? " is-done" : ""}` });

    cb.addEventListener("change", () => {
      const qty = Number(it.qty) || 1;
      if (cb.checked && qty > 1 && cb.dataset.qtyOk !== "1") {
        cb.checked = false;
        showConfirm(
          `Have you got all ${qty}?`,
          `Mark “${it.name}” (×${qty}) as in the trolley?`,
          `Yes, got all ${qty}`,
          () => {
            cb.dataset.qtyOk = "1";
            cb.checked = true;
            cb.dispatchEvent(new Event("change"));
            delete cb.dataset.qtyOk;
          }
        );
        return;
      }
      delete cb.dataset.qtyOk;
      const curDone = doneSet();
      if (cb.checked) {
        curDone.add(key);
        if (missingSet().has(key)) {
          missingSet().delete(key);
          persistMissing();
        }
      } else {
        curDone.delete(key);
      }
      persistDone();
      updateHeader();
      row.classList.toggle("is-done", cb.checked);
      tagEl.hidden = !cb.checked;
      trackTickOrder(sec, it.name, cb.checked);
      const cardEl = row.closest(".section-card");
      if (cardEl) {
        const secTotal = sec.items.length;
        const secRem = remainingIn(sec).length;
        const secCleared = secRem === 0 && secTotal > 0;
        cardEl.classList.toggle("am-sec-cleared", secCleared);
        const metaElHead = cardEl.querySelector(".am-aisle-head-meta");
        if (metaElHead) {
          metaElHead.classList.toggle("am-aisle-cleared-badge", secCleared);
          const labelEl = metaElHead.querySelector("span");
          if (labelEl) labelEl.textContent = secCleared ? `✓ Done (${secTotal})` : `${secRem}/${secTotal} left`;
        }
      }
      syncRemainingBtn();
      syncListFooterActions();
      if (!cb.checked) {
        playTrolleyTone("untick");
        toast(`↩ Back on the list — ${it.name}`, () => {
          doneSet().add(key);
          persistDone();
          redrawAll();
        });
        return;
      }
      toast(`✓ In the trolley — ${it.name}`, () => {
        doneSet().delete(key);
        persistDone();
        redrawAll();
      });
      playTrolleyTone("ding");
      hapticTick("tick");
      row.classList.add("am-item-popped");
      setTimeout(() => row.classList.remove("am-item-popped"), 240);
      const listSecs = sections();
      const allListItems = listSecs.flatMap((s) => s.items);
      const doneNow = doneSet();
      const listTotal = allListItems.length;
      const listTicked = allListItems.filter((i) => doneNow.has(itemKey(i.aisleId || sec.id, i.name)) || (i.name === it.name && (i.aisleId || sec.id) === sec.id)).length;
      const activeId = activeList().id;
      const firedMilestone = checkMilestone(activeId, listTicked, listTotal);
      if (!firedMilestone) recordTickMomentum(activeId, listTicked, listTotal);
      if (remainingIn(sec).length === 0) {
        recordAisleOrder(sec, activeStoreId());
        playTrolleyTone("aisle_clear");
        hapticTick("aisle_clear");
        const hasRemainingElsewhere = listSecs.some((s) => s.id !== sec.id && remainingIn(s).length > 0);
        if (!firedMilestone) celebrateAisleCleared(activeId, sec.title, hasRemainingElsewhere);
      }
    });

    const toggleRowTick = () => {
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event("change"));
    };
    nameWrap.addEventListener("click", toggleRowTick);
    subEl.addEventListener("click", toggleRowTick);
    const itemCopy = make("div", { className: "am-lr-item" }, nameWrap, metaEl);

    const minusBtn = make("button", {
      type: "button",
      textContent: "−",
      ariaLabel: `Decrease ${it.name} by ${stepCfg.step}`,
      onclick: () => {
        const next = ShoppingCore.stepItemQty
          ? ShoppingCore.stepItemQty(it.qty, it.unit || "each", -1)
          : Math.max(0, (Number(it.qty) || 1) - 1);
        if (next <= 0) {
          removeThisItem();
        } else {
          it.qty = next;
          if (Array.isArray(it.sources) && ShoppingCore?.syncSources) {
            it.sources = ShoppingCore.syncSources(it).sources;
          }
          saveStore();
          redrawAll();
        }
      },
    });
    const plusBtn = make("button", {
      type: "button",
      textContent: "+",
      ariaLabel: `Increase ${it.name} by ${stepCfg.step}`,
      onclick: () => {
        const prevQty = it.qty;
        it.qty = ShoppingCore.stepItemQty
          ? ShoppingCore.stepItemQty(it.qty, it.unit || "each", 1)
          : (Number(it.qty) || 1) + 1;
        ShoppingCore.untickIfQtyIncreased?.(activeList(), sec.id, it.name, prevQty, it.unit, it.qty, it.unit);
        if (Array.isArray(it.sources) && ShoppingCore?.syncSources) {
          it.sources = ShoppingCore.syncSources(it).sources;
        }
        persistDone();
        redrawAll();
      },
    });

    const rmBtn = make("button", {
      type: "button",
      className: "am-lr-remove",
      ariaLabel: `Remove ${it.name}`,
      title: `Remove ${it.name}`,
      onclick: removeThisItem,
    });
    rmBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

    row.append(
      cb,
      itemCopy,
      make("div", { className: "am-lr-stepper" }, minusBtn, make("b", { textContent: qtyLabel }), plusBtn),
      rmBtn
    );
    attachItemLongPress(row, sec, it);
    return row;
  }

  window._amOnStoreSaved = syncAddItemsReview;

  // Override renderFullList for live search + Remaining filter + collapsible aisles + inline review rows
  renderFullList = () => {
    syncAddItemsReview();
    const target = fullList;
    target.replaceChildren();
    if (store.noListSelected || !store.lists.length) {
      budgetBox.hidden = true;
      addDrawer.hidden = true;
      searchBar.hidden = true;
      listUndoBanner.hidden = true;
      listFooterActions.hidden = true;
      target.append(makeNoListCard());
      return;
    }
    budgetBox.hidden = false;
    addDrawer.hidden = false;
    syncListUndo();
    const list = activeList();
    const sid = activeStoreId();
    const done = doneSet();
    let shownCount = 0;
    const flatCard = hideAisles ? make("div", { className: "section-card am-flat-list" }) : null;
    const visibleSections = [];
    for (const sec of list.sections) {
      const baseItems = orderedAisleItems(sec, sid);
      const items = baseItems.filter((i) => {
        if (showOnlyRemaining && done.has(itemKey(sec.id, i.name))) return false;
        if (listFilterQuery && !`${i.name} ${i.note || ""} ${sec.title}`.toLowerCase().includes(listFilterQuery)) return false;
        return true;
      });
      if (items.length) visibleSections.push({ sec, baseItems, items });
    }
    const showAisleMeta = visibleSections.length > 1;
    for (const { sec, baseItems, items } of visibleSections) {
      shownCount += items.length;
      if (flatCard) {
        for (const it of items) flatCard.append(renderReviewListRow(sec, it));
        continue;
      }
      const aisleTotal = baseItems.length;
      const remaining = baseItems.filter((i) => !done.has(itemKey(sec.id, i.name))).length;
      const isCleared = remaining === 0 && aisleTotal > 0;
      const card = make("div", { className: `section-card${isCleared ? " am-sec-cleared" : ""}` });
      const head = make("div", { className: "am-aisle-head" },
        make("h2", { textContent: sec.title }),
        ...((showAisleMeta || isCleared) ? [
          make("span", { className: `am-aisle-head-meta${isCleared ? " am-aisle-cleared-badge" : ""}` },
            make("span", {
              textContent: isCleared
                ? `✓ Done (${aisleTotal})`
                : `${remaining}/${aisleTotal} left`
            })
          )
        ] : [])
      );
      card.append(head);
      const orderBar = !listFilterQuery && !showOnlyRemaining ? makeOrderBar(sec) : null;
      if (orderBar) card.append(orderBar);
      for (const it of items) card.append(renderReviewListRow(sec, it));
      target.append(card);
    }
    if (flatCard && shownCount > 0) target.append(flatCard);
    const totalCount = totalItems();
    searchBar.hidden = totalCount === 0;
    if (!shownCount) {
      const isTrulyEmpty = !listFilterQuery && totalCount === 0;
      const msg = listFilterQuery
        ? `No items on your list match “${listFilterQuery}”.`
        : (showOnlyRemaining && totalCount > 0)
          ? "Everything on this list is ticked off."
          : "Switch to Add items to search for groceries, or pick a recipe or template.";
      const emptyBox = make("div", { className: `add-panel${isTrulyEmpty ? " am-empty-list-card" : ""}` },
        ...(isTrulyEmpty ? [make("h3", { textContent: "Your list is empty" })] : []),
        make("p", { className: "catalog-status", textContent: msg }),
        ...(showOnlyRemaining && totalCount > 0 ? [
          btn("Show all items", () => {
            showOnlyRemaining = false;
            syncRemainingBtn();
            renderFullList();
          }, "list-btn"),
        ] : (isTrulyEmpty ? [
          btn("＋ Add items to list", () => {
            switchListSubtab("add", { focusSearch: true });
          }, "list-btn primary am-empty-add-cta"),
          make("div", { className: "am-route-empty-actions" },
            btn("Pick a recipe", () => showView("recipes"), "list-btn"),
            btn("List templates", () => openTemplatesDialog(), "list-btn")
          ),
        ] : []))
      );
      target.append(emptyBox);
    }
    if (listFilterQuery.length >= 2 && browseWrap && productSearch) {
      const rawFilter = searchInput.value.trim();
      target.append(
        make("div", { className: "am-list-search-bridge" },
          make("span", { textContent: `Search UK shops & live prices for “${rawFilter}”?` }),
          btn("Look up live price", () => {
            switchListSubtab("add");
            if ("open" in browseWrap) browseWrap.open = true;
            productSearch.value = rawFilter;
            if (window._amBrowseAddWidget) window._amBrowseAddWidget.search(true);
            else if (typeof searchProducts === "function") searchProducts();
            browseWrap.scrollIntoView({ behavior: "smooth", block: "start" });
          }, "list-btn")
        )
      );
    }
    syncListSubtabUI();
    syncRemainingBtn();
    syncHideAislesBtn();
    renderUsualsCard();
    renderFavouritesBar();
  };

  // ---------- 5c. ONE-TAP "FORGOT SOMETHING?" QUICK-ADD SHEET ----------
  const forgotDialog = make("dialog", { id: "amForgotDialog", className: "am-dialog" });
  forgotDialog.setAttribute("aria-labelledby", "amForgotTitle");
  document.body.append(forgotDialog);

  function openForgotDialog() {
    clearAutoSkip();
    const addedNote = make("p", { className: "catalog-status", style: "margin:.35rem 0 0;min-height:1.1rem;color:var(--primary)", textContent: "" });
    const usualWrap = make("div", { className: "am-forgot-usuals" });
    const renderForgotUsuals = () => {
      const top = getRankedUsuals(6);
      if (!top.length) { usualWrap.replaceChildren(); return; }
      usualWrap.replaceChildren(
        make("small", { textContent: top.some((u) => u.due) ? "Running low & usuals" : "Quick usuals" }),
        make("div", { className: "am-usual-chips" },
          ...top.map((u) => make("button", {
            type: "button",
            className: `am-usual-chip${u.due ? " due" : ""}`,
            onclick: () => {
              const dup = findDuplicateOnActiveList(u.name);
              if (dup) {
                const msg = `“${dup.item.name}” is already in ${dup.sec.title}.`;
                addedNote.textContent = msg;
                toast(msg);
                return;
              }
              if (!addSmartItems([{ name: u.name, qty: 1, unit: "each", aisleId: u.aisleId }])) return;
              const destId = resolveAisle(u.name, [], activeStoreId()).aisleId;
              const msg = `Added ${u.name} → ${aisleTitleFor(destId)}`;
              addedNote.textContent = msg;
              toast(msg);
              renderForgotUsuals();
            },
          }, `+ ${u.name}`, ...(u.due ? [make("span", { className: "am-usual-low", textContent: "low" })] : [])))
        )
      );
    };
    renderForgotUsuals();

    const forgotMount = make("div");
    const forgotWidget = window.AisleAddProduct?.mount?.({
      container: forgotMount,
      compact: true,
      openOnFocus: true,
      targetLabel: "list",
      placeholder: "Search product or type item (e.g. butter)…",
      ariaLabel: "Forgot something item",
      getExistingItems: () => (activeList().sections || []).flatMap((s) => s.items || []),
      onAddProduct: (product, name) => {
        const ok = addCatalogProductToList(product, name, { statusEl: addedNote });
        if (!ok) return false;
        const destId = resolveAisle(name, product?.categories_tags || [], activeStoreId()).aisleId;
        addedNote.textContent = `Added ${name} → ${aisleTitleFor(destId)}`;
        renderForgotUsuals();
        forgotWidget?.input?.focus();
        return true;
      },
      onAddCustom: (typed) => {
        const res = addCustomOrParsedToList(typed, { statusEl: addedNote });
        if (!res) return false;
        renderForgotUsuals();
        forgotWidget?.input?.focus();
        return true;
      },
    }) || null;

    forgotDialog.replaceChildren(
      make("h3", { id: "amForgotTitle", textContent: "Forgot something?" }),
      forgotMount,
      addedNote,
      make("div", { className: "am-forgot-tools" },
        btn("🎤 Say items", () => { forgotDialog.close(); openVoiceEntry(); }, "primary"),
        btn("Barcode", () => { forgotDialog.close(); openBarcodeScanner(); }, "")
      ),
      usualWrap,
      make("div", { className: "am-actions" },
        btn("Done", () => forgotDialog.close(), "add-btn")
      )
    );
    forgotDialog.showModal();
    setTimeout(() => forgotWidget?.input?.focus(), 40);
  }

  function readyCookMeals(list) {
    const fromList = typeof window._amReadyToCookMeals === "function" ? (window._amReadyToCookMeals(list) || []) : [];
    const merged = [...fromList];
    boughtCookMeals.forEach((m) => {
      if (!merged.some((x) => sameCookMeal(x, m))) merged.push(m);
    });
    return merged;
  }
  window._amAllReadyToCookMeals = readyCookMeals;
  window._amIsBoughtCookMeal = (meal) => boughtCookMeals.some((m) => sameCookMeal(m, meal));
  window._amDismissBoughtCookMeal = (meal) => {
    removeBoughtCookMeal(meal);
    window._amMarkMealCooked?.(meal);
    const remaining = postShopCookMeals.filter((m) => !sameCookMeal(m, meal));
    if (remaining.length !== postShopCookMeals.length) setPostShopCookMeals(remaining);
    renderReadyToCookStrip();
    window._amRenderRecipesReadyCard?.();
  };
  function openReadyMeal(meal, cook) {
    const matched = (typeof HOUSE_MEALS !== "undefined" ? HOUSE_MEALS : []).find((x) => x.id === meal.recipeId || x.name === meal.name);
    const target = matched || { ...meal, id: meal.recipeId || meal.id };
    if (cook && typeof window._amStartCookMode === "function") {
      window._amStartCookMode(target);
      return;
    }
    if (typeof openRecipe === "function") openRecipe(target);
  }
  let readyCookDialog = null;
  function openReadyCookChooser(mealsOverride = null) {
    const meals = Array.isArray(mealsOverride) ? mealsOverride : readyCookMeals(activeList());
    if (!meals.length) return;
    if (!readyCookDialog) {
      readyCookDialog = make("dialog", { id: "amReadyCookDialog", className: "am-dialog" });
      readyCookDialog.addEventListener("click", (e) => {
        if (e.target === readyCookDialog) readyCookDialog.close();
      });
      document.body.append(readyCookDialog);
    }
    const drawDialog = () => {
      const current = readyCookMeals(activeList());
      if (!current.length) {
        if (readyCookDialog.open) readyCookDialog.close();
        return;
      }
      readyCookDialog.replaceChildren(
        make("h3", { style: "margin:0 0 .25rem", textContent: `🍽️ Ready to cook (${current.length})` }),
        make("p", { className: "catalog-note", style: "margin:0 0 .75rem", textContent: "Meals with bought ingredients — pick one to start cooking." }),
        make("div", { className: "am-recipes-ready-list", style: "margin-top:0;margin-bottom:.85rem" },
          ...current.map((m) =>
            make("div", { className: "am-recipes-ready-row" },
              make("div", { className: "am-recipes-ready-info" },
                make("strong", { textContent: m.name }),
                make("span", { textContent: m.totalTimeMins ? `${m.totalTimeMins} mins` : (m.cuisine || "Ready in your kitchen") })
              ),
              make("div", { className: "am-recipes-ready-btns" },
                btn("Cook →", () => { readyCookDialog.close(); openReadyMeal(m, true); }, "add-btn"),
                make("button", {
                  type: "button",
                  className: "am-recipes-ready-dismiss",
                  ariaLabel: `Remove ${m.name}`,
                  textContent: "×",
                  onclick: () => {
                    showConfirm(
                      `Remove ${m.name}?`,
                      `“${m.name}” is saved to your recipes! Check this meal out under your Recipes tab whenever you're ready to cook.`,
                      "Save to Recipes",
                      () => {
                        if (typeof window.isRecipeBookmarked === "function" && typeof window.toggleRecipeBookmark === "function") {
                          if (!window.isRecipeBookmarked(m)) window.toggleRecipeBookmark(m);
                        }
                        window._amDismissBoughtCookMeal?.(m);
                        drawDialog();
                        toast(`Saved ${m.name} to Recipes! Check it out in the Recipes tab.`);
                      }
                    );
                  },
                })
              )
            )
          )
        ),
        make("div", { className: "am-actions" },
          btn("Close", () => readyCookDialog.close(), "list-btn")
        )
      );
    };
    drawDialog();
    readyCookDialog.showModal();
  }
  function readyCookActions(list, { primary = true, mealsOverride = null } = {}) {
    const meals = Array.isArray(mealsOverride) ? mealsOverride : readyCookMeals(list);
    if (!meals.length) return [];
    const tonight = ShoppingCore.suggestTonightMeal ? ShoppingCore.suggestTonightMeal(meals) : meals[0];
    const wrap = make("div", { className: "am-ready-cook" });
    wrap.append(make("p", { className: "am-ready-cook-kicker", textContent: "Ready to cook" }));
    if (tonight) {
      wrap.append(btn(`Cook ${tonight.name}`, () => openReadyMeal(tonight, true), primary ? "primary" : ""));
    }
    if (meals.length > 1) {
      wrap.append(btn(`All ready meals (${meals.length})`, () => openReadyCookChooser(meals), ""));
    }
    return [wrap];
  }
  function renderReadyToCookStrip() {
    let strip = document.getElementById("amReadyToCookStrip");
    const app = document.getElementById("app");
    const guide = document.getElementById("guide");
    if (!strip) {
      strip = make("div", { id: "amReadyToCookStrip", className: "am-ready-strip", hidden: true });
    }
    if (app && strip.parentElement !== app) {
      if (guide && guide.parentElement === app) app.insertBefore(strip, guide);
      else app.prepend(strip);
    }
    const tourEl = document.getElementById("viewTour");
    const tourVisible = Boolean(tourEl && !tourEl.hidden);
    const inEndOfShop = Boolean(tourVisible && document.body.classList.contains("in-end-of-shop"));
    const inPostCook = Boolean(tourVisible && postShopCookMeals.length > 0 && aisleIndex < 0);
    const meals = (inEndOfShop || inPostCook) ? [] : readyCookMeals(activeList());
    strip.hidden = meals.length === 0;
    strip.replaceChildren();
    if (!meals.length) return;
    const tonight = ShoppingCore.suggestTonightMeal ? ShoppingCore.suggestTonightMeal(meals) : meals[0];
    const copy = make("div", {
      className: "am-ready-strip-copy",
      onclick: () => openReadyCookChooser(meals),
    },
      make("span", { className: "am-ready-strip-kicker", textContent: `Ready to cook (${meals.length})` }),
      ...(tonight ? [make("span", { className: "am-ready-strip-hint", textContent: tonight.name })] : [])
    );
    const label = make("button", {
      type: "button",
      className: "am-ready-strip-btn",
      ariaLabel: tonight ? `Cook ${tonight.name}` : `Ready to cook (${meals.length})`,
    });
    label.textContent = "Cook →";
    label.onclick = () => openReadyMeal(tonight, true);
    const actions = make("div", { className: "am-ready-strip-actions" });
    if (meals.length > 1) {
      const allBtn = make("button", {
        type: "button",
        className: "am-ready-strip-all",
        textContent: `All (${meals.length})`,
        ariaLabel: `Choose from ${meals.length} ready to cook meals`,
      });
      allBtn.onclick = () => openReadyCookChooser(meals);
      actions.append(allBtn);
    }
    const dismissStripBtn = make("button", {
      type: "button",
      className: "am-ready-strip-dismiss",
      textContent: "×",
      ariaLabel: "Dismiss Ready to cook banner",
    });
    dismissStripBtn.onclick = () => {
      showConfirm(
        "Clear Ready to cook?",
        "These meals have been saved to your recipes! Check them out anytime under your Recipes tab whenever you want to cook them.",
        "Save to Recipes",
        () => {
          meals.forEach((m) => {
            if (typeof window.isRecipeBookmarked === "function" && typeof window.toggleRecipeBookmark === "function") {
              if (!window.isRecipeBookmarked(m)) window.toggleRecipeBookmark(m);
            }
            window._amDismissBoughtCookMeal?.(m);
          });
          setPostShopCookMeals([]);
          renderReadyToCookStrip();
          refreshCurrent();
          toast("Check these meals out under your Recipes tab!");
        }
      );
    };
    actions.append(label, dismissStripBtn);
    strip.append(copy, actions);
  }
  window._amRenderReadyToCookStrip = renderReadyToCookStrip;

  // ---------- 5d. END-OF-SHOP SUMMARY, TOUR FORGOT BUTTON & LEARNED ORDER ----------
  function renderEndOfShopSummary(secs) {
    const list = activeList();
    if (endOfShopStepListId !== list.id) { endOfShopStepListId = list.id; endOfShopStep = 1; }
    if (!(endOfShopStep >= 1 && endOfShopStep <= 3)) endOfShopStep = 1;
    const goEndOfShopStep = (step) => {
      endOfShopStep = Math.min(3, Math.max(1, step));
      endOfShopFocusStep = true;
      renderEndOfShopSummary(secs);
      try { scrollTo(0, 0); } catch {}
    };
    const total = basketTotal();
    const budget = Number(store.budgets?.[list.id]) || 0;
    const over = budget > 0 && total > budget;
    const allItems = secs.flatMap((s) => s.items.map((it) => ({ sec: s, it })));
    const done = doneSet();
    const tickedCount = allItems.filter(({ sec, it }) => done.has(itemKey(sec.id, it.name))).length;
    const missingEntries = getMissingEntries(list);
    const missingKeys = new Set(missingEntries.map((e) => e.key));
    const leftovers = allItems.filter(({ sec, it }) => {
      const k = itemKey(sec.id, it.name);
      return !done.has(k) && !missingKeys.has(k);
    });

    secTitle.textContent = "Before the tills";
    secMeta.textContent = leftovers.length
      ? `${leftovers.length} item${leftovers.length === 1 ? "" : "s"} still unchecked across the shop.`
      : missingEntries.length
        ? `${tickedCount} in the trolley · ${missingEntries.length} didn't have (ready to pay).`
        : `All ${allItems.length} items ticked off.`;
    btnPrev.disabled = secs.length === 0;
    btnNext.textContent = "Done";
    btnNext.disabled = true;

    const spendSub = budget > 0
      ? (over ? `£${(total - budget).toFixed(2)} over £${budget.toFixed(2)}` : `£${(budget - total).toFixed(2)} under £${budget.toFixed(2)}`)
      : "No budget set";

    const leftoverNodes = [];
    if (leftovers.length) {
      const box = make("div", { className: "am-summary-leftovers" },
        make("h4", { textContent: `Leftover items (${leftovers.length})` })
      );
      for (const { sec, it } of leftovers.slice(0, 8)) {
        const row = renderItemRow(sec, it, { onChange: () => refreshCurrent() });
        box.append(row);
      }
      if (leftovers.length > 8) {
        box.append(make("p", { className: "catalog-status", textContent: `And ${leftovers.length - 8} more still unchecked.` }));
      }
      leftoverNodes.push(box);
    }

    const missingNodes = [];
    if (missingEntries.length) {
      const mBox = make("div", { className: "am-summary-missing" },
        make("h4", { textContent: `Didn't have (${missingEntries.length})` }),
        make("p", {
          className: "am-summary-missing-note",
          textContent: "These won't hold up paying. Save them to a new list whenever you're ready.",
        }),
        make("div", { className: "am-missing-list" },
          ...missingEntries.map(({ sec, it }) =>
            make("div", { className: "am-missing-row" },
              make("div", { className: "am-missing-copy" },
                make("strong", { textContent: it.name }),
                make("small", { textContent: sec.title })
              ),
              make("button", {
                type: "button",
                className: "am-missing-chip-btn is-active",
                textContent: "Put back",
                onclick: () => toggleItemMissing(sec, it, { autoAdvance: false, onChanged: () => refreshCurrent() }),
              })
            )
          )
        ),
        btn(`Add ${missingEntries.length} to a new list`, () => {
          createListFromMissing(list, { finishSource: false, switchToNew: false });
        }, "add-btn")
      );
      missingNodes.push(mBox);
    }

    const jumpToRemainingBtn = () => btn("Jump to remaining", () => {
      const nextIdx = secs.findIndex((s) => remainingIn(s).length > 0);
      if (nextIdx >= 0) { endOfShopStep = 1; aisleIndex = nextIdx; refreshCurrent(); }
    }, "");
    // Step 1: I'm done first (forgotten / till total are above this).
    const actions = make("div", { className: "am-summary-actions" },
      btn("I'm done ✓", () => goEndOfShopStep(2), "primary"),
      ...(leftovers.length ? [jumpToRemainingBtn()] : []),
      btn("Forgot something?", openForgotDialog, "")
    );
    // Step 2 navigation (review + Clubcard cards sit between these in the summary).
    const tillActions = make("div", { className: "am-summary-actions" },
      btn("← Back", () => goEndOfShopStep(1), ""),
      btn("Continue", () => goEndOfShopStep(3), "primary")
    );
    // Step 3: show list actions directly inline (no extra Finish this shop modal hop).
    const listActions = make("div", { className: "am-summary-actions is-final" },
      ...buildFinishListOptionNodes(list),
      ...(leftovers.length ? [jumpToRemainingBtn()] : [])
    );

    const runStats = window.ShoppingCore?.calculateShoppingRunStats?.({
      doneCount: tickedCount,
      totalCount: allItems.length,
      estimatedTotal: total,
      budget,
    });
    const trophyNode = isCelebrationsEnabled() && runStats && allItems.length > 0
      ? (() => {
          const icon = runStats.badge.match(/[\u{1F300}-\u{1FAFF}]/u)?.[0] || "🛒";
          const chips = [
            make("span", { className: "am-trophy-chip", textContent: `✨ ${runStats.points} pts` }),
            make("span", { className: "am-trophy-chip", textContent: `${runStats.percent}% complete` }),
          ];
          if (budget > 0) {
            chips.push(make("span", {
              className: `am-trophy-chip ${over ? "over" : "under"}`,
              textContent: over
                ? `£${(total - budget).toFixed(2)} over budget`
                : `£${runStats.savings.toFixed(2)} under budget`,
            }));
          }
          const shareBtn = btn("Share trolley trophy", async () => {
            try {
              if (navigator.share) {
                await navigator.share({ text: runStats.shareText });
                return;
              }
            } catch {}
            try {
              if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(runStats.shareText);
                toast("Trolley summary copied!");
                return;
              }
            } catch {}
            toast(runStats.shareText);
          }, "am-trophy-share");
          const breakdownParts = Array.isArray(runStats.pointsBreakdown) && runStats.pointsBreakdown.length
            ? runStats.pointsBreakdown
            : [{ label: `${runStats.doneCount} item${runStats.doneCount === 1 ? "" : "s"} collected × 15 pts`, points: runStats.points }];
          const breakdownNode = make("details", { className: "am-trophy-breakdown" },
            make("summary", {},
              make("span", { textContent: "Score breakdown" })
            ),
            make("div", { className: "am-trophy-break-list" },
              ...breakdownParts.map((part) =>
                make("div", { className: "am-trophy-break-row" },
                  make("span", { textContent: part.label }),
                  make("strong", { textContent: `+${part.points} pts` })
                )
              ),
              make("div", { className: "am-trophy-break-total" },
                make("span", { textContent: "Total score" }),
                make("span", { textContent: `${runStats.points} pts` })
              ),
              ...(budget <= 0
                ? [make("p", { className: "am-trophy-break-tip", textContent: "Set a budget to earn a +50 pts bonus." })]
                : [])
            )
          );
          return make("div", { className: "am-trophy-card", id: "amTrophyCard" },
            make("div", { className: "am-trophy-head" },
              make("span", { className: "am-trophy-icon", textContent: icon, ariaHidden: "true" }),
              make("div", { className: "am-trophy-info" },
                make("h3", { textContent: runStats.badgeTitle }),
                make("p", { textContent: `${runStats.doneCount} of ${runStats.totalCount} items collected` })
              )
            ),
            make("div", { className: "am-trophy-stats" }, ...chips),
            breakdownNode,
            shareBtn
          );
        })()
      : null;

    let reviewTriggerNode = null;
    let reviewed = false;
    try { reviewed = localStorage.getItem("aislemate-reviewed-v1") === "1"; } catch {}
    if (!reviewed) {
      const card = make("div", {
        className: "am-review-trigger-card",
        style: "margin:0;padding:1rem;border-radius:16px;background:var(--paper);border:1px solid var(--line);text-align:left;",
      });
      const reviewLink = make("a", {
        href: "https://play.google.com/store/apps/details?id=app.aisleagent.shopping",
        target: "_blank",
        rel: "noopener",
        className: "add-btn",
        textContent: "⭐ Leave a review",
        style: "min-height:48px;padding:.45rem 1rem;font-size:.84rem;text-decoration:none;display:inline-flex;align-items:center;gap:.35rem",
      });
      reviewLink.addEventListener("click", () => {
        try { localStorage.setItem("aislemate-reviewed-v1", "1"); } catch {}
      });
      const feedbackBtn = btn("Send feedback", () => {
        card.replaceChildren(
          make("div", { style: "font-weight:750;font-size:.9rem;color:var(--ink);margin-bottom:.3rem", textContent: "How can we make your next shop faster?" }),
          (() => {
            const form = make("form", { id: "amFeedbackForm", style: "display:flex;gap:.45rem;margin-top:.4rem" });
            const textInput = make("input", { type: "text", placeholder: "e.g. aisle order in my local Lidl...", id: "amFeedbackText", style: "flex:1;min-width:0;min-height:48px;padding:.45rem .75rem;border-radius:10px;border:1px solid var(--line);font-size:.86rem" });
            const sendBtn = make("button", { type: "submit", className: "add-btn", textContent: "Send", style: "min-height:48px;padding:.45rem .95rem;font-size:.84rem" });
            form.append(textInput, sendBtn);
            form.onsubmit = async (e) => {
              e.preventDefault();
              const msg = String(textInput?.value || "").trim();
              if (!msg) { textInput?.focus(); return; }
              const sentToCloud = await window.AisleHouseholdSync?.logAnonymousFeedback?.({
                message: msg,
                context: "end_of_shop",
              });
              if (sentToCloud) {
                toast("Thank you! Your feedback has been sent.");
                card.remove();
                return;
              }
              const mailHref = `mailto:matthewvize@gmail.com?subject=${encodeURIComponent("AisleAgent feedback")}&body=${encodeURIComponent(msg)}`;
              card.replaceChildren(
                make("div", { style: "font-weight:750;font-size:.9rem;color:var(--ink);margin-bottom:.3rem", textContent: "Send your feedback" }),
                make("p", { className: "catalog-note", style: "margin:0 0 .55rem", textContent: "You’re offline or browsing as a guest, so tap below to email this note directly." }),
                make("div", { style: "display:flex;gap:.45rem;flex-wrap:wrap" },
                  make("a", { href: mailHref, className: "add-btn", textContent: "Open email app", style: "min-height:48px;padding:.45rem 1rem;font-size:.84rem;text-decoration:none;display:inline-flex;align-items:center" }),
                  btn("Close", () => card.remove(), "list-btn")
                )
              );
            };
            return form;
          })()
        );
      }, "list-btn");
      card.append(
        make("div", { style: "display:flex;gap:.5rem;flex-wrap:wrap" }, reviewLink, feedbackBtn)
      );
      reviewTriggerNode = card;
    } else {
      const card = make("div", {
        className: "am-review-trigger-card",
        style: "margin:0;padding:1rem;border-radius:16px;background:var(--paper);border:1px solid var(--line);text-align:left;",
      });
      card.append(btn("Send feedback", () => {
        card.replaceChildren(
          make("div", { style: "font-weight:750;font-size:.9rem;color:var(--ink);margin-bottom:.3rem", textContent: "How can we make your next shop faster?" }),
          (() => {
            const form = make("form", { id: "amFeedbackForm", style: "display:flex;gap:.45rem;margin-top:.4rem" });
            const textInput = make("input", { type: "text", placeholder: "e.g. aisle order in my local Lidl...", id: "amFeedbackText", style: "flex:1;min-width:0;min-height:48px;padding:.45rem .75rem;border-radius:10px;border:1px solid var(--line);font-size:.86rem" });
            form.append(textInput, make("button", { type: "submit", className: "add-btn", textContent: "Send", style: "min-height:48px;padding:.45rem .95rem;font-size:.84rem" }));
            form.onsubmit = async (e) => {
              e.preventDefault();
              const msg = String(textInput?.value || "").trim();
              if (!msg) { textInput?.focus(); return; }
              const sentToCloud = await window.AisleHouseholdSync?.logAnonymousFeedback?.({ message: msg, context: "end_of_shop" });
              if (sentToCloud) { toast("Thank you! Your feedback has been sent."); card.remove(); return; }
              const mailHref = `mailto:matthewvize@gmail.com?subject=${encodeURIComponent("AisleAgent feedback")}&body=${encodeURIComponent(msg)}`;
              card.replaceChildren(
                make("p", { className: "catalog-note", textContent: "You’re offline or browsing as a guest, so tap below to email this note directly." }),
                make("a", { href: mailHref, className: "add-btn", textContent: "Open email app" })
              );
            };
            return form;
          })()
        );
      }, "list-btn"));
      reviewTriggerNode = card;
    }

    const LOYALTY_SCHEMES = {
      tesco: {
        name: "Tesco Clubcard",
        subtitle: "Open Tesco to scan your Clubcard at the till",
        url: "https://www.tesco.com/clubcard",
        appLinkUrl: "https://www.tesco.com/groceries/en-GB/",
        androidPackage: "com.tesco.grocery.view",
        badge: "Clubcard",
        accent: "#00539F",
      },
      sainsburys: {
        name: "Nectar Card",
        subtitle: "Open Nectar to scan your card at the till",
        url: "https://www.nectar.com/",
        androidPackage: "com.ga.loyalty.android.nectar.activities",
        badge: "Nectar",
        accent: "#8223D2",
      },
      morrisons: {
        name: "Morrisons More",
        subtitle: "Open Morrisons More to scan your card at the till",
        url: "https://my.morrisons.com/more/",
        androidPackage: "com.morrisons.matchandmore.app",
        badge: "More",
        accent: "#006937",
      },
      asda: {
        name: "Asda Rewards",
        subtitle: "Open Asda Rewards to scan your Cashpot card",
        url: "https://www.asda.com/rewards",
        androidPackage: "com.asda.rewards",
        badge: "Rewards",
        accent: "#78BE20",
      },
      lidl: {
        name: "Lidl Plus",
        subtitle: "Open Lidl Plus to scan your card & coupons",
        url: "https://www.lidl.co.uk/lidl-plus",
        androidPackage: "com.lidl.eci.lidlplus",
        badge: "Lidl Plus",
        accent: "#0050AA",
      },
      waitrose: {
        name: "myWaitrose",
        subtitle: "Open myWaitrose for your card & offers",
        url: "https://www.waitrose.com/ecom/my-waitrose",
        androidPackage: "com.waitrose.groceries",
        badge: "myWaitrose",
        accent: "#5C8018",
      },
      aldi: {
        noScheme: true,
        name: "Aldi",
        subtitle: "No loyalty card needed at Aldi — ready for checkout!",
      },
    };
    const buildAndroidIntentUrl = (url, pkg, fallbackUrl) => {
      try {
        const parsed = new URL(url);
        const path = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
        const scheme = parsed.protocol.replace(":", "") || "https";
        const fb = fallbackUrl || url;
        return `intent://${path}#Intent;scheme=${scheme};package=${pkg};S.browser_fallback_url=${encodeURIComponent(fb)};end`;
      } catch {
        return fallbackUrl || url;
      }
    };
    const isAndroidBrowser = /Android/i.test(navigator.userAgent || "") && typeof native?.openLoyaltyApp !== "function";
    let isEmbedded = false;
    try { isEmbedded = window.self !== window.top; } catch { isEmbedded = true; }
    const activeStoreKey = String(list?.storeId || selectedSupermarket || "").toLowerCase();
    const loyalty = LOYALTY_SCHEMES[activeStoreKey];
    let loyaltyNode = null;
    if (loyalty) {
      if (loyalty.noScheme) {
        loyaltyNode = make("div", {
          className: "am-loyalty-card",
          id: "amLoyaltyCard",
          style: "margin:0;padding:.85rem 1rem;border-radius:16px;background:var(--paper);border:1px solid var(--line);font-size:.84rem;color:var(--muted);text-align:left;",
          textContent: `💳 ${loyalty.subtitle}`,
        });
      } else {
        const playStoreUrl = loyalty.androidPackage
          ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(loyalty.androidPackage)}`
          : loyalty.url;
        const useAndroidIntent = isAndroidBrowser && !isEmbedded && Boolean(loyalty.androidPackage);
        const launchHref = useAndroidIntent
          ? buildAndroidIntentUrl(loyalty.appLinkUrl || loyalty.url, loyalty.androidPackage, playStoreUrl)
          : (isAndroidBrowser && loyalty.androidPackage ? playStoreUrl : loyalty.url);
        const linkAttrs = {
          href: launchHref,
          className: "add-btn",
          style: `min-height:48px;padding:.45rem 1rem;font-size:.84rem;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:.35rem;flex:none;background:${loyalty.accent};color:#fff;`,
          textContent: `Open ${loyalty.badge} →`,
          ariaLabel: `Open ${loyalty.name}`,
          onclick: (e) => {
            if (typeof native?.openLoyaltyApp === "function") {
              e.preventDefault();
              try {
                if (!native.openLoyaltyApp(activeStoreKey)) {
                  window.location.href = playStoreUrl;
                }
              } catch {
                window.location.href = playStoreUrl;
              }
            }
          },
        };
        if (!useAndroidIntent) {
          linkAttrs.target = "_blank";
          linkAttrs.rel = "noopener";
        }
        const openLink = make("a", linkAttrs);
        const webFallback = null;
        loyaltyNode = make("div", {
          className: "am-loyalty-card",
          id: "amLoyaltyCard",
          style: "margin:0;padding:.9rem 1rem;border-radius:16px;background:var(--paper);border:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;text-align:left;",
        },
          make("div", { style: "min-width:0;flex:1 1 160px;" },
            make("div", { style: "font-weight:800;font-size:.94rem;color:var(--ink);", textContent: `💳 ${loyalty.name}` }),
            make("div", { style: "font-size:.78rem;color:var(--muted);margin-top:.15rem;", textContent: loyalty.subtitle }),
            ...(webFallback ? [webFallback] : [])
          ),
          openLink
        );
      }
    }

    // Optional actual till total comparison (4.6)
    const tillInput = make("input", {
      type: "number",
      id: "amActualTillInput",
      inputMode: "decimal",
      min: "0.01",
      max: "5000",
      step: "0.01",
      placeholder: "e.g. 42.50",
      ariaLabel: "Actual till total in pounds",
      value: list._actualTillTotal ? String(list._actualTillTotal) : "",
      style: "flex:1;min-width:0;min-height:48px;padding:.4rem .65rem;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-size:.88rem;",
    });
    const tillFeedback = make("p", {
      className: "catalog-note",
      id: "amActualTillDiff",
      style: "margin:.3rem 0 0;font-size:.8rem;",
    });
    const renderTillDiff = (actualVal) => {
      if (!(actualVal > 0)) {
        tillFeedback.textContent = "";
        return;
      }
      const diff = Math.round((actualVal - total) * 100) / 100;
      if (Math.abs(diff) < 0.01) {
        tillFeedback.textContent = `Matched the £${total.toFixed(2)} estimate.`;
      } else if (diff < 0) {
        tillFeedback.textContent = `£${Math.abs(diff).toFixed(2)} less than estimated (£${total.toFixed(2)}).`;
      } else {
        tillFeedback.textContent = `£${diff.toFixed(2)} more than estimated (£${total.toFixed(2)}).`;
      }
    };
    if (list._actualTillTotal) renderTillDiff(Number(list._actualTillTotal));
    const tillCard = make("div", {
      id: "amActualTillCard",
      style: "padding:.75rem .9rem;border-radius:14px;background:var(--paper);border:1px solid var(--line);text-align:left;",
    },
      make("label", {
        htmlFor: "amActualTillInput",
        textContent: "What did it actually cost? (optional)",
        style: "display:block;font-size:.8rem;font-weight:750;color:var(--ink);margin-bottom:.35rem;",
      }),
      make("div", { style: "display:flex;gap:.45rem;align-items:center;" },
        make("span", { textContent: "£", style: "font-weight:750;color:var(--muted);" }),
        tillInput,
        btn("Compare", () => {
          const val = Number(tillInput.value);
          if (!Number.isFinite(val) || val <= 0 || val > 5000) {
            tillInput.focus();
            tillFeedback.textContent = "Enter a valid till total between £0.01 and £5000.";
            return;
          }
          list._actualTillTotal = Math.round(val * 100) / 100;
          renderTillDiff(list._actualTillTotal);
          window.AisleHouseholdSync?.logAnonymousShopTotal?.({
            store: activeStoreKey || "other",
            estimatedTotal: total,
            actualTotal: list._actualTillTotal,
            itemCount: allItems.length,
            currency: "GBP",
          });
          toast("Till total compared");
        }, "list-btn")
      ),
      tillFeedback
    );

    const topBackBtn = document.querySelector("#viewTour .am-tour-toprow > button[data-am-top-back]");
    const navRow = btnPrev?.closest(".nav-row");
    const stepPrompt = endOfShopStep === 2
      ? "At the till"
      : "";
    if (endOfShopStep === 2) secMeta.textContent = "Leave a review, then open your loyalty card to pay.";
    if (endOfShopStep === 3) {
      const allowSave = canSaveAndShare();
      secTitle.textContent = "Another shop down!";
      secMeta.textContent = allowSave
        ? `“${list.name}” has ${allItems.length} item${allItems.length === 1 ? "" : "s"}. Choose what to do with this list:`
        : `“${list.name}” has ${allItems.length} item${allItems.length === 1 ? "" : "s"}. Sign in with Google to save as a template.`;
      if (topBackBtn) topBackBtn.textContent = "← Back";
      if (navRow) navRow.hidden = true;
    } else {
      if (topBackBtn) topBackBtn.textContent = "← All aisles";
      if (navRow) navRow.hidden = false;
    }
    const summaryHead = stepPrompt
      ? [make("p", { className: "am-summary-prompt", id: "amEndOfShopPrompt", tabIndex: -1, textContent: stepPrompt })]
      : [];
    const summary = endOfShopStep === 1
      ? make("div", { className: "am-summary" },
          ...(trophyNode ? [trophyNode] : []),
          make("div", { className: "am-summary-stats" },
            make("div", { className: "am-summary-stat" },
              make("small", { textContent: "In the trolley" }),
              make("strong", { textContent: `${tickedCount} / ${allItems.length}` })
            ),
            make("div", { className: `am-summary-stat${over ? " over" : ""}` },
              make("strong", { textContent: `Estimated total £${total.toFixed(2)}` }),
              make("small", { textContent: spendSub })
            )
          ),
          ...summaryHead,
          ...leftoverNodes,
          ...missingNodes,
          tillCard,
          actions
        )
      : endOfShopStep === 2
        ? make("div", { className: "am-summary" },
            ...summaryHead,
            ...(reviewTriggerNode ? [reviewTriggerNode] : []),
            ...(loyaltyNode ? [loyaltyNode] : []),
            tillActions
          )
        : make("div", { className: "am-summary" },
            listActions
          );
    secItems.replaceChildren(summary);
    if (endOfShopFocusStep) {
      endOfShopFocusStep = false;
      setTimeout(() => document.getElementById("amEndOfShopPrompt")?.focus?.({ preventScroll: true }), 30);
    }

    const spokenKey = `${list.id}:${leftovers.length}:${missingEntries.length}:${tickedCount}`;
    const line = leftovers.length
      ? `You still have ${leftovers.length} item${leftovers.length === 1 ? "" : "s"} left.`
      : missingEntries.length
        ? `Ready for the tills — ${missingEntries.length} item${missingEntries.length === 1 ? " wasn't" : "s weren't"} in stock. You can add them to a new list at the end.`
        : "That’s the lot — ready when you are.";
    setGuide(line, { gentle: leftovers.length > 0 });
    if (endOfShopStep === 1 && lastSummaryListKey !== spokenKey) {
      lastSummaryListKey = spokenKey;
      window.AisleMateVoice?.speakOnce(line);
    }
  }

  const finishShopDialog = make("dialog", { id: "amFinishShopDialog", className: "am-dialog" });
  finishShopDialog.setAttribute("aria-labelledby", "amFinishShopTitle");
  finishShopDialog.addEventListener("click", (e) => {
    if (e.target === finishShopDialog) finishShopDialog.close();
  });
  document.body.append(finishShopDialog);

  function finishToNoList({ list, deleteList = false, saveTemplate = false, templateName = "" }) {
    capturePostShopCookMeals(list);
    let savedName = "";
    const allowSave = canSaveAndShare();
    if (saveTemplate && allowSave && typeof window._amSaveListAsTemplate === "function") {
      const saved = window._amSaveListAsTemplate(list, templateName);
      savedName = saved?.name || templateName || list.name;
    } else {
      saveTemplate = false;
    }
    if (deleteList && list && !list._isPlaceholder) {
      store.lists = store.lists.filter((l) => l.id !== list.id);
      store.activeId = store.lists[0]?.id || "";
    }
    store.noListSelected = true;
    lastSummaryListKey = "";
    aisleIndex = -1;
    saveStore();
    window.AisleAnalytics?.track?.("shop_finished");
    window._amOnFirstShopFinished?.();
    syncStoreSelects();
    syncAisleDropdowns();
    renderListsManager();
    redrawAll();
    if (finishShopDialog.open) finishShopDialog.close();
    if (saveTemplate && deleteList) {
      toast(`Saved “${savedName}” template & deleted list`);
    } else if (saveTemplate) {
      toast(`Saved “${savedName}” blank template`);
    } else if (deleteList) {
      toast(`Deleted “${list.name}”`);
    } else {
      toast("Shop finished — no list selected");
    }
  }

  function buildFinishListOptionNodes(list, { onClose = null } = {}) {
    const allowSave = canSaveAndShare();
    const closeIfOpen = () => {
      if (typeof onClose === "function") onClose();
      else if (finishShopDialog.open) finishShopDialog.close();
    };

    const keepPrimaryBtn = btn("Just finish (keep list)", () => {
      closeIfOpen();
      finishToNoList({ list, saveTemplate: false, deleteList: false });
    }, "primary");

    const reuseListBtn = btn("Clear ticks & reuse list", () => {
      capturePostShopCookMeals(list);
      list.done = [];
      list._done = new Set();
      list.missing = [];
      list._missing = new Set();
      seenMilestonesByList.delete(list.id);
      tickStreakByList.delete(list.id);
      lastSummaryListKey = "";
      endOfShopStep = 1;
      aisleIndex = -1;
      closeIfOpen();
      persistDone();
      redrawAll();
      toast("List cleared & ready for your next shop");
    }, "list-btn");

    // Secondary expandable "Save as template…" flow (input revealed & focused only when expanded)
    const tplInput = make("input", {
      type: "text",
      id: "amFinishTemplateName",
      value: list.name || "",
      placeholder: "Template name",
      ariaLabel: "Template name",
      style: "width:100%;box-sizing:border-box;padding:.55rem .75rem;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.92rem;margin:.25rem 0 .5rem;",
    });
    const deleteAfterCheck = make("input", {
      type: "checkbox",
      id: "amFinishDeleteAfter",
    });
    const tplPanel = make("div", {
      hidden: true,
      style: "padding:.75rem;border-radius:14px;border:1px solid var(--line);background:var(--paper);text-align:left;",
    },
      make("label", {
        htmlFor: "amFinishTemplateName",
        textContent: "Template name",
        style: "display:block;font-size:.8rem;font-weight:700;color:var(--muted);",
      }),
      tplInput,
      make("label", {
        htmlFor: "amFinishDeleteAfter",
        style: "display:flex;align-items:center;gap:.45rem;font-size:.84rem;color:var(--ink);margin-bottom:.6rem;cursor:pointer;",
      },
        deleteAfterCheck,
        make("span", { textContent: "Delete the finished list too" })
      ),
      btn("Save template", () => {
        closeIfOpen();
        finishToNoList({
          list,
          saveTemplate: true,
          deleteList: Boolean(deleteAfterCheck.checked),
          templateName: tplInput.value.trim() || list.name,
        });
      }, "primary")
    );
    const saveTemplateToggleBtn = btn("Save as template…", () => {
      const opening = tplPanel.hidden;
      tplPanel.hidden = !opening;
      if (opening) setTimeout(() => tplInput.focus(), 20);
    }, "list-btn");

    // Danger delete button with explicit confirmation naming the list
    const deleteConfirmBox = make("div", {
      hidden: true,
      style: "padding:.75rem;border-radius:14px;border:1px solid var(--red);background:var(--paper);text-align:left;",
    },
      make("p", {
        style: "margin:0 0 .55rem;font-size:.84rem;color:var(--ink);",
        textContent: `Permanently delete “${list.name}”?`,
      }),
      make("div", { style: "display:flex;gap:.5rem;flex-wrap:wrap;" },
        btn("Keep it", () => { deleteConfirmBox.hidden = true; deleteBtn.hidden = false; }, "list-btn"),
        btn(`Delete “${list.name}”`, () => {
          closeIfOpen();
          finishToNoList({ list, saveTemplate: false, deleteList: true });
        }, "list-btn danger")
      )
    );
    const deleteBtn = btn("Delete list", () => {
      deleteBtn.hidden = true;
      deleteConfirmBox.hidden = false;
    }, "list-btn danger");

    const missingEntries = getMissingEntries(list);
    const missingBanner = missingEntries.length
      ? make("div", { className: "am-finish-missing" },
          make("h4", { textContent: `${missingEntries.length} item${missingEntries.length === 1 ? "" : "s"} didn't have` }),
          make("p", {
            textContent: missingEntries.slice(0, 6).map((e) => e.it.name).join(", ")
              + (missingEntries.length > 6 ? ` + ${missingEntries.length - 6} more` : ""),
          }),
          btn(`Finish & move ${missingEntries.length} to a new list`, () => {
            closeIfOpen();
            createListFromMissing(list, { finishSource: true });
          }, "primary")
        )
      : null;

    return [
      ...(missingBanner ? [missingBanner] : []),
      keepPrimaryBtn,
      reuseListBtn,
      ...(allowSave ? [saveTemplateToggleBtn, tplPanel] : []),
      deleteBtn,
      deleteConfirmBox,
    ];
  }

  function openFinishShopDialog(list) {
    if (!list || list._isPlaceholder) return;
    const allowSave = canSaveAndShare();
    const itemCount = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);

    const headRow = make("div", {
      style: "display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:.35rem;",
    },
      make("h3", { id: "amFinishShopTitle", textContent: "I'm done — what next?", style: "margin:0;" }),
      make("button", {
        type: "button",
        className: "am-dialog-close",
        ariaLabel: "Close",
        textContent: "✕",
        onclick: () => finishShopDialog.close(),
      })
    );

    const optionNodes = buildFinishListOptionNodes(list, {
      onClose: () => { if (finishShopDialog.open) finishShopDialog.close(); },
    });
    for (const node of optionNodes) {
      if (node.tagName === "BUTTON") node.style.cssText = "width:100%;min-height:48px;";
    }

    const actionStack = make("div", {
      className: "am-summary-actions is-final",
      style: "display:flex;flex-direction:column;gap:.55rem;margin-top:.75rem;",
    }, ...optionNodes);

    finishShopDialog.replaceChildren(
      headRow,
      make("p", {
        className: "catalog-note",
        textContent: allowSave
          ? `“${list.name}” has ${itemCount} item${itemCount === 1 ? "" : "s"}. Saved templates start blank with nothing ticked.`
          : `“${list.name}” has ${itemCount} item${itemCount === 1 ? "" : "s"}. Sign in with Google if you want to save it as a template.`,
      }),
      actionStack
    );
    finishShopDialog.showModal();
  }

  // Enhance Tour (#route) hero + in-aisle Forgot something / Mark done / Learned order
  const baseRefreshCurrent = refreshCurrent;
  refreshCurrent = () => {
    const forgotBar = $("#amForgotBar");
    const secs = sections();
    const route = $("#route");
    const topBackBtn = document.querySelector("#viewTour .am-tour-toprow > button[data-am-top-back]");
    const navRow = btnPrev?.closest(".nav-row");
    if (topBackBtn) topBackBtn.textContent = "← All aisles";
    if (navRow) navRow.hidden = false;
    if (postShopCookMeals.length > 0 && aisleIndex < 0) {
      lastSummaryListKey = "";
      updateHeader();
      document.body.classList.remove("in-aisle", "in-end-of-shop");
      renderReadyToCookStrip();
      if (forgotBar) forgotBar.hidden = true;
      if (btnNext) btnNext.hidden = true;
      if (btnPrev) btnPrev.disabled = true;
      if (route) {
        route.hidden = false;
        route.replaceChildren(makePostShopReadyCookCard(postShopCookMeals));
      }
      setGuide("Everything’s packed away — pick a meal below to start cooking.", { gentle: false });
      updateStickyTotalBar();
      return;
    }
    if (store.noListSelected || !store.lists.length) {
      lastSummaryListKey = "";
      updateHeader();
      document.body.classList.remove("in-aisle", "in-end-of-shop");
      renderReadyToCookStrip();
      if (forgotBar) forgotBar.hidden = true;
      if (btnNext) btnNext.hidden = true;
      if (btnPrev) btnPrev.disabled = true;
      if (route) {
        route.hidden = false;
        route.replaceChildren(makeNoListCard());
      }
      setGuide("All done! Pick or create a list whenever you're ready for your next shop.", { gentle: true });
      updateStickyTotalBar();
      return;
    }
    if (btnNext) btnNext.hidden = false;
    const remainingCount = secs.reduce((n, s) => n + remainingIn(s).length, 0);
    const itemCountNow = secs.reduce((n, s) => n + (s.items || []).length, 0);
    // if (itemCountNow > 0 && remainingCount === 0 && aisleIndex < secs.length)
    if (!allowBrowseFinishedAisles && itemCountNow > 0 && remainingCount === 0 && aisleIndex < secs.length) {
      aisleIndex = secs.length;
    }
    if (aisleIndex >= secs.length && secs.length > 0) {
      allowBrowseFinishedAisles = false;
      setPostShopCookMeals([]);
      updateHeader();
      document.body.classList.add("in-aisle", "in-end-of-shop");
      renderReadyToCookStrip();
      if (route) route.hidden = true;
      btnPrev.textContent = "← Back to aisles";
      renderEndOfShopSummary(secs);
      if (forgotBar) forgotBar.hidden = true;
      if (canSaveAndShare()) {
        try { localStorage.setItem(window.AisleMateKeys?.AISLE_POS_KEY || "aislemate-aisle-pos", `${store.activeId}|${aisleIndex}`); } catch {}
      }
      try { window.dispatchEvent(new CustomEvent("aislemate-shop-completed")); } catch {}
      updateStickyTotalBar();
      return;
    }

    lastSummaryListKey = "";
    endOfShopStep = 1;
    if (aisleIndex >= 0) setPostShopCookMeals([]);
    document.body.classList.remove("in-end-of-shop");
    renderReadyToCookStrip();
    btnPrev.textContent = "← Back";
    baseRefreshCurrent();

    // Own active Tour aisle row rendering so finishing an aisle only speaks once cleanly
    if (aisleIndex >= 0 && aisleIndex < secs.length) {
      const sec = secs[aisleIndex];
      const sid = activeStoreId();
      const ordered = orderedAisleItems(sec, sid);
      const orderBar = makeOrderBar(sec);
      if (sec.items.length) {
        const leftNow = remainingIn(sec);
        const usedSecs = secs.filter((s) => s.items.length > 0);
        const at = usedSecs.indexOf(sec);
        if (at >= 0) {
          secMeta.textContent = `Aisle ${at + 1} of ${usedSecs.length} · ${leftNow.length ? `${leftNow.length} left` : "All done here"}${sec.tip ? ` · ${sec.tip}` : ""}`;
        }
        secItems.replaceChildren(
          ...(orderBar ? [orderBar] : []),
          ...ordered.map((it) => renderItemRow(sec, it, {
            missingInModal: true,
            onChange: () => {
              const still = remainingIn(sec);
              if (!still.length) {
                const hasOther = sections().some((s) => s.id !== sec.id && remainingIn(s).length > 0);
                setGuide(hasOther
                  ? (ShoppingCore.pickRotatingLine?.("aisle_cleared") || "Aisle done. Pick the next one.")
                  : (ShoppingCore.pickRotatingLine?.("complete") || "All items ticked off."));
              } else if (still.length <= 2) {
                setGuide(`Nearly there — left: ${still.map((i) => i.name).join(", ")}.`);
              }
            },
          }))
        );
      }
      if (forgotBar) forgotBar.hidden = false;
    } else {
      if (forgotBar) forgotBar.hidden = true;
    }

    if (route && !route.hidden) {
      route.querySelector(".am-route-hero")?.remove();
      route.querySelector(".am-route-body")?.remove();
      route.querySelector(".am-fsd-shell")?.remove();
      const big = route.querySelector(".big");
      const sub = route.querySelector("p");
      const total = basketTotal();
      const sid = activeStoreId();
      const budget = Number(store.budgets?.[activeList().id]) || 0;
      const itemCount = totalItems();
      const leftCount = secs.reduce((n, s) => n + remainingIn(s).length, 0);
      if (btnNext) btnNext.hidden = leftCount === 0;
      const firstOpenRow = route.querySelector(":scope > button:not(.done)");
      if (firstOpenRow) {
        firstOpenRow.classList.add("next-up");
        const countEl = firstOpenRow.querySelector("small");
        if (countEl && !countEl.textContent.includes("Next")) countEl.textContent = `Next · ${countEl.textContent}`;
      }
      const hero = make("div", { className: "am-route-hero" },
        make("img", { src: "assets/hero-aisles.jpg", alt: "Supermarket aisle walking route", loading: "eager" })
      );
      const estLabel = total > 0
        ? (budget > 0 ? ` · est. £${total.toFixed(2)} of £${budget.toFixed(2)}` : ` · est. £${total.toFixed(2)}`)
        : "";
      let mapDrawerOpen = Boolean(window._amMapDrawerOpen);
      const mapToggleBtn = btn(mapDrawerOpen ? "Hide map" : "Map & find", () => {
        mapDrawerOpen = !mapDrawerOpen;
        window._amMapDrawerOpen = mapDrawerOpen;
        fsdShell.hidden = !mapDrawerOpen;
        mapToggleBtn.textContent = mapDrawerOpen ? "Hide map" : "Map & find";
        mapToggleBtn.classList.toggle("active", mapDrawerOpen);
      }, `am-fsd-near-btn${mapDrawerOpen ? " active" : ""}`);
      mapToggleBtn.id = "amMapToggleBtn";

      const topBar = make("div", { className: "am-route-top" },
        make("span", { style: "font-variant-numeric:tabular-nums" },
          make("strong", { textContent: storeRegionNote(sid) ? `${activeStoreName(sid)} · ${storeRegionNote(sid)}` : activeStoreName(sid) }),
          estLabel
        ),
        make("div", { className: "am-fsd-bar-actions" },
          mapToggleBtn,
          btn("Change shop", openShopSwitcher, "")
        )
      );
      const emptyActions = !itemCount ? make("div", { className: "am-route-empty-actions" },
        btn("＋ Add items", () => { showView("list"); setTimeout(() => { document.querySelector("#amBrowseWrap")?.scrollIntoView({ behavior: "smooth", block: "start" }); productSearch?.focus(); }, 120); }, "primary"),
        btn("Pick a recipe", () => showView("recipes"), ""),
        btn("List templates", () => openTemplatesDialog(), "")
      ) : (leftCount === 0 ? make("div", { className: "am-route-empty-actions" },
        btn("Before the tills", () => { aisleIndex = secs.length; refreshCurrent(); scrollTo(0, 0); }, "primary"),
        btn("Start fresh", () => {
          const list = activeList();
          const before = JSON.stringify(list);
          showConfirm(
            "Clear all ticks?",
            `Unticks everything on “${list.name}” so you can start a fresh shop.`,
            "Clear ticks",
            () => {
              list.done = [];
              list._done = new Set();
              lastSummaryListKey = "";
              aisleIndex = -1;
              persistDone();
              redrawAll();
              toast("List reset for your next shop", () => {
                Object.assign(list, JSON.parse(before));
                list._done = null;
                redrawAll();
              });
            }
          );
        }, "")
      ) : null);
      const usedSecs = secs.filter((s) => (s.items || []).length > 0);
      const doneSecs = usedSecs.filter((s) => remainingIn(s).length === 0).length;
      const routeProgress = usedSecs.length > 0 && doneSecs > 0 && leftCount > 0
        ? make("span", { className: "am-route-progress", textContent: `${doneSecs} of ${usedSecs.length} aisles done` })
        : null;
      const body = make("div", { className: "am-route-body" },
        topBar,
        ...(big ? [big] : []),
        ...(sub ? [sub] : []),
        ...(routeProgress ? [routeProgress] : []),
        ...(emptyActions ? [emptyActions] : [])
      );

      // Optional collapsible Map & Item Finder drawer (never steals focus from the shopping list)
      const fsdShell = make("div", { className: "am-fsd-shell", id: "amFsdMap", hidden: !mapDrawerOpen });
      let fsdQuery = window._amFsdQuery || "";
      const findIn = make("input", {
        type: "text",
        inputMode: "search",
        className: "am-fsd-find",
        placeholder: "Which aisle has…? e.g. cumin, foil, eggs",
        value: fsdQuery,
        ariaLabel: "Find which aisle an item is in",
        autocomplete: "off",
      });
      const findClear = make("button", {
        type: "button",
        className: "am-fsd-find-clear",
        textContent: "×",
        ariaLabel: "Clear item finder",
        hidden: !fsdQuery,
      });
      const finderResultEl = make("div");
      const nearStatusEl = make("div", { className: "am-map-meta", hidden: true });
      const stepsWrap = make("div", { className: "am-map-steps" });

      const nearMeIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
      const setNearMeLabel = (label, busy = false) => {
        nearMeBtn.disabled = busy;
        nearMeBtn.innerHTML = busy ? label : `${nearMeIcon}<span>${label}</span>`;
      };
      const nearMeBtn = make("button", { type: "button", className: "am-fsd-near-btn" });
      setNearMeLabel("Nearest shop");
      nearMeBtn.addEventListener("click", async () => {
        if (!navigator.geolocation) {
          toast("Location not supported here — use Change shop instead.");
          return;
        }
        setNearMeLabel("Locating…", true);
        navigator.geolocation.getCurrentPosition(async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            const query = `[out:json][timeout:6];node["shop"="supermarket"](around:1500,${latitude},${longitude});out body 5;`;
            const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`);
            const data = res.ok ? await res.json() : null;
            const el = (data?.elements || []).find((x) => x.tags?.name || x.tags?.brand);
            if (!el) {
              nearStatusEl.hidden = false;
              nearStatusEl.textContent = "No mapped supermarkets found within 1.5 km.";
              return;
            }
            const nm = String(el.tags.brand || el.tags.name || "");
            const match = allStores().find((s) => nm.toLowerCase().includes(s.name.replace("’", "").toLowerCase()) || nm.toLowerCase().includes(s.id));
            nearStatusEl.hidden = false;
            nearStatusEl.replaceChildren(
              document.createTextNode(`Nearest: ${nm} · `),
              make("a", {
                href: `https://www.openstreetmap.org/?mlat=${el.lat}&mlon=${el.lon}#map=17/${el.lat}/${el.lon}`,
                target: "_blank",
                rel: "noopener noreferrer",
                textContent: "Open in OpenStreetMap",
                style: "color:var(--primary);font-weight:700",
              })
            );
            if (match && match.id !== sid) {
              switchActiveStore(match.id);
              toast(`Detected ${nm} — switched to ${match.name}`);
            }
          } catch {
            toast("Could not look up nearby shops right now.");
          } finally {
            setNearMeLabel("Nearest shop");
          }
        }, () => {
          setNearMeLabel("Nearest shop");
          toast("Location permission skipped — pick your shop manually.");
        }, { timeout: 6000, maximumAge: 60000 });
      });

      const editOrderBtn = btn(`Edit ${activeStoreName(sid)} layout`, () => {
        aisleEditorOpen = true;
        showView("lists");
        const sd = $("#amStoreDetails");
        if (sd) sd.open = true;
        renderStorePanel();
        setTimeout(() => (sd || storePanel).scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }, "am-fsd-near-btn");

      const renderFinderDrawer = () => {
        const cleanQ = fsdQuery.trim();
        findClear.hidden = !cleanQ;
        finderResultEl.replaceChildren();
        if (cleanQ.length >= 2) {
          const normQ = ShoppingCore.normalizeName(cleanQ);
          let listHit = null;
          for (const sec of secs) {
            for (const it of sec.items || []) {
              if (ShoppingCore.normalizeName(it.name).includes(normQ)) {
                listHit = { sec, it, done: doneSet().has(itemKey(sec.id, it.name)) };
                break;
              }
            }
            if (listHit) break;
          }
          if (listHit) {
            finderResultEl.append(
              make("div", { className: "am-fsd-finder-card" },
                make("div", {},
                  make("strong", { textContent: `${listHit.it.name} → ${listHit.sec.title}` }),
                  make("small", { textContent: listHit.done ? "Already ticked off on this list" : (listHit.sec.tip || "On your current list") })
                ),
                make("div", { className: "am-fsd-finder-btns" },
                  btn("Open aisle", () => {
                    const idx = secs.findIndex((s) => s.id === listHit.sec.id);
                    if (idx >= 0) { aisleIndex = idx; refreshCurrent(); scrollTo(0, 0); }
                  }, "add-btn")
                )
              )
            );
          } else {
            const resolved = resolveAisle(cleanQ, [], sid);
            const sec = secs.find((s) => s.id === resolved.aisleId);
            if (sec) {
              finderResultEl.append(
                make("div", { className: "am-fsd-finder-card" },
                  make("div", {},
                    make("strong", { textContent: `“${cleanQ}” → ${sec.title}` }),
                    make("small", { textContent: `${sec.tip || "Estimated aisle"} · not on list yet` })
                  ),
                  make("div", { className: "am-fsd-finder-btns" },
                    btn("+ Add", () => {
                      addSmartItems([{ name: cleanQ, qty: 1, unit: "each", aisleId: sec.id }]);
                      fsdQuery = "";
                      window._amFsdQuery = "";
                    }, "add-btn"),
                    btn("Open aisle", () => {
                      const idx = secs.findIndex((s) => s.id === sec.id);
                      if (idx >= 0) { aisleIndex = idx; refreshCurrent(); scrollTo(0, 0); }
                    }, "list-btn")
                  )
                )
              );
            }
          }
        }

        const activeSecs = secs.filter((s) => (s.items || []).length > 0);
        const listToRender = activeSecs.length ? activeSecs : secs;
        const sName = activeStoreName(sid);
        let suppressMapClickUntil = 0;

        const confirmMapMove = (fromIdx, toIdx) => {
          const clamped = Math.max(0, Math.min(listToRender.length - 1, toIdx));
          if (fromIdx < 0 || clamped === fromIdx) return;
          const movedSec = listToRender[fromIdx];
          const targetSec = listToRender[clamped];
          if (!movedSec || !targetSec || movedSec.id === targetSec.id) return;
          const shortTitle = movedSec.title.split(",")[0].trim();
          const allAisles = getStoreAisles(sid);
          const fromAll = allAisles.findIndex((a) => a.id === movedSec.id);
          const toAll = allAisles.findIndex((a) => a.id === targetSec.id);
          if (fromAll < 0 || toAll < 0 || fromAll === toAll) return;
          const nextAll = window.ShoppingCore?.reorderAisles
            ? window.ShoppingCore.reorderAisles(allAisles, fromAll, toAll)
            : (() => {
                const copy = [...allAisles];
                const [item] = copy.splice(fromAll, 1);
                copy.splice(toAll, 0, item);
                return copy;
              })();
          showConfirm(
            `Save new ${sName} order?`,
            `Move “${shortTitle}” from position ${fromIdx + 1} to ${clamped + 1} on your ${sName} map? This will always be saved for ${sName}.`,
            `Save for ${sName}`,
            () => {
              applyAislesChange(sid, nextAll);
              announceAisleMove(shortTitle, clamped, listToRender.length);
              toast(`Saved ${sName} aisle order`);
            }
          );
        };

        stepsWrap.setAttribute("role", "list");
        stepsWrap.setAttribute("aria-label", `${sName} walking order`);
        stepsWrap.replaceChildren(
          ...listToRender.map((sec, i) => {
            const left = remainingIn(sec).length;
            const totalInSec = (sec.items || []).length;
            const shortTitle = sec.title.split(",")[0].trim();
            const handle = make("button", {
              type: "button",
              className: "am-aisle-handle",
              "aria-label": `Hold and drag to reorder ${shortTitle} (position ${i + 1} of ${listToRender.length}). Use arrow keys to move.`,
              title: "Hold and drag to reorder (or use arrow keys)",
            });
            handle.innerHTML = DRAG_GRIP_SVG;
            handle.addEventListener("keydown", (e) => {
              if (e.key === "ArrowUp") { e.preventDefault(); confirmMapMove(i, i - 1); }
              else if (e.key === "ArrowDown") { e.preventDefault(); confirmMapMove(i, i + 1); }
              else if (e.key === "Home") { e.preventDefault(); confirmMapMove(i, 0); }
              else if (e.key === "End") { e.preventDefault(); confirmMapMove(i, listToRender.length - 1); }
            });
            const openBtn = make("button", {
              type: "button",
              className: "am-map-step",
              onclick: () => {
                if (Date.now() < suppressMapClickUntil) return;
                const idx = secs.findIndex((s) => s.id === sec.id);
                if (idx >= 0) { aisleIndex = idx; refreshCurrent(); scrollTo(0, 0); }
              },
            },
            make("span", { className: "am-map-step-label" },
              make("em", { className: "am-map-step-num", textContent: `${i + 1}.` }),
              document.createTextNode(shortTitle)
            ),
            ...(left > 0 ? [make("b", { textContent: String(left) })] : []));
            return make("div", {
              className: `am-map-step-row${left > 0 ? " has" : (totalInSec > 0 ? " done" : "")}`,
              role: "listitem",
              "data-aisle-id": sec.id,
            }, handle, openBtn);
          })
        );
        attachAisleDragHandlers(stepsWrap, sid, listToRender, {
          rowSelector: ".am-map-step-row",
          numSelector: ".am-map-step-num",
          formatNum: (i) => `${i + 1}.`,
          longPressRow: true,
          onDragEnd: () => { suppressMapClickUntil = Date.now() + 360; },
          onDrop: (startIndex, targetIndex) => {
            suppressMapClickUntil = Date.now() + 360;
            confirmMapMove(startIndex, targetIndex);
          },
        });
      };

      findIn.addEventListener("input", () => {
        fsdQuery = findIn.value;
        window._amFsdQuery = fsdQuery;
        renderFinderDrawer();
      });
      findClear.addEventListener("click", () => {
        fsdQuery = "";
        window._amFsdQuery = "";
        findIn.value = "";
        renderFinderDrawer();
        findIn.focus();
      });

      renderFinderDrawer();
      const layoutSummary = hasCustomStoreOrder(sid)
        ? `Using your custom ${activeStoreName(sid)} walking order.`
        : (storeLayoutHint(sid) ? `Typical ${activeStoreName(sid)} flow: ${storeLayoutHint(sid)}` : "");
      fsdShell.append(
        make("div", { className: "am-fsd-find-wrap" }, findIn, findClear),
        finderResultEl,
        make("div", { className: "am-map-tools" },
          make("div", { className: "am-fsd-bar-actions" }, nearMeBtn, editOrderBtn)
        ),
        ...(layoutSummary ? [make("p", { className: "am-route-hint", textContent: layoutSummary })] : []),
        make("p", { className: "am-map-meta am-map-drag-hint", textContent: `Hold and drag an aisle to reorder — you’ll confirm before saving for ${activeStoreName(sid)}.` }),
        nearStatusEl,
        stepsWrap
      );

      route.prepend(hero, body, fsdShell);
    }
    const tourCard = $("#viewTour .section-card");
    if (tourCard && aisleIndex < 0 && forgotBar) forgotBar.hidden = true;
    updateStickyTotalBar();
  };

  // ---------- 6. ENHANCED EDIT ITEM DIALOG (NO PANTRY) ----------
  const editDialog = make("dialog", { id: "amEditDialog", className: "am-dialog" });
  editDialog.setAttribute("aria-labelledby", "amEditTitle");
  document.body.append(editDialog);

  function openEnhancedEdit(sec, it) {
    const sid = activeStoreId();
    const sName = activeStoreName(sid);
    const defs = getStoreAisles(sid);
    const nameIn = make("input", { type: "text", value: it.name });
    const unitIn = make("select", {}, ...UNITS.map((u) => new Option(u === "l" ? "litres" : u, u)));
    if (it.unit && !UNITS.includes(it.unit)) unitIn.add(new Option(it.unit, it.unit));
    unitIn.value = it.unit || "each";
    let lastEditUnit = unitIn.value;
    const initStepCfg = ShoppingCore.getUnitStepConfig ? ShoppingCore.getUnitStepConfig(unitIn.value) : { step: 1 };
    const qtyIn = make("input", { type: "number", min: 0, step: String(initStepCfg.step), value: it.qty ?? 1, inputMode: "decimal", ariaLabel: "Quantity" });
    const editMinusBtn = make("button", { type: "button", className: "am-qty-step-btn minus", textContent: "−" });
    const editPlusBtn = make("button", { type: "button", className: "am-qty-step-btn plus", textContent: "+" });
    const syncEditStepper = () => {
      const u = unitIn.value || "each";
      const cfg = ShoppingCore.getUnitStepConfig ? ShoppingCore.getUnitStepConfig(u) : { step: 1 };
      const cur = Number(qtyIn.value) || 0;
      const rm = cur <= 0 || (ShoppingCore.stepItemQty ? ShoppingCore.stepItemQty(cur, u, -1) <= 0 : cur <= 1);
      qtyIn.step = String(cfg.step);
      editMinusBtn.classList.toggle("is-remove", rm);
      editMinusBtn.setAttribute("aria-label", rm ? `Set ${it.name} to 0 to remove` : `Decrease quantity by ${cfg.step} ${u}`);
      editPlusBtn.setAttribute("aria-label", `Increase quantity by ${cfg.step} ${u}`);
    };
    editMinusBtn.addEventListener("click", () => {
      const u = unitIn.value || "each";
      const next = ShoppingCore.stepItemQty ? ShoppingCore.stepItemQty(qtyIn.value, u, -1) : Math.max(0, (Number(qtyIn.value) || 0) - 1);
      qtyIn.value = ShoppingCore.formatQtyValue ? ShoppingCore.formatQtyValue(next) : String(next);
      syncEditStepper();
    });
    editPlusBtn.addEventListener("click", () => {
      const u = unitIn.value || "each";
      const next = ShoppingCore.stepItemQty ? ShoppingCore.stepItemQty(qtyIn.value, u, 1) : (Number(qtyIn.value) || 0) + 1;
      qtyIn.value = ShoppingCore.formatQtyValue ? ShoppingCore.formatQtyValue(next) : String(next);
      syncEditStepper();
    });
    qtyIn.addEventListener("input", syncEditStepper);
    unitIn.addEventListener("change", () => {
      const nextUnit = unitIn.value || "each";
      const curQty = Number(qtyIn.value);
      if (Number.isFinite(curQty) && curQty > 0 && ShoppingCore.convertQtyForUnitChange) {
        const converted = ShoppingCore.convertQtyForUnitChange(curQty, lastEditUnit, nextUnit);
        qtyIn.value = ShoppingCore.formatQtyValue ? ShoppingCore.formatQtyValue(converted) : String(converted);
      }
      lastEditUnit = nextUnit;
      syncEditStepper();
    });
    syncEditStepper();
    const editQtyWrap = make("div", { className: "am-edit-qty-wrap" }, editMinusBtn, qtyIn, editPlusBtn);
    const aisleIn = make("select", {}, ...defs.map((a) => new Option(a.title, a.id)));
    aisleIn.value = defs.some((a) => a.id === sec.id) ? sec.id : (defs[0]?.id || sec.id);
    const similarKw = extractSimilarKeyword(it.name);
    const hasKwRule = Boolean(similarKw && store.aisleKeywordOverrides?.[sid]?.[similarKw] === sec.id);
    const rememberCb = make("input", { type: "checkbox", checked: isAisleVerified(it.name, sid) });
    const similarCb = similarKw ? make("input", { type: "checkbox", checked: hasKwRule }) : null;
    const savedSpot = store.shelfSpots?.[sid]?.[ShoppingCore.normalizeName(it.name)] || {};
    const spotIn = make("input", {
      type: "text",
      value: savedSpot.bay || "",
      placeholder: "e.g. Bay 4 · Left · Middle shelf",
      ariaLabel: "Shelf spot or bay",
    });
    const noteIn = make("input", { type: "text", value: it.note || "", placeholder: "Optional note" });
    const priceIn = make("input", { type: "number", min: 0, step: "0.01", value: typeof it.price === "number" ? it.price : "", placeholder: "Est. £" });
    const priceLookupBox = make("div", { className: "am-price-lookup" });
    const priceLookupStatus = make("p", { className: "catalog-status", style: "margin:0" });
    const livePriceBtn = btn("Live price", async () => {
      const q = nameIn.value.trim();
      const code = String(it.productCode || "").replace(/\D/g, "");
      if (q.length < 2 && code.length < 6) {
        priceLookupStatus.textContent = "Enter an item name first.";
        return;
      }
      if (!navigator.onLine) {
        priceLookupStatus.textContent = "Offline — using local UK price estimates right now.";
        return;
      }
      priceLookupStatus.textContent = `Looking up live UK prices for “${q || code}”…`;
      priceLookupBox.replaceChildren();
      const { prices, matches, summary } = await fetchLivePrices({
        codes: code.length >= 6 ? [code] : [],
        query: q,
        shopId: sid,
      });
      const options = [];
      if (code && prices[code]) {
        for (const e of prices[code].entries || []) {
          options.push({
            name: e.productName || q,
            price: e.price,
            store: e.store,
            date: e.date,
            discounted: e.discounted,
            quantity: "",
            exact: true,
          });
        }
      }
      for (const m of matches || []) {
        if (options.some((o) => o.price === m.price && o.store === m.store && o.date === m.date)) continue;
        options.push(m);
        if (options.length >= 6) break;
      }
      if (!options.length) {
        priceLookupStatus.textContent = `No crowd-sourced UK reports for “${q || code}” yet.`;
        return;
      }
      priceLookupStatus.textContent = summary
        ? `Tap a UK report to apply (${options.length} shown · median £${summary.medianPrice.toFixed(2)}):`
        : "Tap a UK report to apply its price:";
      priceLookupBox.replaceChildren(
        ...options.slice(0, 5).map((opt) => {
          const rowBtn = make("button", {
            type: "button",
            className: `am-price-pick${Number(priceIn.value) === opt.price ? " picked" : ""}`,
            onclick: () => {
              priceIn.value = opt.price.toFixed(2);
              priceLookupBox.querySelectorAll(".am-price-pick").forEach((b) => b.classList.remove("picked"));
              rowBtn.classList.add("picked");
              toast(`Applied £${opt.price.toFixed(2)} (${opt.store})`);
            },
          },
            make("span", { className: "am-price-pick-copy" },
              make("strong", { textContent: (opt.exact ? "★ Exact SKU · " : "") + opt.name + (opt.quantity ? ` (${opt.quantity})` : "") }),
              make("small", { textContent: formatLiveSource(opt) })
            ),
            make("span", { className: "am-price-pick-val", textContent: `£${opt.price.toFixed(2)}` })
          );
          return rowBtn;
        })
      );
    }, "list-btn");
    const isFav = store.favourites.some((f) => ShoppingCore.normalizeName(f.name) === ShoppingCore.normalizeName(it.name));
    const favCb = make("input", { type: "checkbox", checked: isFav });

    const take = () => {
      const idx = sec.items.indexOf(it);
      if (idx >= 0) sec.items.splice(idx, 1);
      return doneSet().delete(itemKey(sec.id, it.name));
    };

    const allowSave = canSaveAndShare();
    editDialog.replaceChildren(
      make("h3", { id: "amEditTitle", textContent: "Edit or move item" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Item name", nameIn),
        make("label", {}, `Aisle in ${sName}`, aisleIn),
        make("div", { className: "am-edit-row" },
          make("label", {}, "Quantity (0 removes)", editQtyWrap),
          make("label", {}, "Unit", unitIn)
        ),
        make("label", {}, "Price (£, optional)",
          make("div", { className: "am-price-inline" }, priceIn, livePriceBtn)
        ),
        priceLookupStatus,
        priceLookupBox,
        ...(allowSave ? [make("label", {}, `Shelf spot in ${sName} (optional)`, spotIn)] : []),
        make("label", {}, "Note", noteIn),
        ...(allowSave ? [
          make("label", { className: "am-checkline" }, rememberCb, `Remember aisle for ${sName}`),
          ...(similarCb ? [make("label", { className: "am-checkline" }, similarCb, `Also default similar items (“${similarKw}”) here`)] : []),
          make("label", { className: "am-checkline" }, favCb, "Save to Favourites"),
        ] : [
          make("p", { className: "catalog-status", style: "margin:.15rem 0 0", textContent: "Local device mode — edits apply to this session; sign in to sync aisle customisations across devices." }),
        ])
      ),
      make("div", { className: "am-actions" },
        btn("Delete", () => {
          editDialog.close();
          confirmDeleteItem(sec, it);
        }, "list-btn danger"),
        make("span", { className: "spacer" }),
        btn("Cancel", () => editDialog.close(), "list-btn"),
        btn("Save", () => {
          clearAutoSkip();
          const nextName = nameIn.value.trim() || it.name;
          const rawQty = qtyIn.value.trim();
          const parsedQty = rawQty === "" ? (it.qty || 1) : Number(rawQty);
          if (Number.isFinite(parsedQty) && parsedQty <= 0) {
            const snapshot = { secId: sec.id, item: { ...it }, wasTicked: take() };
            persistDone();
            redrawAll();
            editDialog.close();
            if (typeof window._amSyncProductCards === "function") window._amSyncProductCards();
            toast(`Removed “${it.name}”`, () => {
              const targetSec = activeList().sections.find((s) => s.id === snapshot.secId) || activeList().sections[0];
              if (!targetSec) return;
              targetSec.items.push(snapshot.item);
              if (snapshot.wasTicked) doneSet().add(itemKey(targetSec.id, snapshot.item.name));
              persistDone();
              redrawAll();
              if (typeof window._amSyncProductCards === "function") window._amSyncProductCards();
            }, "Undo");
            return;
          }
          const nextQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : (it.qty || 1);
          const nextUnit = unitIn.value || "each";
          const nextPrice = priceIn.value === "" ? undefined : Number(priceIn.value);
          const to = activeList().sections.find((s) => s.id === aisleIn.value) || sec;
          const ticked = take();
          const changedAisle = aisleIn.value !== sec.id;
          const nextKw = extractSimilarKeyword(nextName);
          const verified = allowSave && (rememberCb.checked || changedAisle || Boolean(similarCb?.checked));
          if (allowSave) {
            if (verified) {
              store.aisleOverrides[sid] = store.aisleOverrides[sid] || {};
              store.aisleOverrides[sid][ShoppingCore.normalizeName(nextName)] = to.id;
            } else if (store.aisleOverrides[sid]) {
              delete store.aisleOverrides[sid][ShoppingCore.normalizeName(nextName)];
            }
            if (nextKw && similarCb?.checked) {
              store.aisleKeywordOverrides[sid] = store.aisleKeywordOverrides[sid] || {};
              store.aisleKeywordOverrides[sid][nextKw] = to.id;
            } else if (nextKw && store.aisleKeywordOverrides?.[sid]?.[nextKw] && !similarCb?.checked) {
              delete store.aisleKeywordOverrides[sid][nextKw];
            }
            const spotVal = spotIn.value.trim();
            const normKey = ShoppingCore.normalizeName(nextName);
            if (spotVal) {
              store.shelfSpots[sid] = store.shelfSpots[sid] || {};
              store.shelfSpots[sid][normKey] = { bay: spotVal };
            } else if (store.shelfSpots?.[sid]?.[normKey]) {
              delete store.shelfSpots[sid][normKey];
            }
          }
          const next = {
            ...it,
            name: nextName,
            qty: nextQty,
            unit: nextUnit,
            note: noteIn.value.trim(),
            aisleId: to.id,
            aisleVerified: verified,
          };
          if (nextPrice !== undefined && Number.isFinite(nextPrice)) next.price = nextPrice;
          else delete next.price;
          if (ShoppingCore.normalizeName(nextName) !== ShoppingCore.normalizeName(it.name)) {
            delete next.sources;
          } else if (Array.isArray(it.sources) && ShoppingCore.syncSources) {
            Object.assign(next, ShoppingCore.syncSources(next));
          }
          to.items.push(next);
          // Quantity increased in edit = another one needed, don't stay ticked
          if (ticked && !ShoppingCore.qtyIncreased?.(it.qty, it.unit, nextQty, nextUnit)) doneSet().add(itemKey(to.id, next.name));
          let alsoMoved = 0;
          if (allowSave && nextKw && similarCb?.checked) {
            alsoMoved = applyKeywordToMatchingItems(nextKw, to.id, sid);
          }
          if (allowSave) {
            const norm = ShoppingCore.normalizeName(nextName);
            store.favourites = store.favourites.filter((f) => ShoppingCore.normalizeName(f.name) !== norm);
            if (favCb.checked) {
              store.favourites.push({
                name: nextName,
                qty: nextQty,
                unit: nextUnit,
                ...(next.price !== undefined ? { price: next.price } : {}),
              });
            }
          }
          persistDone();
          const inActiveTourAisle = !viewTour.hidden && aisleIndex >= 0 && sections()[aisleIndex]?.id === sec.id;
          if (inActiveTourAisle && remainingIn(sec).length === 0 && (changedAisle || sec.items.length === 0)) {
            editDialog.close();
            returnToMapOrFinish(sections(), sec.id, true);
          } else {
            redrawAll();
            editDialog.close();
          }
          if (typeof window._amSyncProductCards === "function") window._amSyncProductCards();
          if (allowSave && changedAisle && nextKw && !similarCb?.checked) {
            toast(`Saved ${nextName} → ${to.title} for ${sName}`, () => {
              store.aisleKeywordOverrides[sid] = store.aisleKeywordOverrides[sid] || {};
              store.aisleKeywordOverrides[sid][nextKw] = to.id;
              const moved = applyKeywordToMatchingItems(nextKw, to.id, sid);
              saveStore();
              redrawAll();
              toast(moved
                ? `Defaulted “${nextKw}” items → ${to.title} (${moved} moved)`
                : `Defaulted future “${nextKw}” items → ${to.title}`);
            }, `Also “${nextKw}”`);
          } else if (alsoMoved) {
            toast(`Moved ${nextName} + ${alsoMoved} similar → ${to.title}`);
          } else if (changedAisle) {
            toast(allowSave ? `Moved ${nextName} → ${to.title} (remembered)` : `Moved ${nextName} → ${to.title} (this session only)`);
          }
        }, "add-btn")
      )
    );
    editDialog.showModal();
  }

  // ---------- 7. SHOPS & FULL PER-SHOP AISLE EDITOR ----------
  const shopDialog = make("dialog", { id: "amShopDialog", className: "am-dialog" });
  shopDialog.setAttribute("aria-labelledby", "amShopDialogTitle");
  const aisleDialog = make("dialog", { id: "amAisleDialog", className: "am-dialog" });
  aisleDialog.setAttribute("aria-labelledby", "amAisleDialogTitle");
  const listRenameDialog = make("dialog", { id: "amListRenameDialog", className: "am-dialog" });
  listRenameDialog.setAttribute("aria-labelledby", "amListRenameTitle");
  document.body.append(shopDialog, aisleDialog, listRenameDialog);

  function openNewShopDialog() {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to customise shops", "Adding custom shops is turned off when you’re not signed in.");
      return;
    }
    const nameIn = make("input", { type: "text", placeholder: "e.g. Corner Co-op, Farm shop, Costco", maxlength: 40, ariaLabel: "Shop name" });
    const templateSel = make("select", { ariaLabel: "Copy aisles from" },
      new Option("Default UK layout (17 aisles)", "__default"),
      ...allStores().map((s) => new Option(`Copy from ${s.name}`, s.id))
    );
    const switchCb = make("input", { type: "checkbox", checked: true });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

    const createShopSaveBtn = btn("Create shop", () => {
      const nm = nameIn.value.trim();
      if (!nm) { errEl.textContent = "Please enter a shop name."; nameIn.focus(); return; }
      if (allStores().some((s) => s.name.toLowerCase() === nm.toLowerCase())) {
        errEl.textContent = "A shop with that name already exists.";
        nameIn.focus();
        return;
      }
      const id = `custom-${nm.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "shop"}-${Date.now().toString(36).slice(-4)}`;
      const srcId = templateSel.value;
      const startingAisles = srcId === "__default"
        ? defaultAisleDefs(activeStoreId())
        : getStoreAisles(srcId).map((a) => ({ ...a }));
      store.customStores.push({ id, name: nm, tags: [] });
      RETAILERS[id] = { name: nm, tags: [] };
      saveStoreAisles(id, startingAisles);
      shopDialog.close();
      syncStoreSelects();
      if (switchCb.checked) switchActiveStore(id, { silent: true });
      else renderStorePanel();
      toast(`Created shop: ${nm}`);
    }, "add-btn");
    nameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); createShopSaveBtn.click(); } });

    shopDialog.replaceChildren(
      make("h3", { id: "amShopDialogTitle", textContent: "Add a custom shop" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Shop name", nameIn),
        make("label", {}, "Starting aisles", templateSel),
        make("label", { className: "am-checkline" }, switchCb, "Switch to this shop now"),
        errEl
      ),
      make("div", { className: "am-actions" },
        btn("Cancel", () => shopDialog.close(), "list-btn"),
        createShopSaveBtn
      )
    );
    shopDialog.showModal();
    setTimeout(() => nameIn.focus(), 20);
  }

  function openEditShopDialog(shopId) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to customise shops", "Editing custom shops is turned off when you’re not signed in.");
      return;
    }
    const cs = store.customStores.find((s) => s && s.id === shopId);
    if (!cs) return;
    const nameIn = make("input", { type: "text", value: cs.name, maxlength: 40, ariaLabel: "Shop name" });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

    const renameShopSaveBtn = btn("Save name", () => {
      const nm = nameIn.value.trim();
      if (!nm) { errEl.textContent = "Please enter a shop name."; nameIn.focus(); return; }
      if (allStores().some((s) => s.id !== shopId && s.name.toLowerCase() === nm.toLowerCase())) {
        errEl.textContent = "Another shop already uses that name.";
        nameIn.focus();
        return;
      }
      cs.name = nm;
      RETAILERS[shopId] = { name: nm, tags: [] };
      saveStore();
      syncStoreSelects();
      redrawAll();
      renderStorePanel();
      shopDialog.close();
      toast(`Renamed shop to ${nm}`);
    }, "add-btn");
    nameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); renameShopSaveBtn.click(); } });

    shopDialog.replaceChildren(
      make("h3", { id: "amShopDialogTitle", textContent: "Rename custom shop" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Shop name", nameIn),
        errEl
      ),
      make("div", { className: "am-actions" },
        btn("Cancel", () => shopDialog.close(), "list-btn"),
        renameShopSaveBtn
      )
    );
    shopDialog.showModal();
    setTimeout(() => nameIn.focus(), 20);
  }

  function deleteCustomShop(shopId) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to customise shops", "Deleting custom shops is turned off when you’re not signed in.");
      return;
    }
    const cs = store.customStores.find((s) => s && s.id === shopId);
    if (!cs) return;
    showConfirm(
      `Delete “${cs.name}”?`,
      "This removes the custom shop and its saved aisle layout. All items on your shopping lists stay safe and will switch to Tesco if this shop was selected.",
      "Delete shop",
      () => {
        const prevCustom = JSON.stringify(store.customStores);
        const prevAisles = JSON.stringify(store.storeAisles[shopId] || null);
        const prevLayout = JSON.stringify(store.storeLayouts[shopId] || null);
        const prevOverrides = JSON.stringify(store.aisleOverrides[shopId] || null);
        const affectedLists = store.lists.filter((l) => l.storeId === shopId).map((l) => l.id);

        store.customStores = store.customStores.filter((s) => s && s.id !== shopId);
        delete store.storeAisles[shopId];
        delete store.storeLayouts[shopId];
        delete store.aisleOverrides[shopId];
        delete RETAILERS[shopId];

        for (const l of store.lists) {
          if (l.storeId === shopId) {
            l.storeId = "tesco";
            if (l === activeList()) hydrateListSectionsForStore(l, "tesco", { reApplyOverrides: true });
          }
        }
        if (selectedSupermarket === shopId) {
          selectedSupermarket = "tesco";
          if (canSaveAndShare()) {
            try { localStorage.setItem(window.AisleMateKeys?.SHOP_KEY || "aislemate-store-id", "tesco"); } catch {}
          }
        }
        saveStore();
        syncStoreSelects();
        syncAisleDropdowns();
        redrawAll();
        renderStorePanel();

        toast(`Deleted shop “${cs.name}”`, () => {
          store.customStores = JSON.parse(prevCustom);
          registerCustomStoresInRetailers();
          const a = JSON.parse(prevAisles);
          const ly = JSON.parse(prevLayout);
          const ov = JSON.parse(prevOverrides);
          if (a) store.storeAisles[shopId] = a;
          if (ly) store.storeLayouts[shopId] = ly;
          if (ov) store.aisleOverrides[shopId] = ov;
          for (const id of affectedLists) {
            const l = store.lists.find((x) => x.id === id);
            if (l) l.storeId = shopId;
          }
          if (affectedLists.includes(activeList().id)) switchActiveStore(shopId, { silent: true });
          else { saveStore(); syncStoreSelects(); renderStorePanel(); }
        });
      },
      true
    );
  }

  function applyAislesChange(sid, nextAisles) {
    saveStoreAisles(sid, nextAisles);
    const active = activeList();
    const prevAisleIndex = aisleIndex;
    for (const l of store.lists || []) {
      const lStoreId = l.storeId || activeStoreId();
      if (lStoreId === sid) {
        hydrateListSectionsForStore(l, sid, { reApplyOverrides: false });
        if (l !== active) aisleIndex = prevAisleIndex;
      }
    }
    if (sid === activeStoreId()) {
      syncAisleDropdowns();
      redrawAll();
    }
    renderStorePanel();
  }

  function openAddAisleDialog(sid) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to edit aisles", "Customising shop aisles is turned off when you’re not signed in.");
      return;
    }
    const aisles = getStoreAisles(sid);
    const sName = activeStoreName(sid);
    const titleIn = make("input", { type: "text", placeholder: "e.g. Aisle 3 · Pasta & sauces", maxlength: 48, ariaLabel: "Aisle name" });
    const tipIn = make("input", { type: "text", placeholder: "Optional note (e.g. Back wall, left side)", maxlength: 80, ariaLabel: "Aisle tip" });
    const posSel = make("select", { ariaLabel: "Insert position" },
      new Option("At the end", "end"),
      new Option("At the start", "start"),
      ...aisles.map((a, i) => new Option(`After ${i + 1}. ${a.title}`, String(i)))
    );
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

    const addAisleSaveBtn = btn("Add aisle", () => {
      const title = titleIn.value.trim();
      if (!title) { errEl.textContent = "Please enter an aisle name."; titleIn.focus(); return; }
      const id = `aisle-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom"}-${Date.now().toString(36).slice(-4)}`;
      const entry = { id, title, tip: tipIn.value.trim() };
      const next = [...aisles];
      if (posSel.value === "start") next.unshift(entry);
      else if (posSel.value === "end") next.push(entry);
      else next.splice(Number(posSel.value) + 1, 0, entry);
      applyAislesChange(sid, next);
      aisleDialog.close();
      toast(`Added “${title}” to ${sName}`);
    }, "add-btn");
    titleIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addAisleSaveBtn.click(); } });
    tipIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addAisleSaveBtn.click(); } });

    aisleDialog.replaceChildren(
      make("h3", { id: "amAisleDialogTitle", textContent: `Add aisle to ${sName}` }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Aisle name", titleIn),
        make("label", {}, "Tip / location note (optional)", tipIn),
        make("label", {}, "Position in walking order", posSel),
        errEl
      ),
      make("div", { className: "am-actions" },
        btn("Cancel", () => aisleDialog.close(), "list-btn"),
        addAisleSaveBtn
      )
    );
    aisleDialog.showModal();
    setTimeout(() => titleIn.focus(), 20);
  }

  function openEditAisleDialog(sid, idx) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to edit aisles", "Customising shop aisles is turned off when you’re not signed in.");
      return;
    }
    const aisles = getStoreAisles(sid);
    const current = aisles[idx];
    if (!current) return;
    const sName = activeStoreName(sid);
    const titleIn = make("input", { type: "text", value: current.title, maxlength: 48, ariaLabel: "Aisle name" });
    const tipIn = make("input", { type: "text", value: current.tip || "", maxlength: 80, ariaLabel: "Aisle tip" });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

    const editAisleSaveBtn = btn("Save", () => {
      const title = titleIn.value.trim();
      if (!title) { errEl.textContent = "Aisle name cannot be empty."; titleIn.focus(); return; }
      const next = aisles.map((a, i) => (i === idx ? { ...a, title, tip: tipIn.value.trim() } : a));
      applyAislesChange(sid, next);
      aisleDialog.close();
      toast(`Updated “${title}”`);
    }, "add-btn");
    titleIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); editAisleSaveBtn.click(); } });
    tipIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); editAisleSaveBtn.click(); } });

    aisleDialog.replaceChildren(
      make("h3", { id: "amAisleDialogTitle", textContent: `Edit aisle · ${sName}` }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Aisle name", titleIn),
        make("label", {}, "Tip / location note (optional)", tipIn),
        errEl
      ),
      make("div", { className: "am-actions" },
        ...(aisles.length > 1 ? [btn("Delete", () => {
          aisleDialog.close();
          deleteAisle(sid, idx);
        }, "list-btn danger")] : []),
        make("span", { className: "spacer" }),
        btn("Cancel", () => aisleDialog.close(), "list-btn"),
        editAisleSaveBtn
      )
    );
    aisleDialog.showModal();
    setTimeout(() => titleIn.focus(), 20);
  }

  function deleteAisle(sid, idx) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to edit aisles", "Customising shop aisles is turned off when you’re not signed in.");
      return;
    }
    const aisles = getStoreAisles(sid);
    if (aisles.length <= 1) {
      toast("A shop needs at least one aisle.");
      return;
    }
    const target = aisles[idx];
    if (!target) return;
    const sName = activeStoreName(sid);
    const affectedItems = activeList().sections.find((s) => s.id === target.id)?.items?.length || 0;
    const fallbackName = aisles.some((a) => a.id === "other" && a.id !== target.id)
      ? aisleTitleFor("other", sid)
      : aisles.find((a) => a.id !== target.id)?.title || "another aisle";

    showConfirm(
      `Remove “${target.title}”?`,
      affectedItems
        ? `${affectedItems} item${affectedItems === 1 ? "" : "s"} currently in this aisle will move safely to “${fallbackName}”.`
        : `This removes “${target.title}” from ${sName}’s walking order.`,
      "Remove aisle",
      () => {
        const prevAisles = JSON.stringify(aisles);
        const prevList = sid === activeStoreId() ? JSON.stringify(activeList()) : null;
        const next = aisles.filter((_, i) => i !== idx);
        applyAislesChange(sid, next);
        toast(`Removed “${target.title}”`, () => {
          saveStoreAisles(sid, JSON.parse(prevAisles));
          if (prevList && sid === activeStoreId()) {
            const restored = JSON.parse(prevList);
            Object.assign(activeList(), restored);
            activeList()._done = null;
            syncAisleDropdowns();
            redrawAll();
          }
          renderStorePanel();
        });
      },
      true
    );
  }

  const DRAG_GRIP_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.65"/><circle cx="15" cy="6" r="1.65"/><circle cx="9" cy="12" r="1.65"/><circle cx="15" cy="12" r="1.65"/><circle cx="9" cy="18" r="1.65"/><circle cx="15" cy="18" r="1.65"/></svg>';
  const aisleLiveRegion = make("div", { className: "am-sr-only", "aria-live": "polite", "aria-atomic": "true" });
  document.body.append(aisleLiveRegion);

  function announceAisleMove(title, pos, total) {
    aisleLiveRegion.textContent = "";
    requestAnimationFrame(() => {
      aisleLiveRegion.textContent = `Moved ${title} to position ${pos + 1} of ${total}.`;
    });
  }

  function findScrollContainer(el) {
    let cur = el?.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = getComputedStyle(cur);
      if (/(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight + 2) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return window;
  }

  function attachAisleDragHandlers(listEl, sid, aisles, options = {}) {
    const rowSelector = options.rowSelector || ".am-aisle-row";
    const numSelector = options.numSelector || ".am-aisle-num";
    const formatNum = options.formatNum || ((i) => String(i + 1));
    const longPressRow = Boolean(options.longPressRow);
    const onDrop = typeof options.onDrop === "function" ? options.onDrop : null;
    const onDragEnd = typeof options.onDragEnd === "function" ? options.onDragEnd : null;

    if (listEl._amDragAbort) {
      try { listEl._amDragAbort.abort(); } catch {}
    }
    const abortCtrl = new AbortController();
    listEl._amDragAbort = abortCtrl;
    const sig = abortCtrl.signal;

    let dragState = null;
    let pressTimer = 0;
    let pendingPress = null;
    let scrollRaf = 0;

    const clearPendingPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = 0;
      }
      if (pendingPress?.rowEl) pendingPress.rowEl.classList.remove("am-map-pressing");
      pendingPress = null;
    };

    const stopAutoScroll = () => {
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const getRowEls = () => [...listEl.querySelectorAll(rowSelector)];

    const updateShifts = (pointerClientY) => {
      if (!dragState) return;
      const { rowEl, startIndex, startY, rowStep, rects, rows } = dragState;
      const scroller = dragState.scroller;
      const scrollDelta = scroller === window
        ? window.scrollY - dragState.startScrollTop
        : scroller.scrollTop - dragState.startScrollTop;
      const dy = (pointerClientY - startY) + scrollDelta;
      rowEl.style.transform = `translate3d(0, ${dy}px, 0) scale(1.02)`;

      const draggedCenter = rects[startIndex].top + rects[startIndex].height / 2 + dy;
      let targetIndex = startIndex;
      for (let i = 0; i < rects.length; i++) {
        if (i === startIndex) continue;
        const mid = rects[i].top + rects[i].height / 2;
        if (startIndex < i && draggedCenter > mid) targetIndex = i;
        else if (startIndex > i && draggedCenter < mid && i < targetIndex) targetIndex = i;
      }

      if (targetIndex !== dragState.targetIndex) {
        dragState.targetIndex = targetIndex;
        try { navigator.vibrate?.(6); } catch {}
        rows.forEach((el, i) => {
          if (i === startIndex) return;
          el.classList.add("am-aisle-shift");
          let shift = 0;
          if (startIndex < targetIndex && i > startIndex && i <= targetIndex) shift = -rowStep;
          else if (startIndex > targetIndex && i >= targetIndex && i < startIndex) shift = rowStep;
          el.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
          const numEl = el.querySelector(numSelector);
          if (numEl) {
            const displayIdx = i === targetIndex
              ? (startIndex < targetIndex ? i - 1 : i + 1)
              : (shift < 0 ? i - 1 : shift > 0 ? i + 1 : i);
            numEl.textContent = formatNum(displayIdx);
          }
        });
        const activeNum = rowEl.querySelector(numSelector);
        if (activeNum) activeNum.textContent = formatNum(targetIndex);
      }
    };

    const runAutoScroll = () => {
      if (!dragState) { scrollRaf = 0; return; }
      const { lastClientY, scroller } = dragState;
      const edge = 72;
      let speed = 0;
      if (scroller === window) {
        const vh = window.innerHeight || document.documentElement.clientHeight;
        if (lastClientY < edge) speed = -Math.ceil((1 - lastClientY / edge) * 14);
        else if (lastClientY > vh - edge) speed = Math.ceil((1 - (vh - lastClientY) / edge) * 14);
        if (speed) window.scrollBy(0, speed);
      } else {
        const box = scroller.getBoundingClientRect();
        const topDist = lastClientY - box.top;
        const botDist = box.bottom - lastClientY;
        if (topDist < edge) speed = -Math.ceil((1 - Math.max(0, topDist) / edge) * 14);
        else if (botDist < edge) speed = Math.ceil((1 - Math.max(0, botDist) / edge) * 14);
        if (speed) scroller.scrollTop += speed;
      }
      if (speed) updateShifts(lastClientY);
      scrollRaf = requestAnimationFrame(runAutoScroll);
    };

    const startDrag = (pointerId, captureEl, rowEl, clientY) => {
      const rows = getRowEls();
      const startIndex = rows.indexOf(rowEl);
      if (startIndex < 0 || rows.length < 2) return;
      try { captureEl.setPointerCapture(pointerId); } catch {}
      try { navigator.vibrate?.(12); } catch {}
      const scroller = findScrollContainer(listEl);
      const startScrollTop = scroller === window ? window.scrollY : scroller.scrollTop;
      const rects = rows.map((el) => el.getBoundingClientRect());
      const rowStep = rects.length > 1
        ? Math.max(rects[startIndex].height, rects[1].top - rects[0].top)
        : (rects[startIndex].height || 52);
      rowEl.classList.add("am-aisle-dragging");

      dragState = {
        pointerId,
        captureEl,
        rowEl,
        rows,
        rects,
        rowStep,
        startIndex,
        targetIndex: startIndex,
        startY: clientY,
        lastClientY: clientY,
        scroller,
        startScrollTop,
      };
      scrollRaf = requestAnimationFrame(runAutoScroll);
    };

    const finishDrag = (commit) => {
      if (!dragState) return;
      stopAutoScroll();
      const { rowEl, captureEl, pointerId, startIndex, targetIndex, rows } = dragState;
      try { captureEl.releasePointerCapture(pointerId); } catch {}
      rowEl.classList.remove("am-aisle-dragging");
      rows.forEach((el) => {
        el.classList.remove("am-aisle-shift");
        el.style.transform = "";
      });
      dragState = null;

      const resetNums = () => {
        rows.forEach((el, i) => {
          const numEl = el.querySelector(numSelector);
          if (numEl) numEl.textContent = formatNum(i);
        });
      };

      onDragEnd?.();
      if (commit && targetIndex !== startIndex) {
        try { navigator.vibrate?.(10); } catch {}
        if (onDrop) {
          resetNums();
          onDrop(startIndex, targetIndex);
          return;
        }
        const moved = aisles[startIndex];
        const next = window.ShoppingCore?.reorderAisles
          ? window.ShoppingCore.reorderAisles(aisles, startIndex, targetIndex)
          : (() => {
              const copy = [...aisles];
              const [item] = copy.splice(startIndex, 1);
              copy.splice(targetIndex, 0, item);
              return copy;
            })();
        applyAislesChange(sid, next);
        announceAisleMove(moved?.title || "Aisle", targetIndex, next.length);
      } else {
        resetNums();
      }
    };

    listEl.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      const handleEl = e.target.closest(".am-aisle-handle");
      if (handleEl) {
        const rowEl = handleEl.closest(rowSelector);
        if (!rowEl) return;
        e.preventDefault();
        clearPendingPress();
        startDrag(e.pointerId, handleEl, rowEl, e.clientY);
        return;
      }
      if (!longPressRow) return;
      const rowEl = e.target.closest(rowSelector);
      if (!rowEl || getRowEls().length < 2) return;
      clearPendingPress();
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      rowEl.classList.add("am-map-pressing");
      pendingPress = { pointerId, rowEl, startX, startY };
      pressTimer = setTimeout(() => {
        if (!pendingPress || pendingPress.pointerId !== pointerId) return;
        const p = pendingPress;
        clearPendingPress();
        startDrag(p.pointerId, p.rowEl, p.rowEl, p.startY);
      }, 260);
    }, { signal: sig });

    listEl.addEventListener("pointermove", (e) => {
      if (pendingPress && e.pointerId === pendingPress.pointerId) {
        if (Math.hypot(e.clientX - pendingPress.startX, e.clientY - pendingPress.startY) > 8) {
          clearPendingPress();
        }
        return;
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      e.preventDefault();
      dragState.lastClientY = e.clientY;
      updateShifts(e.clientY);
    }, { signal: sig });

    listEl.addEventListener("pointerup", (e) => {
      if (pendingPress && e.pointerId === pendingPress.pointerId) {
        clearPendingPress();
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      finishDrag(true);
    }, { signal: sig });

    listEl.addEventListener("pointercancel", (e) => {
      if (pendingPress && e.pointerId === pendingPress.pointerId) {
        clearPendingPress();
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      finishDrag(false);
    }, { signal: sig });

    listEl.addEventListener("contextmenu", (e) => {
      if (dragState || pendingPress || e.target.closest(".am-aisle-handle")) {
        e.preventDefault();
      }
    }, { signal: sig });
  }

  const storePanel = make("div", { className: "add-panel", id: "amStorePanel" });
  function renderStorePanel() {
    const sid = activeStoreId();
    const sName = activeStoreName(sid);
    const custom = isCustomStore(sid);
    const aisles = getStoreAisles(sid);
    const overrideCount = Object.keys(store.aisleOverrides?.[sid] || {}).length;

    const moveAisleTo = (fromIdx, toIdx) => {
      const clamped = Math.max(0, Math.min(aisles.length - 1, toIdx));
      if (clamped === fromIdx) return;
      const moved = aisles[fromIdx];
      const next = window.ShoppingCore?.reorderAisles
        ? window.ShoppingCore.reorderAisles(aisles, fromIdx, clamped)
        : (() => {
            const copy = [...aisles];
            const [item] = copy.splice(fromIdx, 1);
            copy.splice(clamped, 0, item);
            return copy;
          })();
      applyAislesChange(sid, next);
      announceAisleMove(moved?.title || "Aisle", clamped, next.length);
      requestAnimationFrame(() => {
        const targetHandle = storePanel.querySelector(`.am-aisle-row[data-aisle-id="${CSS.escape ? CSS.escape(moved.id) : moved.id}"] .am-aisle-handle`);
        targetHandle?.focus();
      });
    };

    const shopChips = make("div", { className: "am-store-grid" },
      ...allStores().map((s) =>
        btn(storePickerLabel(s) + (s.builtIn ? "" : " ★"), () => {
          if (s.id !== sid) switchActiveStore(s.id);
        }, `am-store-chip${s.id === sid ? " active" : ""}`)
      )
    );

    const shopActions = make("div", { className: "am-store-actions" },
      btn("+ New shop", openNewShopDialog, "add-btn"),
      ...(custom ? [
        btn("Rename shop", () => openEditShopDialog(sid), "list-btn"),
        btn("Delete shop", () => deleteCustomShop(sid), "list-btn danger"),
      ] : [])
    );

    const aisleListEl = make("div", { className: "am-aisle-list", role: "list", "aria-label": `${sName} walking order` },
      ...aisles.map((a, idx) => {
        const handle = make("button", {
          type: "button",
          className: "am-aisle-handle",
          "aria-label": `Drag to reorder ${a.title} (position ${idx + 1} of ${aisles.length}). Use arrow keys to move.`,
          title: "Drag to reorder (or use arrow keys)",
        });
        handle.innerHTML = DRAG_GRIP_SVG;
        handle.addEventListener("keydown", (e) => {
          if (e.key === "ArrowUp") { e.preventDefault(); moveAisleTo(idx, idx - 1); }
          else if (e.key === "ArrowDown") { e.preventDefault(); moveAisleTo(idx, idx + 1); }
          else if (e.key === "Home") { e.preventDefault(); moveAisleTo(idx, 0); }
          else if (e.key === "End") { e.preventDefault(); moveAisleTo(idx, aisles.length - 1); }
        });
        return make("div", { className: "am-aisle-row", role: "listitem", "data-aisle-id": a.id },
          handle,
          make("span", { className: "am-aisle-num", textContent: String(idx + 1) }),
          make("div", { className: "am-aisle-copy" },
            make("strong", { textContent: a.title }),
            a.tip ? make("small", { textContent: a.tip }) : null
          ),
          make("div", { className: "am-aisle-btns" },
            btn("✎", () => openEditAisleDialog(sid, idx), "am-icon-btn", {
              "aria-label": `Edit ${a.title}`,
            }),
            btn("×", () => deleteAisle(sid, idx), "am-icon-btn del", {
              "aria-label": `Delete ${a.title}`,
              ...(aisles.length <= 1 ? { disabled: "" } : {}),
            })
          )
        );
      })
    );
    attachAisleDragHandlers(aisleListEl, sid, aisles);

    const aisleDrawer = make("details", { className: "am-aisle-drawer", open: aisleEditorOpen },
      make("summary", { textContent: `Customise ${sName} aisles (${aisles.length})` }),
      make("div", { className: "am-store-actions", style: "margin:.45rem 0 .25rem;justify-content:flex-end" },
        btn("+ Add aisle", () => openAddAisleDialog(sid), "list-btn"),
        btn("Reset", () => {
          showConfirm(
            `Reset ${sName} aisles?`,
            storeLayoutHint(sid)
              ? `Restores ${sName}’s typical UK walking order (${storeLayoutHint(sid)}). Your shopping list items stay safe.`
              : `Restores the default 17 UK aisles for ${sName}. Your shopping list items stay safe.`,
            "Reset aisles",
            () => {
              delete store.storeAisles[sid];
              delete store.storeLayouts[sid];
              saveStore();
              hydrateListSectionsForStore(activeList(), sid, { reApplyOverrides: true });
              syncAisleDropdowns();
              redrawAll();
              renderStorePanel();
              toast(`Reset ${sName} to typical UK layout`);
            },
            true
          );
        }, "list-btn")
      ),
      aisleListEl
    );
    aisleDrawer.addEventListener("toggle", () => { aisleEditorOpen = aisleDrawer.open; });

    const allowSave = canSaveAndShare();
    const panelHint = allowSave
      ? (hasCustomStoreOrder(sid)
          ? `Custom walking order${overrideCount ? ` · ${overrideCount} remembered item${overrideCount === 1 ? "" : "s"}` : ""}.`
          : `${storeLayoutHint(sid) || "Pick a shop or customise its walking order."}${overrideCount ? ` · ${overrideCount} remembered` : ""}`)
      : "Pick a built-in UK supermarket for this session. Custom shops and saved aisle layouts require Google Sign-In.";
    storePanel.replaceChildren(
      make("h3", { textContent: "Shops & aisles" }),
      make("p", {
        className: "catalog-status",
        textContent: panelHint,
      }),
      shopChips,
      ...(allowSave
        ? [shopActions, aisleDrawer]
        : [makeGuestLockCard(
            "Custom shops & aisles are turned off",
            "Sign in with Google to add custom shops or save custom aisle layouts."
          )])
    );
  }

  function openRenameListDialog(list) {
    if (!list) return;
    const input = make("input", { type: "text", value: list.name, maxlength: 48, ariaLabel: "List name" });
    const errEl = make("p", { className: "am-list-form-error", role: "alert", hidden: true });
    input.addEventListener("input", () => {
      if (input.value.trim()) {
        input.classList.remove("invalid");
        errEl.hidden = true;
        errEl.textContent = "";
      }
    });
    const saveRename = btn("Save", () => {
      const nm = input.value.trim();
      if (!nm) {
        input.classList.add("invalid");
        errEl.textContent = "Please enter a name for your list.";
        errEl.hidden = false;
        input.focus();
        return;
      }
      list.name = nm;
      saveStore();
      updateHeader();
      renderListsManager();
      if (typeof renderListChooser === "function" && $("#listChooser")?.open) renderListChooser();
      listRenameDialog.close();
      toast(`Renamed list to “${nm}”`);
    }, "add-btn");
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveRename.click(); } });
    listRenameDialog.replaceChildren(
      make("h3", { id: "amListRenameTitle", textContent: "Rename list" }),
      make("div", { className: "am-edit-grid" }, input, errEl),
      make("div", { className: "am-actions" },
        btn("Cancel", () => listRenameDialog.close(), "list-btn"),
        saveRename
      )
    );
    listRenameDialog.showModal();
    setTimeout(() => { input.focus(); input.select(); }, 20);
  }

  // Show assigned shop + Rename button on every list row in Your lists
  const baseRenderListsManager = renderListsManager;
  renderListsManager = () => {
    baseRenderListsManager();
    const rows = [...listsContainer.querySelectorAll(".list-item")];
    rows.forEach((row, i) => {
      const list = row.dataset.listId ? store.lists.find((l) => l && l.id === row.dataset.listId) : store.lists[i];
      if (!list) return;
      const metaEl = row.querySelector(".meta");
      if (metaEl) {
        const sLabel = activeStoreName(list.storeId || "tesco");
        if (!metaEl.textContent.startsWith(sLabel)) {
          metaEl.textContent = `${sLabel} · ${metaEl.textContent}`;
        }
      }
      const renameBtn = btn("Rename", () => openRenameListDialog(list), "list-btn");
      const delBtn = row.querySelector(".list-btn.danger");
      if (delBtn) delBtn.before(renameBtn);
      else row.append(renameBtn);
    });
    renderTemplatesPanels?.();
  };

  // Also show each list's shop + Rename/Delete actions in the header List Chooser modal
  if (typeof renderListChooser === "function") {
    const baseRenderListChooser = renderListChooser;
    renderListChooser = () => {
      syncStoreSelects();
      baseRenderListChooser();
      const rows = [...($("#listChoices")?.querySelectorAll(".am-chooser-row") || [])];
      rows.forEach((rowEl, i) => {
        const list = rowEl.dataset.listId ? store.lists.find((l) => l && l.id === rowEl.dataset.listId) : store.lists[i];
        const small = rowEl.querySelector("small");
        if (!list) return;
        const ownerInfo = window.AisleHouseholdSync && typeof window.AisleHouseholdSync.getListOwnerInfo === "function"
          ? window.AisleHouseholdSync.getListOwnerInfo(list.id)
          : { isShared: String(list.id || "").indexOf("s~") === 0 };
        if (small) {
          const sLabel = activeStoreName(list.storeId || "tesco");
          if (!small.textContent.startsWith(sLabel)) {
            small.textContent = `${sLabel} · ${small.textContent}`;
          }
        }
        const actionNodes = [
          make("button", {
            type: "button",
            className: "am-chooser-act",
            textContent: "Rename",
            ariaLabel: `Rename ${list.name}`,
            onclick: (e) => {
              e.stopPropagation();
              openRenameListDialog(list);
            },
          }),
        ];
        if (!ownerInfo.isShared) {
          actionNodes.push(
            make("button", {
              type: "button",
              className: "am-chooser-act danger",
              textContent: "Delete",
              ariaLabel: `Delete ${list.name}`,
              onclick: (e) => {
                e.stopPropagation();
                window._amDeleteList?.(list);
              },
            })
          );
        } else if (ownerInfo.ownerUid) {
          actionNodes.push(
            make("button", {
              type: "button",
              className: "am-chooser-act danger",
              textContent: "Leave",
              ariaLabel: `Leave ${ownerInfo.ownerName}’s lists`,
              onclick: (e) => {
                e.stopPropagation();
                window.AisleHouseholdSync?.confirmLeaveHousehold?.(ownerInfo.ownerUid, ownerInfo.ownerName, () => {
                  if (typeof renderListChooser === "function" && $("#listChooser")?.open) renderListChooser();
                });
              },
            })
          );
        }
        const actions = make("div", { className: "am-chooser-row-actions" }, ...actionNodes);
        rowEl.append(actions);
      });
    };
  }

  // ---------- 6c. LIST TEMPLATES (BROWSER, EDITABLE TEMPLATES, OVERWRITE CONFIRMATION) ----------
  window._amHydrateList = (list, sid) => hydrateListSectionsForStore(list, sid || activeStoreId(), { reApplyOverrides: true });

  const templatesDialog = make("dialog", { id: "amTemplatesDialog", className: "am-dialog" });
  templatesDialog.setAttribute("aria-labelledby", "amTemplatesDialogTitle");
  document.body.append(templatesDialog);

  const templateEditDialog = make("dialog", { id: "amTemplateEditDialog", className: "am-dialog" });
  templateEditDialog.setAttribute("aria-labelledby", "amTemplateEditTitle");
  document.body.append(templateEditDialog);

  function getEffectiveTemplates() {
    return typeof window._amGetListTemplates === "function"
      ? window._amGetListTemplates()
      : (window._amListTemplates || []);
  }

  function templateItemCount(tmpl) {
    if (typeof window._amGetTemplateItemCount === "function") return window._amGetTemplateItemCount(tmpl);
    return Object.values(tmpl?.items || {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
  }

  function triggerLoadTemplate(templateId, { closeModal } = {}) {
    window._amLoadListTemplate?.(templateId, {
      onDone: (res) => {
        closeModal?.();
        renderTemplatesPanels();
        syncSettingSubtitles?.();
        toast(res.overwritten
          ? `Reset “${res.list.name}” fresh & switched to it`
          : `Loaded “${res.list.name}” (${res.count} items)`);
      },
    });
  }

  const cloneTemplateData = (val) => (typeof structuredClone === "function" ? structuredClone(val) : JSON.parse(JSON.stringify(val)));
  function openTemplateEditor(templateId = null, { initialDraft = null, onSaved } = {}) {
    if (!canSaveAndShare()) {
      requireSignInForFeature("Sign in to save templates", "Creating or editing templates is turned off when you’re not signed in.");
      return;
    }
    const existingTmpl = templateId ? getEffectiveTemplates().find((t) => t.id === templateId) : null;
    const draft = initialDraft
      ? cloneTemplateData(initialDraft)
      : existingTmpl
        ? cloneTemplateData(existingTmpl)
        : { id: "", name: "", description: "", items: {}, builtIn: false, customized: false };

    const flatItems = [];
    for (const [aid, arr] of Object.entries(draft.items || {})) {
      for (const it of (Array.isArray(arr) ? arr : [])) {
        if (it?.name) {
          flatItems.push({
            aisleId: aid,
            name: String(it.name),
            qty: Number(it.qty) || 1,
            unit: it.unit || "each",
            note: it.note || "",
          });
        }
      }
    }

    const nameInput = make("input", {
      type: "text",
      value: draft.name || "",
      maxlength: 48,
      placeholder: "e.g. Weekend staples",
      ariaLabel: "Template name",
    });
    const descInput = make("input", {
      type: "text",
      value: draft.description || "",
      maxlength: 90,
      placeholder: "Short description (optional)",
      ariaLabel: "Template description",
    });
    const tmplAddMount = make("div");
    let tmplAddWidget = null;
    const itemsBox = make("div", { className: "am-tmpl-edit-items" });
    const countLabel = make("small", { className: "catalog-status" });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red);margin:0", textContent: "" });

    const drawItems = () => {
      countLabel.textContent = `${flatItems.length} item${flatItems.length === 1 ? "" : "s"} in template`;
      if (!flatItems.length) {
        itemsBox.replaceChildren(
          make("p", { className: "catalog-status", textContent: "No items yet — search or type an item above." })
        );
        return;
      }
      itemsBox.replaceChildren(
        ...flatItems.map((it, idx) => {
          const decBtn = make("button", {
            type: "button",
            className: "list-btn",
            textContent: "−",
            ariaLabel: `Decrease ${it.name} quantity`,
            onclick: () => {
              if (it.qty > 1) it.qty = Math.max(1, Math.round((it.qty - 1) * 10) / 10);
              else flatItems.splice(idx, 1);
              drawItems();
            },
          });
          const incBtn = make("button", {
            type: "button",
            className: "list-btn",
            textContent: "+",
            ariaLabel: `Increase ${it.name} quantity`,
            onclick: () => {
              it.qty = Math.round((it.qty + 1) * 10) / 10;
              drawItems();
            },
          });
          const remBtn = make("button", {
            type: "button",
            className: "list-btn danger",
            textContent: "×",
            ariaLabel: `Remove ${it.name}`,
            onclick: () => {
              flatItems.splice(idx, 1);
              drawItems();
            },
          });
          return make("div", { className: "am-tmpl-item-row" },
            make("div", { className: "am-tmpl-item-copy" },
              make("strong", { textContent: it.name }),
              make("small", { textContent: `${aisleTitleFor(it.aisleId)}${it.unit && it.unit !== "each" ? ` · ${it.unit}` : ""}` })
            ),
            make("div", { className: "am-tmpl-item-ctrl" },
              decBtn,
              make("span", { className: "am-tmpl-item-qty", textContent: String(it.qty) }),
              incBtn,
              remBtn
            )
          );
        })
      );
    };

    const appendTemplateEntry = (entry, product = null) => {
      const cleanName = String(entry?.name || "").trim();
      if (!cleanName) return false;
      const isDup = typeof ProductCatalog !== "undefined" && typeof ProductCatalog.isDuplicateEntry === "function"
        ? ProductCatalog.isDuplicateEntry(product || cleanName, flatItems, ShoppingCore.normalizeName)
        : flatItems.some((x) => ShoppingCore.normalizeName(x.name) === ShoppingCore.normalizeName(cleanName));
      if (isDup) {
        const msg = `“${cleanName}” is already in this template.`;
        errEl.textContent = msg;
        toast(msg);
        return false;
      }
      const sid = activeStoreId();
      const unit = entry.unit || product?.unit || "each";
      const qty = Number(entry.qty) > 0 ? Number(entry.qty) : 1;
      const aisleId = product?.aisleId || resolveAisle(cleanName, product?.categories_tags || [], sid, unit).aisleId;
      flatItems.unshift({ aisleId, name: cleanName, qty, unit, note: "" });
      errEl.textContent = "";
      drawItems();
      tmplAddWidget?.input?.focus();
      return true;
    };

    tmplAddWidget = window.AisleAddProduct?.mount?.({
      container: tmplAddMount,
      compact: true,
      openOnFocus: true,
      targetLabel: "template",
      placeholder: "Search products or type item to add…",
      ariaLabel: "Add item to template",
      getExistingItems: () => flatItems,
      onAddProduct: (product, name) => appendTemplateEntry({ name, qty: 1, unit: product?.unit || "each" }, product),
      onAddCustom: (typed) => {
        const raw = String(typed || "").trim();
        if (!raw) return false;
        const parsed = /[,;\n]/.test(raw) && ShoppingCore.parseVoiceInput
          ? ShoppingCore.parseVoiceInput(raw)
          : [(ShoppingCore.parseIngredient ? ShoppingCore.parseIngredient(raw) : { name: raw, qty: 1, unit: "each" })];
        const entries = (parsed && parsed.length ? parsed : [{ name: raw, qty: 1, unit: "each" }])
          .map((e) => ({ name: String(e?.name || "").trim(), qty: Number(e?.qty) || 1, unit: e?.unit || "each" }))
          .filter((e) => e.name);
        if (!entries.length) return false;
        let addedAny = false;
        for (const entry of entries) {
          if (appendTemplateEntry(entry, null)) addedAny = true;
        }
        return addedAny;
      },
    }) || null;

    const buildItemsMap = () => {
      const map = {};
      for (const it of flatItems) {
        const aid = it.aisleId || "other";
        if (!map[aid]) map[aid] = [];
        map[aid].push({
          name: it.name,
          qty: Number(it.qty) || 1,
          ...(it.unit && it.unit !== "each" ? { unit: it.unit } : {}),
          ...(it.note ? { note: it.note } : {}),
        });
      }
      return map;
    };

    const persistDraft = ({ loadAfter = false } = {}) => {
      const nm = nameInput.value.trim();
      if (!nm) {
        errEl.textContent = "Please enter a template name.";
        nameInput.focus();
        return;
      }
      if (!flatItems.length) {
        errEl.textContent = "Add at least one item to the template.";
        tmplAddWidget?.input?.focus();
        return;
      }
      const saved = window._amSaveListTemplate?.({
        id: draft.id || undefined,
        name: nm,
        description: descInput.value.trim(),
        items: buildItemsMap(),
      });
      templateEditDialog.close();
      renderTemplatesPanels();
      syncSettingSubtitles?.();
      onSaved?.(saved);
      if (loadAfter && saved) {
        triggerLoadTemplate(saved.id, {
          closeModal: () => { if (templatesDialog.open) templatesDialog.close(); },
        });
      } else if (saved) {
        toast(`Saved template “${saved.name}”`);
      }
    };

    const resetOrDelBtn = existingTmpl
      ? (existingTmpl.builtIn
          ? (existingTmpl.customized
              ? btn("Reset default", () => {
                  showConfirm(
                    `Reset “${existingTmpl.name}”?`,
                    "Restore this built-in template back to its original items?",
                    "Reset default",
                    () => {
                      window._amResetOrDeleteTemplate?.(existingTmpl.id);
                      templateEditDialog.close();
                      renderTemplatesPanels();
                      syncSettingSubtitles?.();
                      toast(`Reset “${existingTmpl.name}” to default`);
                    },
                    true
                  );
                }, "list-btn danger")
              : null)
          : btn("Delete", () => {
              showConfirm(
                `Delete “${existingTmpl.name}”?`,
                "Remove this saved template? Any shopping lists already created stay untouched.",
                "Delete template",
                () => {
                  window._amResetOrDeleteTemplate?.(existingTmpl.id);
                  templateEditDialog.close();
                  renderTemplatesPanels();
                  syncSettingSubtitles?.();
                  toast(`Deleted template “${existingTmpl.name}”`);
                },
                true
              );
            }, "list-btn danger"))
      : null;

    drawItems();
    templateEditDialog.replaceChildren(
      make("h3", { id: "amTemplateEditTitle", textContent: existingTmpl ? `Edit “${existingTmpl.name}”` : "New list template" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Template name", nameInput),
        make("label", {}, "Description", descInput)
      ),
      tmplAddMount,
      countLabel,
      itemsBox,
      errEl,
      make("div", { className: "am-actions" },
        ...(resetOrDelBtn ? [resetOrDelBtn] : []),
        make("span", { className: "spacer" }),
        btn("Cancel", () => templateEditDialog.close(), "list-btn"),
        btn("Save", () => persistDraft({ loadAfter: false }), "list-btn"),
        btn("Save & load fresh", () => persistDraft({ loadAfter: true }), "add-btn")
      )
    );
    templateEditDialog.showModal();
    setTimeout(() => (existingTmpl ? tmplAddWidget?.input : nameInput)?.focus(), 30);
  }

  function buildTemplatesContent({ inDialog = false } = {}) {
    const templates = getEffectiveTemplates();
    const curList = activeList();
    const curCount = (curList?.sections || []).reduce((n, s) => n + (s.items || []).length, 0);

    const allowSave = canSaveAndShare();
    const headActions = allowSave
      ? make("div", { className: "am-tmpl-head-actions" },
          btn("+ New template", () => {
            if (inDialog && templatesDialog.open) templatesDialog.close();
            openTemplateEditor(null);
          }, "list-btn"),
          btn(
            curCount ? "+ Save current list" : "+ From current list",
            () => {
              if (!curCount) {
                toast("Add items to your current list first.");
                return;
              }
              if (inDialog && templatesDialog.open) templatesDialog.close();
              const curItemsMap = {};
              for (const sec of (curList.sections || [])) {
                if (sec.items?.length) curItemsMap[sec.id] = cloneTemplateData(sec.items);
              }
              openTemplateEditor(null, {
                initialDraft: {
                  id: "",
                  name: curList.name && curList.name !== "My shopping list" ? `${curList.name} template` : "Weekly template",
                  description: `Saved from “${curList.name}”`,
                  items: curItemsMap,
                },
              });
            },
            "list-btn"
          )
        )
      : makeGuestLockCard(
          "Saving templates is turned off",
          "You can load built-in templates for this session. Sign in with Google to save or edit your own templates."
        );

    const cards = templates.map((tmpl) => {
      const existing = window._amFindTemplateList?.(tmpl) || null;
      const isCurrent = Boolean(existing && existing.id === store.activeId);
      const existingCount = existing ? (existing.sections || []).reduce((n, s) => n + (s.items || []).length, 0) : 0;
      const count = templateItemCount(tmpl);
      const badges = [];
      if (isCurrent) badges.push(make("span", { className: "am-badge verified", textContent: "Active list" }));
      else if (existing) badges.push(make("span", { className: "am-badge est", textContent: `Exists (${existingCount})` }));
      if (!tmpl.builtIn) badges.push(make("span", { className: "am-badge est", textContent: "Custom" }));
      else if (tmpl.customized) badges.push(make("span", { className: "am-badge est", textContent: "Edited" }));

      const card = make("div", { className: "am-tmpl-card" },
        make("div", { className: "am-tmpl-copy" },
          make("div", { className: "am-tmpl-title-row" },
            make("strong", { textContent: tmpl.name }),
            ...badges
          ),
          make("span", {
            className: "am-tmpl-meta",
            textContent: `${count} item${count === 1 ? "" : "s"}${tmpl.description ? ` · ${tmpl.description}` : ""}`,
          })
        ),
        make("div", { className: "am-tmpl-actions" },
          ...(allowSave ? [
            btn("Edit", () => {
              if (inDialog && templatesDialog.open) templatesDialog.close();
              openTemplateEditor(tmpl.id);
            }, "list-btn"),
          ] : []),
          btn(existing ? "Load fresh (overwrite)" : "Load fresh", () => {
            triggerLoadTemplate(tmpl.id, {
              closeModal: () => { if (templatesDialog.open) templatesDialog.close(); },
            });
          }, "add-btn")
        )
      );
      card.setAttribute("data-template-id", tmpl.id);
      return card;
    });

    return [headActions, make("div", { className: "am-tmpl-list" }, ...cards)];
  }

  const templatesPanel = make("div", { id: "amTemplatesPanel" });
  function renderTemplatesPanels() {
    templatesPanel.replaceChildren(...buildTemplatesContent({ inDialog: false }));
    if (templatesDialog.open) {
      openTemplatesDialog({ alreadyOpen: true });
    }
  }

  function openTemplatesDialog({ alreadyOpen = false } = {}) {
    templatesDialog.replaceChildren(
      make("h3", { id: "amTemplatesDialogTitle", textContent: "List templates" }),
      make("p", {
        className: "catalog-status",
        textContent: "Pick a template to start a fresh shop, or edit its items. Existing lists ask to confirm before overwriting.",
      }),
      ...buildTemplatesContent({ inDialog: true }),
      make("div", { className: "am-actions" },
        btn("Close", () => templatesDialog.close(), "list-btn")
      )
    );
    if (!alreadyOpen) templatesDialog.showModal();
  }
  window._amOpenTemplatesDialog = openTemplatesDialog;

  const chooserBrowseBtn = $("#chooserBrowseTemplates");
  if (chooserBrowseBtn) {
    chooserBrowseBtn.addEventListener("click", () => {
      $("#listChooser")?.close();
      openTemplatesDialog();
    });
  }
  const chooserPhotoBtn = $("#chooserFromPhoto");
  if (chooserPhotoBtn) {
    chooserPhotoBtn.addEventListener("click", () => {
      $("#listChooser")?.close();
      $("#btnPhotoList")?.click();
    });
  }

  // Wrap all More tab settings sections into uniform collapsible cards (all closed by default)
  // Order: Your lists → List templates → Shops & aisles → Voice guide → Food preferences → Dietary requirements → Celebrations → Share & back up
  function makeSettingSummary(title, subtitle = "") {
    const titleEl = make("strong", { textContent: title });
    const subEl = make("small", { textContent: subtitle, hidden: !subtitle });
    const sum = make("summary", {}, make("span", { className: "am-setting-copy" }, titleEl, subEl));
    sum._setSub = (txt) => {
      subEl.textContent = txt || "";
      subEl.hidden = !txt;
    };
    return sum;
  }

  function makeSettingCard(id, title, subtitle, bodyContent) {
    const sum = makeSettingSummary(title, subtitle);
    const body = make("div", { className: "am-setting-body" }, bodyContent);
    const det = make("details", { className: "am-collapse am-setting-card", id }, sum, body);
    det._setSub = sum._setSub;
    return det;
  }

  function upgradeExistingSettingDetails(det, title, subtitle) {
    if (!det || det.classList.contains("am-setting-card")) return det;
    det.classList.add("am-setting-card");
    const oldSum = det.querySelector(":scope > summary");
    const newSum = makeSettingSummary(title, subtitle);
    if (oldSum) oldSum.replaceWith(newSum);
    else det.prepend(newSum);
    det._setSub = newSum._setSub;
    return det;
  }

  function listsSummaryText() {
    const n = store.lists.length;
    const cur = activeList()?.name || "Shopping list";
    return canSaveAndShare()
      ? `${cur} · ${n} list${n === 1 ? "" : "s"}`
      : `${cur} · ${n} list${n === 1 ? "" : "s"} · Session only`;
  }

  function templatesSummaryText() {
    const n = getEffectiveTemplates().length;
    return canSaveAndShare()
      ? `${n} editable template${n === 1 ? "" : "s"} · tap to load or edit`
      : `${n} built-in templates · sign in to save edits`;
  }

  function storeSummaryText() {
    const sid = activeStoreId();
    const sName = activeStoreName(sid);
    const count = getStoreAisles(sid).length;
    if (!canSaveAndShare()) return `${sName} · ${count} aisles (sign in to edit)`;
    return hasCustomStoreOrder(sid) ? `${sName} · Custom order` : `${sName} · ${count} aisles`;
  }

  function prefSummaryText() {
    const p = store.preferences || {};
    const total =
      Object.keys(p.ingredients || {}).length +
      Object.keys(p.cuisines || {}).length +
      Object.keys(p.methods || {}).length;
    return total ? `${total} saved` : "Taste, cuisines & cooking style";
  }

  function dietarySummaryText() {
    const n = Array.isArray(store.dietaryRequirements) ? store.dietaryRequirements.length : 0;
    return n ? `${n} active` : "Allergies & dietary filters";
  }

  const listsPanelEl = viewLists.querySelector(":scope > .lists-panel:not(details)");
  if (listsPanelEl && !$("#amOpenTemplatesBtn")) {
    const openAllTemplatesBtn = btn(
      "Browse & edit list templates…",
      () => openTemplatesDialog(),
      "list-btn",
      { id: "amOpenTemplatesBtn", style: "width:100%;margin-top:.55rem" }
    );
    listsPanelEl.append(openAllTemplatesBtn);
  }
  const listsDetails = listsPanelEl
    ? makeSettingCard("amListsDetails", "Your lists", listsSummaryText(), listsPanelEl)
    : null;
  const templatesDetails = makeSettingCard(
    "amTemplatesDetails",
    "List templates",
    templatesSummaryText(),
    templatesPanel
  );
  templatesDetails.addEventListener("toggle", () => {
    if (templatesDetails.open) renderTemplatesPanels();
  });
  renderTemplatesPanels();
  const storeDetails = makeSettingCard("amStoreDetails", "Shops & aisles", storeSummaryText(), storePanel);

  function celebrationsSummaryText() {
    if (!isCelebrationsEnabled()) return "Off · minimal summary";
    return prefersReducedMotion() ? "On · reduced motion" : "On · points, trophy & confetti";
  }

  // Sync dynamic subtitles whenever lists or stores change
  const syncSettingSubtitles = () => {
    const openTemplatesBtn = $("#amOpenTemplatesBtn");
    if (openTemplatesBtn) {
      openTemplatesBtn.textContent = canSaveAndShare()
        ? "Browse & edit list templates…"
        : "Browse list templates…";
    }
    listsDetails?._setSub?.(listsSummaryText());
    templatesDetails?._setSub?.(templatesSummaryText());
    storeDetails?._setSub?.(storeSummaryText());
    prefDetailsEl?._setSub?.(prefSummaryText());
    dietDetailsEl?._setSub?.(dietarySummaryText());
    celebrationsDetails?._setSub?.(celebrationsSummaryText());
  };
  window._amSyncSettingSubtitles = syncSettingSubtitles;

  const baseRenderStorePanelForSub = renderStorePanel;
  renderStorePanel = () => {
    baseRenderStorePanelForSub();
    storeDetails._setSub?.(storeSummaryText());
  };

  const origRenderListsWithSub = renderListsManager;
  renderListsManager = () => {
    origRenderListsWithSub();
    listsDetails?._setSub?.(listsSummaryText());
  };

  // Clean, curated Voice Guide panel in More tab (collapsed by default, clean grouped picker)
  const voiceApi = window.AisleMateVoice;
  let voiceDetails = null;
  let voiceOfflineOpen = false;
  if (voiceApi) {
    const legacyVoiceDetails = $("#voiceSettings");
    const legacyVoiceBtn = $("#btnVoice");
    if (legacyVoiceDetails) legacyVoiceDetails.hidden = true;
    if (legacyVoiceBtn) legacyVoiceBtn.hidden = true;

    const splitVoiceLabel = (raw) => {
      const s = String(raw || "").trim();
      const m = s.match(/^(.*?)\s*\((HD|Offline|Online|Local)\)\s*$/i);
      const base = (m ? m[1] : s).replace(/\s*[—–-]\s*/g, " · ").trim();
      const meta = m ? m[2] : "";
      return { base: base || s, meta };
    };

    const activeVoiceSummary = () => {
      if (!voiceApi.isEnabled()) return "Off";
      const selected = voiceApi.getSelected();
      if (!selected) return "On · Automatic";
      if (selected.startsWith("neural:")) {
        const hit = voiceApi.getNeuralVoices().find((v) => `neural:${v.id}` === selected);
        return hit ? `On · ${hit.name}` : "On · HD voice";
      }
      const dv = voiceApi.getDeviceVoices().find((v) => v.voiceURI === selected);
      if (dv) {
        const { base } = splitVoiceLabel(voiceApi.prettyVoiceLabel(dv));
        return `On · ${base}`;
      }
      return "On · Automatic";
    };

    const voicePanel = make("div", { className: "am-voice-panel", id: "amVoicePanel" });
    voiceDetails = makeSettingCard("amVoiceDetails", "Voice guide", activeVoiceSummary(), voicePanel);

    const renderVoicePanel = () => {
      const enabled = voiceApi.isEnabled();
      const selected = voiceApi.getSelected();
      const neural = voiceApi.getNeuralVoices();
      const hdReady = voiceApi.isNeuralAvailable();
      const deviceVoices = voiceApi.getDeviceVoices();
      voiceDetails._setSub?.(activeVoiceSummary());

      const switchBtn = make("button", {
        type: "button",
        className: `am-voice-switch${enabled ? " on" : ""}`,
        role: "switch",
        ariaLabel: "Toggle voice guidance",
        onclick: () => {
          voiceApi.setEnabled(!enabled);
          if (!enabled) voiceApi.speak("Voice guidance is on. Ready when you are.", { force: true });
        },
      });
      switchBtn.setAttribute("aria-checked", String(enabled));

      const autoBtn = make("button", {
        type: "button",
        className: `am-voice-auto${selected === "" ? " active" : ""}`,
        onclick: () => {
          voiceApi.select("");
          voiceApi.speak("Automatic voice selected. I'll guide you aisle by aisle.", { force: true, voiceOverride: "" });
        },
      },
        make("span", { className: "am-voice-radio", ariaHidden: "true" }),
        make("span", { className: "am-voice-auto-copy" },
          make("strong", { textContent: "Automatic" }),
          make("small", { textContent: hdReady ? "Best British HD voice · offline fallback" : "Best British voice on your device" })
        )
      );

      const statusEl = make("p", { className: "am-voice-status", id: "amVoiceStatus", role: "status", ariaLive: "polite" });
      const applyStatus = (st) => {
        statusEl.textContent = st && st.message ? st.message : "";
        statusEl.classList.toggle("warn", Boolean(st && st.kind === "fallback"));
      };
      applyStatus(voiceApi.getStatus ? voiceApi.getStatus() : null);

      const children = [
        make("div", { className: "am-voice-head" },
          make("div", { className: "am-voice-head-copy" },
            make("strong", { textContent: enabled ? "Voice guidance on" : "Voice guidance off" }),
            make("small", { textContent: "Reads out your next aisle as you shop" })
          ),
          switchBtn
        ),
        statusEl,
        make("div", { className: "am-voice-group" }, autoBtn),
      ];

      if (hdReady && neural.length) {
        const hdGrid = make("div", { className: "am-voice-grid" });
        for (const v of neural) {
          const uri = `neural:${v.id}`;
          const active = selected === uri;
          const card = make("div", {
            className: `am-voice-card${active ? " active" : ""}`,
            role: "button",
            tabIndex: 0,
            onclick: () => {
              voiceApi.select(uri);
              voiceApi.speak(`Hi, I'm ${v.name}. I'll guide you through your list, one aisle at a time.`, { force: true, voiceOverride: uri });
            },
            onkeydown: (e) => {
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); card.click(); }
            },
          },
            make("div", { className: "am-voice-meta" },
              make("span", { className: "am-voice-name" },
                v.name,
                make("span", { className: "am-voice-accent", textContent: v.accent })
              ),
              make("span", { className: "am-voice-tag", textContent: v.tag })
            ),
            make("button", {
              type: "button",
              className: "am-voice-play",
              ariaLabel: `Preview ${v.name}`,
              textContent: "▶",
              onclick: (e) => {
                e.stopPropagation();
                voiceApi.speak(`Hi, I'm ${v.name}. Let's get your shopping sorted.`, { force: true, voiceOverride: uri });
              },
            })
          );
          hdGrid.append(card);
        }
        children.push(hdGrid);
      }

      if (deviceVoices.length) {
        const offlineList = make("div", { className: "am-voice-offline-list" });
        for (const dv of deviceVoices.slice(0, 12)) {
          const active = selected === dv.voiceURI;
          const { base, meta } = splitVoiceLabel(voiceApi.prettyVoiceLabel(dv));
          const row = make("div", {
            className: `am-voice-row${active ? " active" : ""}`,
            role: "button",
            tabIndex: 0,
            onclick: () => {
              voiceApi.select(dv.voiceURI);
              voiceApi.speak("Hello! I'll guide you aisle by aisle.", { force: true, voiceOverride: dv.voiceURI });
            },
            onkeydown: (e) => {
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); row.click(); }
            },
          },
            make("span", { className: "am-voice-radio", ariaHidden: "true" }),
            make("span", { className: "am-voice-row-copy" },
              make("span", { className: "am-voice-row-title", textContent: base }),
              meta ? make("span", { className: "am-voice-row-meta", textContent: meta }) : null
            ),
            make("button", {
              type: "button",
              className: "am-voice-play",
              ariaLabel: `Preview ${base}`,
              textContent: "▶",
              onclick: (e) => {
                e.stopPropagation();
                voiceApi.speak("Hello! I'll guide you aisle by aisle.", { force: true, voiceOverride: dv.voiceURI });
              },
            })
          );
          offlineList.append(row);
        }
        const details = make("details", {
          className: "am-voice-offline",
          open: voiceOfflineOpen,
        },
          make("summary", { textContent: `Phone & offline voices (${Math.min(deviceVoices.length, 12)})` }),
          offlineList
        );
        details.addEventListener("toggle", () => { voiceOfflineOpen = details.open; });
        children.push(details);
      }

      voicePanel.replaceChildren(...children);
    };

    renderVoicePanel();
    window.addEventListener("aislemate-voices-updated", renderVoicePanel);
    window.addEventListener("aislemate-voice-status", (e) => {
      const el = $("#amVoiceStatus");
      if (!el) return;
      const st = e.detail;
      el.textContent = st && st.message ? st.message : "";
      el.classList.toggle("warn", Boolean(st && st.kind === "fallback"));
    });
  }

  // Upgrade existing collapsible sections so every row on More looks identical
  const prefDetailsEl = upgradeExistingSettingDetails(
    $("#preferenceDetails"),
    "Food preferences",
    prefSummaryText()
  );
  const dietDetailsEl = upgradeExistingSettingDetails(
    viewLists.querySelector("details.am-dietary-panel"),
    "Dietary requirements",
    dietarySummaryText()
  );
  prefDetailsEl?.addEventListener("toggle", () => prefDetailsEl._setSub?.(prefSummaryText()));
  dietDetailsEl?.addEventListener("toggle", () => dietDetailsEl._setSub?.(dietarySummaryText()));

  // Optional points, trophy & confetti setting (respects reduced motion)
  const celebrationsBody = make("div", { className: "am-voice-panel", id: "amCelebrationsPanel" });
  const celebrationsDetails = makeSettingCard(
    "amCelebrationsDetails",
    "Celebrations & trophy",
    celebrationsSummaryText(),
    celebrationsBody
  );
  function renderCelebrationsPanel() {
    const enabled = isCelebrationsEnabled();
    const reduced = prefersReducedMotion();
    const toggleBtn = make("button", {
      type: "button",
      id: "amCelebrationsSwitch",
      className: `am-voice-switch${enabled ? " on" : ""}`,
      role: "switch",
      ariaLabel: "Toggle points, trophy and confetti celebrations",
      onclick: () => {
        store.showCelebrations = !isCelebrationsEnabled();
        saveStore();
        renderCelebrationsPanel();
        syncSettingSubtitles();
        if (aisleIndex >= sections().length && sections().length > 0) refreshCurrent();
        toast(store.showCelebrations ? "Celebrations & trophy on" : "Celebrations & trophy off");
      },
    });
    toggleBtn.setAttribute("aria-checked", String(enabled));
    celebrationsBody.replaceChildren(
      make("div", { className: "am-voice-head" },
        make("div", { className: "am-voice-head-copy" },
          make("strong", { textContent: enabled ? "Points, trophy & confetti on" : "Minimal end-of-shop mode" }),
          make("small", {
            textContent: reduced
              ? "Reduced motion is enabled on your device — confetti animations stay off."
              : "Show points badge, trolley trophy card and completion confetti.",
          })
        ),
        toggleBtn
      )
    );
    celebrationsDetails._setSub?.(celebrationsSummaryText());
  }
  renderCelebrationsPanel();

  // Accessibility settings card (pinch-to-zoom toggle, off by default)
  const PINCH_ZOOM_PREF_KEY = "aislemate-pinch-zoom-v1";
  const isPinchZoomEnabled = () => {
    try { return localStorage.getItem(PINCH_ZOOM_PREF_KEY) === "1"; } catch { return false; }
  };
  const applyPinchZoomSetting = (enabled) => {
    const on = Boolean(enabled);
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      vp.setAttribute(
        "content",
        on
          ? "width=device-width, initial-scale=1, viewport-fit=cover"
          : "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
      );
    }
    document.documentElement.classList.toggle("am-pinch-zoom-off", !on);
    try { window.NativeTts?.setPinchZoom?.(on); } catch {}
  };
  const accessibilitySummaryText = () => (isPinchZoomEnabled() ? "Pinch-to-zoom on" : "Pinch-to-zoom off");
  const accessibilityBody = make("div", { className: "am-voice-panel", id: "amAccessibilityPanel" });
  const accessibilityDetails = makeSettingCard(
    "amAccessibilityDetails",
    "Accessibility",
    accessibilitySummaryText(),
    accessibilityBody
  );
  function renderAccessibilityPanel() {
    const enabled = isPinchZoomEnabled();
    const toggleBtn = make("button", {
      type: "button",
      id: "amPinchZoomSwitch",
      className: `am-voice-switch${enabled ? " on" : ""}`,
      role: "switch",
      ariaLabel: "Toggle pinch-to-zoom",
      onclick: () => {
        const next = !isPinchZoomEnabled();
        try { localStorage.setItem(PINCH_ZOOM_PREF_KEY, next ? "1" : "0"); } catch {}
        applyPinchZoomSetting(next);
        renderAccessibilityPanel();
        toast(next ? "Pinch-to-zoom on" : "Pinch-to-zoom off");
      },
    });
    toggleBtn.setAttribute("aria-checked", String(enabled));
    accessibilityBody.replaceChildren(
      make("div", { className: "am-voice-head" },
        make("div", { className: "am-voice-head-copy" },
          make("strong", { textContent: "Pinch to zoom" }),
          make("small", {
            textContent: enabled
              ? "Pinch with two fingers to zoom in on lists and recipes."
              : "Locked to normal size to prevent accidental zooming while shopping.",
          })
        ),
        toggleBtn
      )
    );
    accessibilityDetails._setSub?.(accessibilitySummaryText());
  }
  applyPinchZoomSetting(isPinchZoomEnabled());
  renderAccessibilityPanel();

  // Modern Share List sheet (WhatsApp, native share, email, copy, print/PDF, and attachable docs)
  const shareDialog = make("dialog", { id: "amShareDialog", className: "am-dialog" });
  shareDialog.setAttribute("aria-labelledby", "amShareDialogTitle");
  document.body.append(shareDialog);

  const escapeHtmlText = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const safeFileSlug = (name) => String(name || "shopping-list")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "shopping-list";

  const csvCell = (val) => {
    const s = String(val ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  function collectShareGroups(list, onlyRemaining) {
    const done = list._done instanceof Set ? list._done : new Set(list.done || []);
    const groups = [];
    let itemCount = 0;
    let estTotal = 0;
    for (const sec of (list.sections || [])) {
      const rows = [];
      for (const it of (sec.items || [])) {
        const ticked = done.has(itemKey(sec.id, it.name));
        if (onlyRemaining && ticked) continue;
        const cost = itemTotalCost({ ...it, aisleId: sec.id });
        rows.push({
          aisle: sec.title,
          name: it.name,
          qty: Number(it.qty) || 1,
          unit: it.unit && it.unit !== "each" ? String(it.unit) : "",
          note: it.note ? String(it.note).trim() : "",
          ticked,
          estPrice: Number(cost?.total) || 0,
        });
        itemCount++;
        estTotal += Number(cost?.total) || 0;
      }
      if (rows.length) groups.push({ title: sec.title, rows });
    }
    return { groups, itemCount, estTotal };
  }

  function formatShareQty(row) {
    if (row.unit) return `${row.qty} ${row.unit}`;
    return row.qty > 1 ? `×${row.qty}` : "";
  }

  function formatSharePlainText(list, data, { includePrices = true, forWhatsApp = false } = {}) {
    const header = forWhatsApp
      ? `🛒 *${list.name}*${activeStoreName() ? ` (${activeStoreName()})` : ""}`
      : `${list.name}${activeStoreName() ? ` — ${activeStoreName()}` : ""}`;
    const body = data.groups.map((g) => {
      const title = forWhatsApp ? `*${g.title}*` : g.title;
      const lines = g.rows.map((r) => {
        const box = r.ticked ? "☑" : "☐";
        const q = formatShareQty(r);
        const note = r.note ? ` (${r.note})` : "";
        const price = includePrices && r.estPrice > 0 ? ` · ~£${r.estPrice.toFixed(2)}` : "";
        return `${box} ${r.name}${q ? ` ${q}` : ""}${note}${price}`;
      }).join("\n");
      return `${title}\n${lines}`;
    }).join("\n\n");
    const foot = includePrices && data.estTotal > 0
      ? `\n\n${forWhatsApp ? `_Est. total: £${data.estTotal.toFixed(2)}_` : `Est. total: £${data.estTotal.toFixed(2)}`}`
      : "";
    return `${header}\n\n${body}${foot}`.trim();
  }

  function formatShareCsv(data, { includePrices = true } = {}) {
    const cols = ["Aisle", "Item", "Quantity", "Unit", "Notes", "Status"];
    if (includePrices) cols.push("EstPriceGBP");
    const lines = [cols.join(",")];
    for (const g of data.groups) {
      for (const r of g.rows) {
        const row = [r.aisle, r.name, r.qty, r.unit || "each", r.note, r.ticked ? "Ticked" : "Remaining"];
        if (includePrices) row.push(r.estPrice.toFixed(2));
        lines.push(row.map(csvCell).join(","));
      }
    }
    return lines.join("\r\n") + "\r\n";
  }

  function formatShareHtmlDoc(list, data, { includePrices = true, autoPrint = false } = {}) {
    const storeLabel = activeStoreName() ? ` · ${escapeHtmlText(activeStoreName())}` : "";
    const dateLabel = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const estMeta = includePrices && data.estTotal > 0 ? ` · Est. £${data.estTotal.toFixed(2)}` : "";
    const sectionsHtml = data.groups.map((g) => {
      const itemsHtml = g.rows.map((r) => {
        const q = formatShareQty(r);
        const note = r.note ? `<small class="note">${escapeHtmlText(r.note)}</small>` : "";
        const price = includePrices && r.estPrice > 0 ? `<span class="price">~£${r.estPrice.toFixed(2)}</span>` : "";
        return `<li><label><input type="checkbox"${r.ticked ? " checked" : ""}><span class="nm">${escapeHtmlText(r.name)}${q ? ` <b>${escapeHtmlText(q)}</b>` : ""}${note}</span>${price}</label></li>`;
      }).join("");
      return `<section><h2>${escapeHtmlText(g.title)}</h2><ul>${itemsHtml}</ul></section>`;
    }).join("");
    const printScript = autoPrint
      ? `<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),120));<\/script>`
      : "";
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtmlText(list.name)} — Shopping List</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:0 auto;padding:24px 18px;color:#15221a;background:#fff}header{border-bottom:2px solid #146b46;padding-bottom:10px;margin-bottom:18px}h1{margin:0;font-size:24px}p.meta{margin:4px 0 0;color:#526158;font-size:13px}section{margin-bottom:18px;break-inside:avoid}h2{font-size:14px;text-transform:uppercase;letter-spacing:.05em;color:#146b46;margin:0 0 8px;border-bottom:1px solid #dde6e0;padding-bottom:4px}ul{list-style:none;margin:0;padding:0}li{padding:6px 0;border-bottom:1px solid #f0f4f1}label{display:flex;align-items:center;gap:10px;cursor:pointer}input{width:18px;height:18px;accent-color:#146b46}.nm{flex:1;font-size:15px}input:checked+.nm{text-decoration:line-through;opacity:.55}.note{display:block;font-size:12px;color:#627268}.price{font-size:13px;color:#526158;font-variant-numeric:tabular-nums}@media print{body{padding:10px}label{cursor:default}}</style></head><body><header><h1>${escapeHtmlText(list.name)}</h1><p class="meta">${dateLabel}${storeLabel} · ${data.itemCount} item${data.itemCount === 1 ? "" : "s"}${estMeta}</p></header>${sectionsHtml}${printScript}</body></html>`;
  }

  function downloadBlobFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function shareOrDownloadFile(filename, content, mimeType, title, summaryText = "") {
    try {
      if (typeof File === "function" && navigator.share && navigator.canShare) {
        const file = new File([content], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title, ...(summaryText ? { text: summaryText } : {}) });
          toast(`Shared ${filename}`);
          return;
        }
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
    downloadBlobFile(filename, content, mimeType);
    toast(`Saved ${filename} — attach it in WhatsApp, email, or files`);
  }

  function printChecklistDocument(html) {
    const old = document.getElementById("amPrintFrame");
    if (old) old.remove();
    const frame = document.createElement("iframe");
    frame.id = "amPrintFrame";
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    frame.srcdoc = html;
    document.body.append(frame);
    setTimeout(() => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        downloadBlobFile("shopping-list.html", html, "text/html;charset=utf-8");
        toast("Saved printable HTML checklist");
      }
    }, 220);
  }

  function openShareListDialog() {
    const list = activeList();
    if (!list || list._isPlaceholder) {
      toast("Select or create a list first.");
      return;
    }
    const allCount = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);
    const doneN = (list._done instanceof Set ? list._done.size : (list.done || []).length);
    let onlyRemaining = doneN > 0 && doneN < allCount;
    let includePrices = true;

    const render = () => {
      const data = collectShareGroups(list, onlyRemaining);
      const disabled = data.itemCount === 0;
      const slug = safeFileSlug(list.name);
      const plainText = disabled ? "Nothing left to get." : formatSharePlainText(list, data, { includePrices, forWhatsApp: false });
      const waText = disabled ? "Nothing left to get." : formatSharePlainText(list, data, { includePrices, forWhatsApp: true });

      const makeOption = (icon, title, sub, opts = {}) => {
        const cls = `am-share-option${opts.className ? ` ${opts.className}` : ""}`;
        const content = [
          make("span", { className: "am-share-ico", textContent: icon, ariaHidden: "true" }),
          make("span", { className: "am-share-copy" },
            make("strong", { textContent: title }),
            make("small", { textContent: sub })
          ),
        ];
        if (opts.href) {
          return make("a", {
            href: opts.href,
            target: "_blank",
            rel: "noopener",
            className: cls,
            ariaDisabled: disabled ? "true" : undefined,
            onclick: (e) => {
              if (disabled) { e.preventDefault(); return; }
              shareDialog.close();
            },
          }, ...content);
        }
        return make("button", {
          type: "button",
          className: cls,
          disabled,
          onclick: async () => {
            if (disabled) return;
            await opts.onClick();
          },
        }, ...content);
      };

      const mailSubject = encodeURIComponent(`${list.name} — shopping list`);
      const mailBody = encodeURIComponent(plainText.slice(0, 1800));
      const waHref = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      const mailHref = `mailto:?subject=${mailSubject}&body=${mailBody}`;

      const copyListText = async (closeAfter = true) => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(plainText);
            toast("Copied shopping list!");
            if (closeAfter) shareDialog.close();
            return;
          }
        } catch {}
        const area = $("#restoreText");
        if (area) {
          area.value = plainText;
          toast("Placed in More → Share & back up box");
        } else {
          toast("Couldn't copy automatically");
        }
      };

      const shareExactText = () => {
        const lines = [`${list.name}`];
        for (const sec of list.sections || []) {
          for (const it of sec.items || []) {
            const ticked = doneSet().has(itemKey(sec.id, it.name));
            const qty = Number(it.qty) || 1;
            const qtyBit = qty === 1 ? "" : ` ×${qty}`;
            lines.push(`${ticked ? "✓" : "☐"} ${it.name}${qtyBit}`);
          }
        }
        return lines.join("\n");
      };
      const mainGrid = make("div", { className: "am-share-grid" },
        makeOption("🔗", "Invite someone", "They can view and edit this list", {
          onClick: async () => {
            if (!canSaveAndShare()) {
              requireSignInForFeature("Sign in to invite someone", "Inviting someone needs an account.");
              return;
            }
            const tryInvite = async () => window.AisleHouseholdSync?.createInvite?.();
            try {
              let code = await tryInvite();
              if (!code) {
                await new Promise((r) => setTimeout(r, 800));
                code = await tryInvite();
              }
              if (!code) throw new Error("Could not create invite link.");
              toast("Invite link ready — valid for 7 days.");
              shareDialog.close();
            } catch (err) {
              toast(err instanceof Error ? err.message : "Could not create invite link.");
            }
          },
        }),
        makeOption("📝", "Share as text", "Copy or send the list", {
          onClick: async () => {
            const text = shareExactText();
            if (navigator.share) {
              try { await navigator.share({ title: list.name, text }); shareDialog.close(); return; } catch (err) { if (err?.name === "AbortError") return; }
            }
            try {
              if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                toast("List copied — paste it anywhere");
                shareDialog.close();
                return;
              }
            } catch {}
            toast("List copied — paste it anywhere");
          },
        }),
        makeOption("💬", "WhatsApp", "Send to a chat", { href: waHref, className: "whatsapp" }),
        makeOption("📤", "Share…", "Other apps", {
          className: "primary",
          onClick: async () => {
            if (typeof native?.share === "function") {
              native.share(plainText);
              shareDialog.close();
              return;
            }
            if (navigator.share) {
              try {
                await navigator.share({ title: list.name, text: plainText });
                shareDialog.close();
                return;
              } catch (err) {
                if (err?.name === "AbortError") return;
              }
            }
            await copyListText(true);
          },
        }),
        makeOption("📋", "Copy list", "Paste anywhere", {
          onClick: () => copyListText(true),
        }),
        makeOption("🖨️", "Save as PDF", "Print or send", {
          onClick: () => {
            printChecklistDocument(formatShareHtmlDoc(list, data, { includePrices, autoPrint: false }));
            shareDialog.close();
          },
        })
      );

      const moreOptions = make("details", { style: "margin-top:.75rem;" },
        make("summary", {
          textContent: "More file options",
          style: "cursor:pointer;font-size:.82rem;font-weight:700;color:var(--muted);padding:.25rem 0;user-select:none;",
        }),
        make("div", { className: "am-share-grid", style: "margin-top:.45rem;" },
          makeOption("✉️", "Email", "Open mail app", { href: mailHref }),
          makeOption("📄", "Text file", "Simple document", {
            onClick: () => shareOrDownloadFile(`${slug}.txt`, plainText + "\n", "text/plain;charset=utf-8", list.name),
          }),
          makeOption("☑️", "Tickable list", "Interactive file", {
            onClick: () => shareOrDownloadFile(
              `${slug}-checklist.html`,
              formatShareHtmlDoc(list, data, { includePrices }),
              "text/html;charset=utf-8",
              `${list.name} checklist`
            ),
          }),
          makeOption("📊", "Spreadsheet", "Excel / Sheets", {
            onClick: () => shareOrDownloadFile(
              `${slug}.csv`,
              formatShareCsv(data, { includePrices }),
              "text/csv;charset=utf-8",
              `${list.name}.csv`
            ),
          }),
          makeOption("📦", "Backup file", "Restore later", {
            onClick: () => {
              const { _done, ...cleanList } = list;
              const doneArr = [...(_done instanceof Set ? _done : new Set(list.done || []))];
              const single = JSON.stringify({ activeId: list.id, lists: [{ ...cleanList, done: doneArr }] }, null, 2);
              return shareOrDownloadFile(`${slug}.json`, single, "application/json;charset=utf-8", `${list.name} backup`);
            },
          })
        )
      );

      const hasBothStates = doneN > 0 && doneN < allCount;
      const simpleToggles = [];
      if (hasBothStates) {
        simpleToggles.push(make("button", {
          type: "button",
          className: `am-share-pill${onlyRemaining ? " active" : ""}`,
          ariaPressed: String(onlyRemaining),
          textContent: onlyRemaining ? "✓ Only items left" : "Include ticked items",
          onclick: () => { onlyRemaining = !onlyRemaining; render(); },
        }));
      }
      simpleToggles.push(make("button", {
        type: "button",
        className: `am-share-pill${includePrices ? " active" : ""}`,
        ariaPressed: String(includePrices),
        textContent: includePrices ? "✓ Include prices" : "Include prices",
        onclick: () => { includePrices = !includePrices; render(); },
      }));

      const estMeta = includePrices && data.estTotal > 0 ? ` · Est. £${data.estTotal.toFixed(2)}` : "";
      shareDialog.replaceChildren(
        make("h3", { id: "amShareDialogTitle", textContent: `Share “${list.name}”` }),
        make("p", {
          className: "catalog-status",
          textContent: disabled
            ? "Nothing left to share on this list."
            : `${data.itemCount} item${data.itemCount === 1 ? "" : "s"}${estMeta}`,
        }),
        make("div", { className: "am-share-toggles" }, ...simpleToggles),
        mainGrid,
        moreOptions,
        make("div", { className: "am-share-foot" },
          btn("Done", () => shareDialog.close(), "list-btn")
        )
      );
    };

    render();
    if (!shareDialog.open) shareDialog.showModal();
  }
  window._amOpenShareList = openShareListDialog;

  // Tidy Share & back up into the same collapsible settings card style
  const shareBtn = $("#shareList");
  if (shareBtn) {
    shareBtn.onclick = () => openShareListDialog();
  }
  const backupPanel = shareBtn?.closest(".add-panel");
  const backupGuestGate = makeGuestLockCard(
    "Sharing & backups are turned off",
    "Sign in with Google to share shopping lists, export backups, or restore saved lists."
  );
  let backupWrap = null;
  if (backupPanel && !backupPanel.closest("details")) {
    const backupHeading = backupPanel.querySelector("h3");
    if (backupHeading) backupHeading.remove();
    const backupHolder = make("div", {}, backupPanel, backupGuestGate);
    backupWrap = makeSettingCard(
      "amBackupDetails",
      "Share & back up",
      canSaveAndShare() ? "Share, export or restore your lists" : "Turned off · Sign in with Google required",
      backupHolder
    );
  }
  function syncBackupPanelVisibility() {
    const allowSave = canSaveAndShare();
    if (backupPanel) backupPanel.hidden = !allowSave;
    backupGuestGate.hidden = allowSave;
    backupWrap?._setSub?.(allowSave ? "Share, export or restore your lists" : "Turned off · Sign in with Google required");
  }
  syncBackupPanelVisibility();

  // ---------- 7a. ADS (BANNER, INTERSTITIAL, REWARDED INTERSTITIAL) & MONTHLY SUBSCRIPTION ----------
  const monetizationCfg = window.AisleMateMonetizationConfig || {};
  const FALLBACK_SUB_PRICE_LABEL = String(monetizationCfg.adFreeSubscriptionPriceLabel || "£1.49");
  const INTERSTITIAL_COOLDOWN_MS = Math.max(0, Number(monetizationCfg.interstitialCooldownMs ?? 0) || 0);
  const REWARD_INTERVAL_MS = Math.max(60 * 1000, Number(monetizationCfg.rewardIntervalMs) || 5 * 60 * 1000);
  const REWARD_FREE_MS = Math.max(60 * 1000, Number(monetizationCfg.rewardFreeDurationMs) || 5 * 60 * 1000);
  const RECIPES_FREE_MS = Math.max(60 * 1000, Number(monetizationCfg.recipesFreeMs) || 5 * 60 * 1000);
  const RECIPES_INTERSTITIAL_ENABLED = monetizationCfg.recipesInterstitialEnabled !== false && monetizationCfg.interstitialsEnabled !== false;
  const DELETE_INTERSTITIAL_ENABLED = monetizationCfg.deleteInterstitialEnabled !== false && monetizationCfg.interstitialsEnabled !== false;
  const REWARD_BTN_LABEL = "Watch a short ad for 5 more ad-free minutes in Recipes";
  const REWARD_INTRO_SECONDS = Math.max(1, Number(monetizationCfg.rewardIntroSeconds) || 5);
  const REWARD_PRELOAD_LEAD_MS = 2 * 60 * 1000;
  const MON_TIMERS_KEY = "aislemate_mon_timers_v1";
  const nativeMon = window.NativeMonetization || null;

  let currentMonTab = (() => {
    try {
      const vl = document.getElementById("viewList");
      if (vl && !vl.hidden) return "list";
      const vls = document.getElementById("viewLists");
      if (vls && !vls.hidden) return "lists";
      const mp = document.querySelector(".meal-panel");
      if (mp && mp.parentElement && !mp.parentElement.hidden) return "recipes";
    } catch {}
    return "tour";
  })();
  let adsenseInjected = false;
  let adsensePushed = false;
  let localMonStatus = "";
  let rewardCountdownTimer = null;
  let rewardSchedulerTimer = null;
  let activeRewardOverlay = null;
  let suppressNextTabAd = false;
  let completedShopPendingAd = false;
  let rewardOfferForTab = "";
  let lastUnlockedTab = currentMonTab === "recipes" ? "tour" : currentMonTab;
  let awaitingRecipesRewardDismiss = false;
  let pendingEnterRecipesAfterReward = false;
  let awaitingEnterRecipesNative = false;
  let awaitingInRecipesRewardNative = false;
  let awaitingRecipesWindowRewardNative = false;
  let prevFullScreenShowing = false;
  let activeFeatureOverlay = null;
  let pendingPurchaseUnlock = null;
  let pendingDinnerPlanUnlock = null;
  let pendingDinnerPlanStartEarnCount = 0;
  let awaitingDinnerPlanReward = false;
  let pendingTeaUnlock = null;
  let pendingTeaStartEarnCount = 0;
  let awaitingTeaReward = false;

  function loadMonTimers() {
    try {
      const raw = JSON.parse(localStorage.getItem(MON_TIMERS_KEY) || "{}");
      return {
        lastInterstitialAt: Number(raw.lastInterstitialAt) || 0,
        lastRewardOfferAt: Number(raw.lastRewardOfferAt) || 0,
        rewardFreeUntil: Number(raw.rewardFreeUntil) || 0,
        rewardedAdEarned: Boolean(raw.rewardedAdEarned),
      };
    } catch {
      return { lastInterstitialAt: 0, lastRewardOfferAt: 0, rewardFreeUntil: 0, rewardedAdEarned: false };
    }
  }

  function saveMonTimers(next) {
    try {
      localStorage.setItem(MON_TIMERS_KEY, JSON.stringify(next));
    } catch {}
  }

  const monTimers = loadMonTimers();
  if (!monTimers.lastRewardOfferAt) {
    monTimers.lastRewardOfferAt = Date.now();
    saveMonTimers(monTimers);
  }

  const WEB_AD_FREE_KEY = "aislemate-web-adfree-v1";
  let inMemoryWebAdFree = false;

  function isWebPreviewEnvironment() {
    try {
      const host = String(location.hostname || "").toLowerCase();
      if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
      if (host.endsWith(".run.app") || host.endsWith(".googleusercontent.com") || host.includes("aistudio.google.com")) return true;
      const params = new URLSearchParams(location.search || "");
      return params.get("preview") === "1";
    } catch {
      return false;
    }
  }

  function isWebAdFreeSimulated() {
    if (!isWebPreviewEnvironment()) return false;
    try {
      return localStorage.getItem(WEB_AD_FREE_KEY) === "1" || inMemoryWebAdFree;
    } catch {
      return inMemoryWebAdFree;
    }
  }

  function setWebAdFreeSimulated(active) {
    if (!isWebPreviewEnvironment()) return false;
    inMemoryWebAdFree = Boolean(active);
    try {
      if (active) localStorage.setItem(WEB_AD_FREE_KEY, "1");
      else localStorage.removeItem(WEB_AD_FREE_KEY);
    } catch {}
    return true;
  }

  function readMonState() {
    if (nativeMon && typeof nativeMon.getStateJson === "function") {
      try {
        const parsed = JSON.parse(nativeMon.getStateJson() || "{}");
        const subActive = Boolean(parsed.subscriptionActive || parsed.adFree);
        return {
          native: true,
          adFree: subActive,
          subscriptionActive: subActive,
          subscriptionAutoRenewing: Boolean(parsed.subscriptionAutoRenewing),
          subscriptionPriceLabel: String(parsed.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL),
          subscriptionProductReady: Boolean(parsed.subscriptionProductReady ?? parsed.billingReady),
          billingReady: Boolean(parsed.billingReady),
          billingBusy: Boolean(parsed.billingBusy),
          statusMessage: String(parsed.statusMessage || ""),
          privacyOptionsRequired: Boolean(parsed.privacyOptionsRequired),
          consentStatus: String(parsed.consentStatus || "unknown"),
          canRequestAds: Boolean(parsed.canRequestAds),
          mobileAdsInitialized: Boolean(parsed.mobileAdsInitialized),
          isTestAds: Boolean(parsed.isTestAds),
          bannerLoaded: Boolean(parsed.bannerLoaded),
          bannerLoading: Boolean(parsed.bannerLoading),
          bannerHeightDp: Math.max(0, Number(parsed.bannerHeightDp) || 0),
          bannerError: String(parsed.bannerError || ""),
          interstitialReady: Boolean(parsed.interstitialReady),
          interstitialLoading: Boolean(parsed.interstitialLoading),
          interstitialError: String(parsed.interstitialError || ""),
          rewardedReady: Boolean(parsed.rewardedReady),
          rewardedLoading: Boolean(parsed.rewardedLoading),
          rewardedError: String(parsed.rewardedError || ""),
          fullScreenShowing: Boolean(parsed.fullScreenShowing),
          lastInterstitialShownAt: Number(parsed.lastInterstitialShownAt) || 0,
          rewardFreeUntil: Number(parsed.rewardFreeUntil) || 0,
          rewardedAdEarned: Boolean(parsed.rewardedAdEarned),
          rewardEarnCount: Number(parsed.rewardEarnCount) || 0,
        };
      } catch {}
    }
    const webAdFree = isWebAdFreeSimulated();
    return {
      native: false,
      adFree: webAdFree,
      subscriptionActive: webAdFree,
      subscriptionAutoRenewing: webAdFree,
      subscriptionPriceLabel: FALLBACK_SUB_PRICE_LABEL,
      subscriptionProductReady: false,
      billingReady: false,
      billingBusy: false,
      statusMessage: webAdFree ? "Preview: Ad-free monthly subscription active." : localMonStatus,
      privacyOptionsRequired: false,
      consentStatus: "web",
      canRequestAds: !webAdFree,
      mobileAdsInitialized: false,
      isTestAds: true,
      bannerLoaded: false,
      bannerLoading: false,
      bannerHeightDp: 0,
      bannerError: "",
      interstitialReady: false,
      interstitialLoading: false,
      interstitialError: "",
      rewardedReady: false,
      rewardedLoading: false,
      rewardedError: "",
      fullScreenShowing: false,
      lastInterstitialShownAt: monTimers.lastInterstitialAt,
      rewardFreeUntil: monTimers.rewardFreeUntil,
      rewardedAdEarned: Boolean(monTimers.rewardedAdEarned),
      rewardEarnCount: 0,
    };
  }

  function effectiveLastInterstitialAt(st) {
    return st.native ? (st.lastInterstitialShownAt || 0) : Math.max(monTimers.lastInterstitialAt || 0, st.lastInterstitialShownAt || 0);
  }

  function effectiveRewardFreeUntil(st) {
    return st.native ? (st.rewardFreeUntil || 0) : Math.max(monTimers.rewardFreeUntil || 0, st.rewardFreeUntil || 0);
  }

  function isRewardFreeActive(st, now = Date.now()) {
    return effectiveRewardFreeUntil(st) > now;
  }

  function isBannerAllowedForTab(tab) {
    return String(tab || "tour") !== "tour";
  }

  function isRealPublicWebHost() {
    const proto = String(location.protocol || "");
    const host = String(location.hostname || "").toLowerCase();
    if (proto !== "https:") return false;
    if (!host || host === "localhost" || host === "127.0.0.1" || host === "appassets.androidplatform.net") return false;
    if (host.endsWith(".local")) return false;
    return true;
  }

  function hasLiveAdSenseConfig() {
    const client = String(monetizationCfg.adsenseClientId || "").trim();
    const slot = String(monetizationCfg.adsenseSlotId || "").trim();
    return /^ca-pub-\d{10,}$/.test(client) && /^\d{6,}$/.test(slot) && isRealPublicWebHost();
  }

  function hasOpenBlockingDialog() {
    const authGate = document.getElementById("amAuthGate");
    if (authGate && !authGate.hidden) return true;
    if (document.querySelector("dialog[open]")) return true;
    const photoDlg = $("#photoDialog");
    if (photoDlg && !photoDlg.hidden) return true;
    const shoutOv = document.querySelector(".am-shout-overlay");
    if (shoutOv && !shoutOv.hidden) return true;
    if (document.querySelector(".am-interstitial-overlay, .am-reward-overlay")) return true;
    return false;
  }

  function openAdFreeCard() {
    suppressNextTabAd = true;
    showView("lists");
    if (adFreeDetails) {
      adFreeDetails.open = true;
      setTimeout(() => adFreeDetails.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  function startAdFreeSubscriptionFromOverlay({ closeOverlay, statusEl, onPause, onUnlock } = {}) {
    const st = readMonState();
    if (st.subscriptionActive || st.adFree) {
      if (typeof closeOverlay === "function") closeOverlay();
      closeAllAdOverlays();
      if (typeof onUnlock === "function") onUnlock();
      return true;
    }
    if (typeof onPause === "function") onPause();
    const subPrice = `${st.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL}/month`;
    if (nativeMon && typeof nativeMon.purchaseAdFreeSubscription === "function") {
      localMonStatus = "";
      if (typeof closeOverlay === "function") closeOverlay();
      try {
        pendingPurchaseUnlock = typeof onUnlock === "function" ? onUnlock : null;
        nativeMon.purchaseAdFreeSubscription();
      } catch {
        pendingPurchaseUnlock = null;
        localMonStatus = "Could not open Google Play right now.";
        renderAdFreeCard();
        toast("Could not open Google Play right now.");
      }
      return true;
    }
    const checkoutUrl = String(monetizationCfg.webCheckoutUrl || "").trim();
    if (checkoutUrl && /^https:\/\//i.test(checkoutUrl)) {
      if (typeof closeOverlay === "function") closeOverlay();
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      return true;
    }
    if (!isWebPreviewEnvironment()) {
      localMonStatus = "Ad-free subscriptions are available in the Android app via Google Play.";
      if (statusEl) statusEl.textContent = localMonStatus;
      renderAdFreeCard();
      return false;
    }
    const unlockCb = typeof onUnlock === "function" ? onUnlock : null;
    setWebAdFreeSimulated(true);
    localMonStatus = "";
    if (typeof closeOverlay === "function") closeOverlay();
    closeAllAdOverlays();
    renderAdFreeCard();
    renderSupportCard();
    renderRecipeAccessChip();
    syncAdBanner();
    toast(`Preview: Ad-free active (${subPrice}). All ads removed.`);
    if (unlockCb) unlockCb();
    return true;
  }

  function makeSubscriptionDisclosure(subPriceText) {
    const isSimulatedPreview = !nativeMon && !String(monetizationCfg.webCheckoutUrl || "").trim() && isWebPreviewEnvironment();
    const prefix = isSimulatedPreview ? "Preview only — no charge. " : "";
    return make("p", { className: "am-interstitial-disclosure" },
      document.createTextNode(`${prefix}Auto-renews at ${subPriceText} until cancelled in Google Play. `),
      make("button", { type: "button", textContent: "Privacy", onclick: openPrivacyPolicyDialog }),
      document.createTextNode(" · "),
      make("button", { type: "button", textContent: "Terms", onclick: openTermsDialog })
    );
  }

  const webAdSlot = make("aside", {
    className: "am-ad-slot",
    id: "amAdSlot",
    hidden: true,
    ariaLabel: "Advertisement",
  });
  webAdSlot.dataset.slotState = "collapsed";
  {
    const dock = ensureBottomDock();
    const tabsEl = document.getElementById("tabs");
    if (tabsEl && tabsEl.parentElement === dock) dock.insertBefore(webAdSlot, tabsEl);
    else dock.append(webAdSlot);
  }

  function ensureWebAdContent() {
    if (webAdSlot.dataset.ready === "1") return;
    if (hasLiveAdSenseConfig()) {
      const client = String(monetizationCfg.adsenseClientId).trim();
      const slot = String(monetizationCfg.adsenseSlotId).trim();
      const ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.setAttribute("data-ad-client", client);
      ins.setAttribute("data-ad-slot", slot);
      ins.setAttribute("data-ad-format", "horizontal");
      ins.setAttribute("data-full-width-responsive", "false");
      webAdSlot.replaceChildren(ins);
      if (!adsenseInjected) {
        adsenseInjected = true;
        const s = document.createElement("script");
        s.async = true;
        s.crossOrigin = "anonymous";
        s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
        document.head.append(s);
      }
      if (!adsensePushed) {
        adsensePushed = true;
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
      }
      webAdSlot.dataset.ready = "1";
      return;
    }
    if (monetizationCfg.showWebPreviewBanner !== false) {
      const removeBtn = make("button", {
        type: "button",
        className: "am-ad-preview-link",
        textContent: `Remove ads · ${FALLBACK_SUB_PRICE_LABEL}/month`,
        onclick: openAdFreeCard,
      });
      const preview = make("div", { className: "am-ad-preview" },
        make("span", { className: "am-ad-preview-copy" },
          make("span", { className: "am-ad-preview-tag", textContent: "Ad preview" }),
          make("span", { textContent: "Preview only" })
        ),
        removeBtn
      );
      webAdSlot.replaceChildren(preview);
      webAdSlot.dataset.ready = "1";
    }
  }

  function measureNavBarHeightPx() {
    const tabsEl = document.getElementById("tabs");
    if (!tabsEl || tabsEl.hidden) return 0;
    const rect = tabsEl.getBoundingClientRect();
    const h = Math.max(0, Math.round(rect.height || 0));
    if (h > 0) {
      document.documentElement.style.setProperty("--am-tabs-h", `${h}px`);
    }
    return h;
  }

  let maxVpHeight = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
  let lastVpWidth = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 0;
  let kbFocusOutTimer = null;

  function isTextEntryFocused() {
    const active = document.activeElement;
    if (!active) return false;
    if (active.isContentEditable) return true;
    const tag = String(active.tagName || "").toUpperCase();
    if (tag === "TEXTAREA") return !active.readOnly && !active.disabled;
    if (tag === "INPUT") {
      if (active.readOnly || active.disabled) return false;
      const type = String(active.type || "text").toLowerCase();
      return !/^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/.test(type);
    }
    return false;
  }

  function isKeyboardCramped() {
    const curW = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 0;
    const curH = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
    if (lastVpWidth > 0 && Math.abs(curW - lastVpWidth) > 80) {
      lastVpWidth = curW;
      maxVpHeight = curH;
    } else if (curH > maxVpHeight) {
      maxVpHeight = curH;
    }
    const vpShrunk = curH > 0 && maxVpHeight > 0 && (maxVpHeight - curH) > 120;
    return vpShrunk && isTextEntryFocused();
  }

  function syncAdBanner() {
    ensureBottomDock();
    const st = readMonState();
    const kbOpen = isKeyboardCramped();
    document.body.classList.toggle("am-keyboard-open", kbOpen);
    const tabsH = kbOpen ? 0 : measureNavBarHeightPx();
    const shouldShow = isBannerAllowedForTab(currentMonTab)
      && navigator.onLine
      && !document.hidden
      && !st.adFree
      && !st.fullScreenShowing
      && !kbOpen
      && !hasOpenBlockingDialog();
    if (nativeMon && typeof nativeMon.setAdBannerVisible === "function") {
      if (!kbOpen && typeof nativeMon.setAdBannerBottomOffset === "function" && tabsH > 0) {
        try { nativeMon.setAdBannerBottomOffset(tabsH); } catch {}
      }
      try { nativeMon.setAdBannerVisible(Boolean(shouldShow)); } catch {}
      const nativeBannerShowing = Boolean(shouldShow && st.bannerLoaded);
      const nativeBannerLoading = Boolean(shouldShow && !st.bannerLoaded && st.bannerLoading && st.canRequestAds);
      const slotH = nativeBannerShowing
        ? Math.max(50, Math.ceil(st.bannerHeightDp || 54))
        : (nativeBannerLoading ? 54 : 0);
      webAdSlot.replaceChildren();
      webAdSlot.dataset.ready = "";
      if (nativeBannerShowing) {
        webAdSlot.dataset.slotState = "native-loaded";
        webAdSlot.hidden = false;
      } else if (nativeBannerLoading) {
        webAdSlot.dataset.slotState = "loading";
        webAdSlot.hidden = false;
      } else {
        webAdSlot.dataset.slotState = "collapsed";
        webAdSlot.hidden = true;
      }
      document.documentElement.style.setProperty("--am-ad-banner-h", `${slotH}px`);
      document.body.classList.toggle("am-has-ad-banner", nativeBannerShowing);
      syncChromeVars();
      return;
    }
    const wantVisible = shouldShow && (hasLiveAdSenseConfig() || monetizationCfg.showWebPreviewBanner !== false);
    if (wantVisible) {
      ensureWebAdContent();
      webAdSlot.dataset.slotState = "loaded";
      if (webAdSlot.hidden) webAdSlot.hidden = false;
      document.documentElement.style.setProperty("--am-ad-banner-h", "54px");
      document.body.classList.add("am-has-ad-banner");
    } else {
      webAdSlot.dataset.slotState = "collapsed";
      if (!webAdSlot.hidden) webAdSlot.hidden = true;
      document.documentElement.style.setProperty("--am-ad-banner-h", "0px");
      document.body.classList.remove("am-has-ad-banner");
    }
    syncChromeVars();
  }

  function clearRewardCountdown() {
    if (rewardCountdownTimer !== null) {
      clearInterval(rewardCountdownTimer);
      rewardCountdownTimer = null;
    }
  }

  function hasRecipeAccessWindow(st = readMonState()) {
    if (st.adFree || !recipeAccessApi || !recipeAccessState) return true;
    return (Number(recipeAccessState.remainingMs) || 0) > 0 || (Number(recipeAccessState.bankedMs) || 0) > 0;
  }

  function goBackFromLockedRecipes() {
    const fallback = lastUnlockedTab && lastUnlockedTab !== "recipes" ? lastUnlockedTab : "tour";
    if (fallback === "lists") suppressNextTabAd = true;
    if (typeof showView === "function") showView(fallback);
  }

  function cancelRewardOffer() {
    clearRewardCountdown();
    rewardOfferForTab = "";
    pendingEnterRecipesAfterReward = false;
    if (activeRewardOverlay) {
      activeRewardOverlay.remove();
      activeRewardOverlay = null;
    }
    syncAdBanner();
  }

  function cancelFeatureOverlay() {
    if (activeFeatureOverlay) {
      activeFeatureOverlay.remove();
      activeFeatureOverlay = null;
    }
    syncAdBanner();
  }

  function skipRewardOffer() {
    const fromTab = rewardOfferForTab;
    cancelRewardOffer();
    const st = readMonState();
    if (fromTab === "recipes" && currentMonTab === "recipes" && !hasRecipeAccessWindow(st) && !st.adFree) {
      goBackFromLockedRecipes();
    }
  }

  function closeAllAdOverlays() {
    awaitingRecipesRewardDismiss = false;
    awaitingEnterRecipesNative = false;
    awaitingInRecipesRewardNative = false;
    awaitingRecipesWindowRewardNative = false;
    awaitingDinnerPlanReward = false;
    pendingDinnerPlanUnlock = null;
    awaitingTeaReward = false;
    pendingTeaUnlock = null;
    pendingPurchaseUnlock = null;
    cancelRewardOffer();
    cancelFeatureOverlay();
    document.querySelectorAll("dialog.am-tea-gate-dialog").forEach((el) => {
      try { if (el.open) el.close(); } catch {}
      el.remove();
    });
    document.querySelectorAll(".am-interstitial-overlay").forEach((el) => el.remove());
    syncAdBanner();
  }

  let lastRewardPreloadAt = 0;
  let lastRewardEarnCountSeen = readMonState().rewardEarnCount || 0;
  let supportFeedbackOpen = false;
  let supportFeedbackSent = false;
  let supportFeedbackMailHref = "";
  let supportCardEl = null;

  function preloadRewardedAd(force = false) {
    const st = readMonState();
    if (st.adFree || !navigator.onLine) return false;
    const now = Date.now();
    if (!force && (now - lastRewardPreloadAt) < 15000) return false;
    if (!force && st.rewardedReady) return true;
    lastRewardPreloadAt = now;
    if (nativeMon && typeof nativeMon.prepareRewardedAd === "function") {
      try { nativeMon.prepareRewardedAd(); return true; } catch {}
    }
    return false;
  }

  function preloadInterstitialAd() {
    const st = readMonState();
    if (st.adFree || !(RECIPES_INTERSTITIAL_ENABLED || DELETE_INTERSTITIAL_ENABLED) || !navigator.onLine) return false;
    if (st.interstitialReady) return true;
    if (nativeMon && typeof nativeMon.prepareInterstitialAd === "function") {
      try { nativeMon.prepareInterstitialAd(); return true; } catch {}
    }
    return false;
  }

  function getRewardedUiState(st = readMonState(), remainingMs = 0) {
    if (st.adFree) return { mode: "adfree", disabled: true, label: "Ad-free active", status: "Thank you for subscribing — no ads are shown anywhere in AisleAgent." };
    if (!navigator.onLine) return { mode: "offline", disabled: false, label: "Try again", status: "You're offline — reconnect to load an ad." };
    const hasActiveTimer = Number(remainingMs) > 0;
    const readyLabel = hasActiveTimer ? "Add 5 more minutes (+5m)" : REWARD_BTN_LABEL;
    if (st.native) {
      if (st.rewardedReady) return { mode: "ready", disabled: false, label: readyLabel, status: "" };
      if (st.rewardedLoading) return { mode: "loading", disabled: true, label: "Loading ad…", status: "" };
      if (st.rewardedError) return { mode: "error", disabled: false, label: "Try again", status: "Could not load an ad right now. Tap Try again." };
      return { mode: "error", disabled: false, label: "Try again", status: "No ad is ready right now. Tap Try again." };
    }
    return { mode: "ready", disabled: false, label: readyLabel, status: "" };
  }

  const recipeAccessApi = window.RecipeAccess || null;
  let recipeAccessState = recipeAccessApi
    ? (() => {
        const hasExistingLists = Array.isArray(store?.lists) && store.lists.some((l) => (l.sections || []).some((s) => (s.items || []).length > 0));
        const loaded = recipeAccessApi.load();
        const initialized = recipeAccessApi.ensureFirstOpen(loaded, Date.now(), { existingUser: hasExistingLists });
        const cleared = recipeAccessApi.clearDebtOnLaunch(initialized, Date.now());
        return recipeAccessApi.save(cleared);
      })()
    : null;
  const RECIPE_SAVE_INTERVAL_MS = 10000;
  let recipeLastSavedAt = 0;
  let recipeLastTickAt = 0;
  let recipeForegroundTimer = null;
  let recipeReturnPollTimer = null;
  let recipeLeaveDialogPendingDest = "";
  let awaitingPendingLeaveInterstitial = false;
  let pendingLeaveDest = "";
  let pendingLeaveTimer = null;
  let recipesTabTimerEl = null;

  function saveRecipeAccessState(next, opts = {}) {
    const prev = recipeAccessState;
    recipeAccessState = next;
    const now = Date.now();
    const importantChange = !prev
      || Boolean(opts.force)
      || (prev.remainingMs > 0 && next.remainingMs === 0)
      || next.remainingMs > prev.remainingMs
      || prev.debtArmed !== next.debtArmed
      || prev.bankedMs !== next.bankedMs
      || prev.inRecipes !== next.inRecipes
      || prev.interstitialsToday !== next.interstitialsToday
      || prev.firstRecipeAddUsed !== next.firstRecipeAddUsed;
    if (recipeAccessApi && (importantChange || (now - recipeLastSavedAt) >= RECIPE_SAVE_INTERVAL_MS)) {
      recipeAccessState = recipeAccessApi.save(next, undefined, now);
      recipeLastSavedAt = now;
    }
    renderRecipeAccessChip();
    return recipeAccessState;
  }

  function ensureRecipesTabTimer() {
    const oldTopChip = document.getElementById("amRecipeAccessChip");
    if (oldTopChip) oldTopChip.remove();
    const recipesTabBtn = document.querySelector('#tabs button[data-view="recipes"]');
    if (!recipesTabBtn) return null;
    if (recipesTabTimerEl && recipesTabTimerEl.isConnected && recipesTabTimerEl.parentElement === recipesTabBtn) {
      return { recipesTabBtn, timerEl: recipesTabTimerEl };
    }
    recipesTabTimerEl = document.getElementById("amRecipesTabTimer");
    if (!recipesTabTimerEl) {
      recipesTabTimerEl = make("span", {
        id: "amRecipesTabTimer",
        className: "am-tab-timer",
        ariaHidden: "true",
        hidden: true,
      });
      recipesTabBtn.append(recipesTabTimerEl);
    }
    return { recipesTabBtn, timerEl: recipesTabTimerEl };
  }

  function willShowExitAdNow(st, now = Date.now()) {
    if (!recipeAccessApi || !recipeAccessState) return false;
    if (st.adFree || !RECIPES_INTERSTITIAL_ENABLED || !navigator.onLine) return false;
    if (st.native && !st.interstitialReady) return false;
    if (recipeAccessState.remainingMs > 0 || !recipeAccessState.debtArmed || recipeAccessState.shownForExpiry) return false;
    if (recipeAccessState.isFirstSession || recipeAccessState.migrationGracePending) return false;
    if (recipeAccessState.lastInterstitialAt > 0 && (now - recipeAccessState.lastInterstitialAt) < recipeAccessApi.MIN_GAP_MS) return false;
    if (recipeAccessState.lastFullScreenAdAt > 0 && (now - recipeAccessState.lastFullScreenAdAt) < recipeAccessApi.FULLSCREEN_GAP_MS) return false;
    return true;
  }

  function renderRecipeAccessChip() {
    const slot = ensureRecipesTabTimer();
    if (!slot) return;
    const { recipesTabBtn, timerEl } = slot;
    const st = readMonState();
    if (st.adFree || !recipeAccessApi || !recipeAccessState) {
      timerEl.hidden = true;
      recipesTabBtn.removeAttribute("aria-label");
      return;
    }
    const totalMs = Math.max(0, (Number(recipeAccessState.remainingMs) || 0) + (Number(recipeAccessState.bankedMs) || 0));
    const formatted = typeof recipeAccessApi.formatTimer === "function"
      ? recipeAccessApi.formatTimer(totalMs)
      : `${recipeAccessApi.formatMinutesLeft(totalMs)}:00`;
    timerEl.hidden = false;
    timerEl.classList.toggle("is-due", totalMs <= 0);
    if (timerEl.textContent !== formatted) timerEl.textContent = formatted;
    const dueNow = totalMs <= 0 && willShowExitAdNow(st);
    const nextAria = totalMs > 0
      ? `Recipes, ${formatted} ad-free remaining`
      : (dueNow ? "Recipes, 0:00 remaining, ad when leaving" : "Recipes, 0:00 remaining");
    if (recipesTabBtn.getAttribute("aria-label") !== nextAria) {
      recipesTabBtn.setAttribute("aria-label", nextAria);
    }
  }

  function tickRecipeAccessForeground(forceSave = false, opts = {}) {
    if (!recipeAccessApi || !recipeAccessState) return;
    const st = readMonState();
    const now = Date.now();
    const offerIfExpired = opts.offerIfExpired !== false;
    const elapsed = recipeLastTickAt > 0 ? (now - recipeLastTickAt) : 0;
    recipeLastTickAt = now;
    const nextState = saveRecipeAccessState(recipeAccessApi.advance(recipeAccessState, elapsed, now, {
      foreground: !document.hidden,
      adFree: st.adFree,
    }), { force: Boolean(forceSave) });

    if (currentMonTab === "lists" && supportCardEl && !supportCardEl.hidden) {
      renderSupportCard();
    }

    if (offerIfExpired && !st.adFree && currentMonTab === "recipes" && !document.hidden && navigator.onLine
        && nextState && nextState.remainingMs === 0 && nextState.bankedMs === 0
        && !activeRewardOverlay && !st.fullScreenShowing && !awaitingInRecipesRewardNative && !hasOpenBlockingDialog()) {
      preloadRewardedAd(false);
      showRewardOffer(false, "recipes");
    }
  }

  function startRecipeAccessTicker() {
    if (recipeForegroundTimer !== null) return;
    recipeLastTickAt = Date.now();
    recipeForegroundTimer = setInterval(() => tickRecipeAccessForeground(false, { offerIfExpired: true }), 1000);
  }

  function stopRecipeAccessTicker() {
    if (recipeForegroundTimer !== null) {
      clearInterval(recipeForegroundTimer);
      recipeForegroundTimer = null;
    }
    recipeLastTickAt = 0;
  }

  const recipeLeaveDialog = make("dialog", { id: "amRecipeLeaveDialog", className: "am-dialog" });
  recipeLeaveDialog.setAttribute("aria-labelledby", "amRecipeLeaveTitle");
  recipeLeaveDialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    recipeLeaveDialogPendingDest = "";
    recipeLeaveDialog.close();
  });
  document.body.append(recipeLeaveDialog);

  const firstRecipeAddDialog = make("dialog", { id: "amFirstRecipeAddDialog", className: "am-dialog" });
  firstRecipeAddDialog.setAttribute("aria-labelledby", "amFirstRecipeAddTitle");
  firstRecipeAddDialog.addEventListener("click", (e) => {
    if (e.target === firstRecipeAddDialog) firstRecipeAddDialog.close();
  });
  document.body.append(firstRecipeAddDialog);

  function openFirstRecipeAddPopup() {
    const keepBtn = btn("Keep browsing", () => firstRecipeAddDialog.close(), "list-btn");
    const seeListBtn = btn("See my list", () => {
      firstRecipeAddDialog.close();
      suppressNextTabAd = true;
      if (typeof showView === "function") showView("list");
    }, "add-btn");
    firstRecipeAddDialog.replaceChildren(
      make("h3", { id: "amFirstRecipeAddTitle", textContent: "First one's on us" }),
      make("p", {
        className: "catalog-status",
        textContent: "First one's on us — ingredients added to your list — no ad this time.",
      }),
      make("div", { className: "am-recipe-leave-actions" }, keepBtn, seeListBtn)
    );
    if (!firstRecipeAddDialog.open) firstRecipeAddDialog.showModal();
  }

  function destLabelForTab(tab) {
    if (tab === "tour") return "Shop";
    if (tab === "list") return "List";
    if (tab === "lists") return "More";
    return "Shop";
  }

  function completePendingLeave(dest) {
    if (pendingLeaveTimer) { clearTimeout(pendingLeaveTimer); pendingLeaveTimer = null; }
    awaitingPendingLeaveInterstitial = false;
    pendingLeaveDest = "";
    if (!dest) return;
    suppressNextTabAd = true;
    if (recipeAccessApi && recipeAccessState) {
      saveRecipeAccessState(recipeAccessApi.leaveRecipesState(recipeAccessState, Date.now()));
    }
    if (typeof showView === "function") showView(dest);
  }

  function openRecipeLeaveWarning(destTab) {
    const destLabel = destLabelForTab(destTab);
    recipeLeaveDialogPendingDest = destTab;
    const leaveBtn = btn("Leave Recipes", () => {
      const target = recipeLeaveDialogPendingDest || destTab;
      recipeLeaveDialogPendingDest = "";
      recipeLeaveDialog.close();
      const st = readMonState();
      if (st.adFree || !navigator.onLine || !RECIPES_INTERSTITIAL_ENABLED) {
        if (recipeAccessApi && recipeAccessState && (st.adFree || !RECIPES_INTERSTITIAL_ENABLED)) {
          saveRecipeAccessState(recipeAccessApi.forgive(recipeAccessState, st.adFree ? "ad_free" : "kill_switch_off", Date.now()), { force: true });
        }
        completePendingLeave(target);
        return;
      }
      if (st.native) {
        if (!st.interstitialReady || st.fullScreenShowing || typeof nativeMon?.showInterstitialAd !== "function") {
          completePendingLeave(target);
          return;
        }
        try {
          const started = Boolean(nativeMon.showInterstitialAd());
          if (!started) {
            completePendingLeave(target);
            return;
          }
          if (recipeAccessApi && recipeAccessState) {
            saveRecipeAccessState(recipeAccessApi.recordInterstitialShown(recipeAccessState, Date.now()), { force: true });
          }
          awaitingPendingLeaveInterstitial = true;
          pendingLeaveDest = target;
          if (pendingLeaveTimer) clearTimeout(pendingLeaveTimer);
          pendingLeaveTimer = setTimeout(() => completePendingLeave(target), 16000);
          return;
        } catch {
          completePendingLeave(target);
          return;
        }
      }
      // Web preview: record quiet period and show the web interstitial preview before navigating.
      if (recipeAccessApi && recipeAccessState) {
        saveRecipeAccessState(recipeAccessApi.recordInterstitialShown(recipeAccessState, Date.now()), { force: true });
      }
      monTimers.lastInterstitialAt = Date.now();
      saveMonTimers(monTimers);
      showWebInterstitialPreview(() => completePendingLeave(target));
    }, "list-btn");
    const stayBtn = btn("Stay browsing", () => {
      recipeLeaveDialogPendingDest = "";
      recipeLeaveDialog.close();
    }, "list-btn");
    recipeLeaveDialog.replaceChildren(
      make("h3", { id: "amRecipeLeaveTitle", textContent: `Leaving Recipes for ${destLabel}?` }),
      make("p", {
        className: "catalog-status",
        textContent: `Your list is ready. A short ad follows before going to ${destLabel}.`,
      }),
      make("div", { className: "am-recipe-leave-actions" }, leaveBtn, stayBtn)
    );
    if (!recipeLeaveDialog.open) recipeLeaveDialog.showModal();
  }

  window._amBeforeTabLeave = (fromTab, toTab, opts = {}) => {
    if (fromTab !== "recipes" || toTab === "recipes") return true;
    tickRecipeAccessForeground(false, { offerIfExpired: false });
    if (!recipeAccessApi || !recipeAccessState) return true;
    const st = readMonState();
    const preloaded = st.native ? Boolean(st.interstitialReady) : true;
    const decision = recipeAccessApi.decideLeave(recipeAccessState, {
      adFree: st.adFree,
      recipesInterstitialEnabled: RECIPES_INTERSTITIAL_ENABLED,
      online: navigator.onLine,
      preloaded,
      deliberateTabTap: Boolean(opts.deliberateTabTap),
      destination: toTab,
    }, Date.now());
    if (!decision.show) {
      if (decision.forgive) {
        saveRecipeAccessState(recipeAccessApi.forgive(recipeAccessState, decision.reason, Date.now()));
      }
      return true;
    }
    openRecipeLeaveWarning(toTab);
    return false;
  };

  function showRewardOffer(force = false, targetTab = currentMonTab) {
    const st = readMonState();
    const now = Date.now();
    if (st.adFree) return false;
    if (!force && targetTab !== "recipes") return false;
    if (document.hidden || !navigator.onLine) return false;
    if (st.fullScreenShowing || activeRewardOverlay || hasOpenBlockingDialog()) return false;
    if (!force && recipeAccessApi && recipeAccessState && !recipeAccessApi.shouldOfferRewarded(recipeAccessState, now, { adFree: st.adFree, online: navigator.onLine })) {
      return false;
    }

    preloadRewardedAd(force);
    rewardOfferForTab = String(targetTab || "recipes");
    const statusEl = make("p", { className: "am-pro-status" });
    const watchBtn = make("button", { type: "button", className: "am-interstitial-btn" });
    const declineBtn = make("button", {
      type: "button",
      className: "am-interstitial-skip",
      textContent: "Cancel",
      onclick: () => {
        if (recipeAccessApi && recipeAccessState && !force) {
          saveRecipeAccessState(recipeAccessApi.markRewardedDeclined(recipeAccessState, Date.now()));
        }
        skipRewardOffer();
      },
    });

    const syncModalBtn = () => {
      const latest = readMonState();
      const ui = getRewardedUiState(latest);
      watchBtn.disabled = ui.disabled;
      watchBtn.textContent = ui.mode === "ready" ? "Watch ad" : ui.label;
      watchBtn.setAttribute("aria-label", ui.mode === "ready" ? REWARD_BTN_LABEL : ui.label);
      statusEl.textContent = ui.status;
    };

    watchBtn.onclick = () => {
      const latest = readMonState();
      const ui = getRewardedUiState(latest);
      if (ui.mode === "error" || ui.mode === "offline") {
        preloadRewardedAd(true);
        syncModalBtn();
        return;
      }
      if (latest.native) {
        if (!latest.rewardedReady) {
          preloadRewardedAd(true);
          syncModalBtn();
          return;
        }
        startRewardAdNow();
        return;
      }
      startRewardAdNow();
    };

    const modalTitle = pendingEnterRecipesAfterReward
      ? "Unlock 5 minutes in Recipes"
      : "Want 5 more ad-free minutes?";
    const modalDesc = (pendingEnterRecipesAfterReward
      ? "Watch a short ad to unlock 5 ad-free minutes in Recipes."
      : "Watch a short ad for 5 more ad-free minutes in Recipes.")
      + " The timer keeps running when you leave the app.";

    const overlay = make("div", {
      className: "am-interstitial-overlay am-reward-overlay",
      role: "dialog",
      ariaModal: "true",
      ariaLabel: "Watch an ad for 5 ad-free minutes in Recipes",
    },
      make("div", { className: "am-interstitial-card" },
        make("button", {
          type: "button",
          className: "am-popup-close",
          ariaLabel: "Cancel",
          textContent: "✕",
          onclick: () => declineBtn.click(),
        }),
        make("h3", { className: "am-interstitial-title", textContent: modalTitle }),
        make("p", {
          className: "am-interstitial-desc",
          textContent: modalDesc,
        }),
        statusEl,
        make("div", { className: "am-interstitial-actions" }, watchBtn, declineBtn)
      )
    );
    activeRewardOverlay = overlay;
    document.body.append(overlay);
    syncModalBtn();
    if (recipeReturnPollTimer !== null) clearInterval(recipeReturnPollTimer);
    recipeReturnPollTimer = setInterval(() => {
      if (!activeRewardOverlay) {
        clearInterval(recipeReturnPollTimer);
        recipeReturnPollTimer = null;
        return;
      }
      syncModalBtn();
    }, 1000);
    syncAdBanner();
    return true;
  }

  function startRewardAdNow() {
    const enterRecipesOnReward = pendingEnterRecipesAfterReward || (rewardOfferForTab === "recipes" && currentMonTab !== "recipes");
    const lockedInRecipes = currentMonTab === "recipes" && !hasRecipeAccessWindow();
    cancelRewardOffer();
    monTimers.lastRewardOfferAt = Date.now();
    saveMonTimers(monTimers);
    const st = readMonState();
    if (st.adFree || document.hidden || !navigator.onLine) return;
    if (nativeMon && typeof nativeMon.showRewardedAd === "function") {
      awaitingEnterRecipesNative = Boolean(enterRecipesOnReward);
      awaitingInRecipesRewardNative = Boolean(lockedInRecipes);
      awaitingRecipesWindowRewardNative = true;
      try {
        const started = Boolean(nativeMon.showRewardedAd());
        if (!started) {
          awaitingRecipesWindowRewardNative = false;
          awaitingEnterRecipesNative = false;
          awaitingInRecipesRewardNative = false;
          preloadRewardedAd(true);
          localMonStatus = st.rewardedError
            ? "Could not load an ad right now. Tap Try again."
            : "Loading ad…";
          renderAdFreeCard();
          if (lockedInRecipes) goBackFromLockedRecipes();
        }
      } catch {
        awaitingRecipesWindowRewardNative = false;
        awaitingEnterRecipesNative = false;
        awaitingInRecipesRewardNative = false;
        if (lockedInRecipes) goBackFromLockedRecipes();
      }
      return;
    }
    // Web preview simulation (no AdMob in browser): grant +5 min Recipes window.
    monTimers.rewardedAdEarned = true;
    monTimers.rewardFreeUntil = Date.now() + REWARD_FREE_MS;
    saveMonTimers(monTimers);
    if (recipeAccessApi && recipeAccessState) {
      const next = recipeAccessApi.grant(recipeAccessState, REWARD_FREE_MS, Date.now());
      saveRecipeAccessState(recipeAccessApi.recordFullScreenAd(next, Date.now()));
    }
    localMonStatus = "Preview: added 5 ad-free minutes in Recipes.";
    renderAdFreeCard();
    renderSupportCard();
    if (enterRecipesOnReward && currentMonTab !== "recipes" && typeof showView === "function") {
      showView("recipes");
    }
  }

  function tickRewardScheduler() {
    // Rewarded interstitial now triggers on pressing Recipes or More/Settings until earned.
  }

  function startRewardScheduler() {
    // Kept as a no-op so no unrequested background timer interrupts other tabs.
  }

  function stopRewardScheduler() {
    if (rewardSchedulerTimer !== null) {
      clearInterval(rewardSchedulerTimer);
      rewardSchedulerTimer = null;
    }
  }

  const proStatusEl = make("p", { className: "am-pro-status", "aria-live": "polite" });
  const proNoteEl = make("p", { className: "am-pro-note" });
  const proDisclosureEl = make("p", {
    className: "am-pro-note",
    style: "font-size:.78rem;opacity:.88;margin-top:.15rem",
  });
  const proErrorsEl = make("p", { className: "am-pro-errors" });
  const proSubBtn = make("button", { type: "button", className: "add-btn" });
  const proManageSubBtn = make("button", { type: "button", className: "list-btn", textContent: "Manage subscription", hidden: true });
  const proRestoreBtn = make("button", { type: "button", className: "list-btn", textContent: "Restore subscription" });
  const proPreviewAdBtn = make("button", { type: "button", className: "list-btn", textContent: "Test interstitial" });
  const proPreviewRewardBtn = make("button", { type: "button", className: "list-btn", textContent: "Test reward offer" });
  let prevSubActive = false;
  const privacyPolicyDialog = make("dialog", { id: "amPrivacyPolicyDialog", className: "am-dialog" });
  privacyPolicyDialog.setAttribute("aria-labelledby", "amPrivacyPolicyTitle");
  document.body.append(privacyPolicyDialog);

  function openLegalDocDialog(title, localSrc, publicUrl) {
    const hasPublicUrl = /^https:\/\//i.test(publicUrl);
    const frame = make("iframe", {
      src: localSrc,
      title: `AisleAgent ${title}`,
      style: "width:100%;height:min(62vh,460px);border:1px solid var(--line);border-radius:12px;background:var(--card);",
    });
    privacyPolicyDialog.replaceChildren(
      make("h3", { id: "amPrivacyPolicyTitle", textContent: title }),
      frame,
      make("div", { className: "am-actions", style: "margin-top:.65rem" },
        ...(hasPublicUrl
          ? [make("a", {
              href: publicUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "list-btn",
              textContent: "Open in browser",
              style: "text-decoration:none",
            })]
          : []),
        make("span", { className: "spacer" }),
        btn("Close", () => privacyPolicyDialog.close(), "add-btn")
      )
    );
    privacyPolicyDialog.showModal();
  }

  function openPrivacyPolicyDialog() {
    openLegalDocDialog("Privacy policy", "privacy-policy.html", String(monetizationCfg.privacyPolicyUrl || "").trim());
  }

  function openTermsDialog() {
    openLegalDocDialog("Terms of service", "terms-of-service.html", String(monetizationCfg.termsOfServiceUrl || "").trim());
  }

  const proPrivacyBtn = make("button", { type: "button", className: "am-pro-privacy", textContent: "Privacy & ad choices", hidden: true });
  const proPolicyLink = make("a", {
    href: /^https:\/\//i.test(String(monetizationCfg.privacyPolicyUrl || "").trim())
      ? String(monetizationCfg.privacyPolicyUrl).trim()
      : "privacy-policy.html",
    className: "am-pro-privacy",
    textContent: "Privacy policy",
    style: "text-decoration:underline",
    onclick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openPrivacyPolicyDialog();
    },
  });
  const proTermsLink = make("a", {
    href: /^https:\/\//i.test(String(monetizationCfg.termsOfServiceUrl || "").trim())
      ? String(monetizationCfg.termsOfServiceUrl).trim()
      : "terms-of-service.html",
    className: "am-pro-privacy",
    textContent: "Terms of service",
    style: "text-decoration:underline",
    onclick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openTermsDialog();
    },
  });
  const proActionsEl = make("div", { className: "am-pro-actions" }, proSubBtn, proManageSubBtn, proRestoreBtn, proPreviewAdBtn, proPreviewRewardBtn);
  const proPanel = make("div", { className: "am-pro-panel" }, proStatusEl, proNoteEl, proActionsEl, proDisclosureEl, proErrorsEl, make("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem" }, proPrivacyBtn, proPolicyLink, proTermsLink));
  const adFreeDetails = makeSettingCard(
    "amAdFreeDetails",
    "Go ad-free",
    `${FALLBACK_SUB_PRICE_LABEL}/month · cancel anytime`,
    proPanel
  );
  adFreeDetails.addEventListener("toggle", () => {
    if (adFreeDetails.open) {
      window.AisleAnalytics?.track?.("paywall_seen");
    }
  });

  proPreviewAdBtn.addEventListener("click", () => {
    triggerInterstitial(true);
  });

  proPreviewRewardBtn.addEventListener("click", () => {
    showRewardOffer(true);
  });

  proSubBtn.addEventListener("click", () => {
    const st = readMonState();
    if (st.subscriptionActive) return;
    if (nativeMon && typeof nativeMon.purchaseAdFreeSubscription === "function") {
      localMonStatus = "";
      try { nativeMon.purchaseAdFreeSubscription(); } catch { localMonStatus = "Could not open Google Play right now."; renderAdFreeCard(); }
      return;
    }
    const checkoutUrl = String(monetizationCfg.webCheckoutUrl || "").trim();
    if (checkoutUrl && /^https:\/\//i.test(checkoutUrl)) {
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setWebAdFreeSimulated(true);
    localMonStatus = "";
    renderAdFreeCard();
    renderSupportCard();
    renderRecipeAccessChip();
    syncAdBanner();
    toast(`Preview: Ad-free active (${st.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL}/month). All ads removed.`);
  });

  proManageSubBtn.addEventListener("click", () => {
    if (nativeMon && typeof nativeMon.openManageSubscription === "function") {
      try { nativeMon.openManageSubscription(); } catch { localMonStatus = "Open Google Play > Subscriptions to manage your plan."; renderAdFreeCard(); }
      return;
    }
    if (isWebAdFreeSimulated()) {
      setWebAdFreeSimulated(false);
      localMonStatus = "Preview subscription cancelled. Ads re-enabled.";
      renderAdFreeCard();
      renderSupportCard();
      renderRecipeAccessChip();
      syncAdBanner();
      toast("Preview subscription cancelled. Ads re-enabled.");
      return;
    }
    window.open("https://play.google.com/store/account/subscriptions", "_blank", "noopener,noreferrer");
  });

  proRestoreBtn.addEventListener("click", () => {
    if (proRestoreBtn.disabled) return;
    if (nativeMon && typeof nativeMon.restorePurchases === "function") {
      localMonStatus = "Restoring…";
      proRestoreBtn.disabled = true;
      proRestoreBtn.textContent = "Restoring…";
      renderAdFreeCard();
      try {
        nativeMon.restorePurchases();
      } catch {
        localMonStatus = "Couldn't check just now — check your connection and try again.";
        proRestoreBtn.disabled = false;
        proRestoreBtn.textContent = "Restore subscription";
        renderAdFreeCard();
      }
      return;
    }
    if (isWebAdFreeSimulated()) {
      localMonStatus = "Ad-free monthly subscription active.";
      renderAdFreeCard();
      toast("Ad-free monthly subscription active.");
      return;
    }
    localMonStatus = "Restore purchase works in the Android app via Google Play.";
    renderAdFreeCard();
  });

  proPrivacyBtn.addEventListener("click", () => {
    if (nativeMon && typeof nativeMon.showPrivacyOptions === "function") {
      try { nativeMon.showPrivacyOptions(); } catch {}
    }
  });

  function renderAdFreeCard() {
    const st = readMonState();
    const subPrice = st.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL;
    if (st.subscriptionActive && !prevSubActive) {
      if (st.native) window.AisleAnalytics?.track?.("subscription_started");
      if (typeof pendingPurchaseUnlock === "function") {
        const cb = pendingPurchaseUnlock;
        pendingPurchaseUnlock = null;
        setTimeout(() => cb(), 0);
      }
    }
    prevSubActive = Boolean(st.subscriptionActive);

    if (st.subscriptionActive) {
      stopRewardScheduler();
      closeAllAdOverlays();
      const renewText = st.subscriptionAutoRenewing ? "auto-renews monthly" : "cancelled (ends at period end)";
      adFreeDetails._setSub?.(`Monthly active · ${subPrice}/month (${renewText})`);
      proStatusEl.className = "am-pro-status active";
      proStatusEl.textContent = st.statusMessage || localMonStatus || `Ad-free monthly plan active (${subPrice}/month, ${renewText}).`;
      proNoteEl.textContent = "Banner, interstitial, and rewarded ads are disabled while your monthly subscription is active.";
      proDisclosureEl.textContent = st.native
        ? "Manage or cancel anytime in Google Play → Subscriptions. Your subscription is tied to your Google Play account, not your AisleAgent sign-in."
        : "Preview mode: Monthly subscription simulated active. All ads and feature gates removed.";
      proDisclosureEl.hidden = false;
      proErrorsEl.textContent = "";
      proActionsEl.hidden = false;
      proSubBtn.hidden = true;
      proManageSubBtn.hidden = false;
      proManageSubBtn.textContent = st.native ? "Manage subscription" : "Cancel subscription (reset)";
      proRestoreBtn.disabled = Boolean(st.native && st.billingBusy);
      proPreviewAdBtn.hidden = true;
      proPreviewRewardBtn.hidden = true;
    } else {
      startRewardScheduler();
      adFreeDetails._setSub?.(`${subPrice}/month · cancel anytime`);
      const tabUnlocked = isRewardFreeActive(st);
      const minsLeft = tabUnlocked
        ? Math.max(1, Math.ceil((effectiveRewardFreeUntil(st) - Date.now()) / 60000))
        : 0;
      const rewardMsg = tabUnlocked
        ? `Recipes ad-free window active for ${minsLeft} min more.`
        : "";
      const msg = st.statusMessage || localMonStatus || rewardMsg;
      proStatusEl.className = tabUnlocked && !st.statusMessage && !localMonStatus ? "am-pro-status active" : "am-pro-status";
      proStatusEl.textContent = msg;
      proNoteEl.textContent = st.native
        ? `Remove all banners and pop-ups for ${subPrice}/month. Ads never show while walking the aisles.${st.isTestAds ? " Test ads active." : ""}`
        : `Remove all banners and pop-ups. Available in the Android app via Google Play for ${subPrice}/month (cancel anytime). Ads never show while walking the aisles.`;
      proDisclosureEl.textContent = `Monthly subscription (${subPrice}/month) auto-renews each month through Google Play until cancelled. Cancel anytime in Google Play → Subscriptions. Works with or without signing in.`;
      proDisclosureEl.hidden = false;
      proActionsEl.hidden = false;
      proSubBtn.hidden = false;
      proSubBtn.disabled = Boolean(st.native && st.billingBusy);
      proSubBtn.textContent = st.native && st.billingBusy ? "Opening Google Play…" : `Subscribe · ${subPrice}/month`;
      proManageSubBtn.hidden = true;
      proRestoreBtn.disabled = Boolean(st.native && st.billingBusy);
      proPreviewAdBtn.hidden = Boolean(st.native && !st.isTestAds);
      proPreviewRewardBtn.hidden = Boolean(st.native && !st.isTestAds);
      proErrorsEl.textContent = "";
    }
    proPrivacyBtn.hidden = !(st.native && st.privacyOptionsRequired);
    syncAdBanner();
    const wasFullScreen = prevFullScreenShowing;
    prevFullScreenShowing = Boolean(st.fullScreenShowing);
    // Grant +5 min Recipes time strictly when a Recipes window reward was requested
    // (Feature rewards like "What's for dinner?" or "Plan 5 dinners" do NOT alter the 5-min timer).
    if (st.native && st.rewardEarnCount > lastRewardEarnCountSeen) {
      const gained = st.rewardEarnCount - lastRewardEarnCountSeen;
      lastRewardEarnCountSeen = st.rewardEarnCount;
      if (recipeAccessApi && recipeAccessState) {
        saveRecipeAccessState(recipeAccessApi.recordFullScreenAd(recipeAccessState, Date.now()));
      }
      if (awaitingRecipesWindowRewardNative) {
        awaitingRecipesWindowRewardNative = false;
        const shouldEnterRecipes = awaitingEnterRecipesNative;
        awaitingEnterRecipesNative = false;
        awaitingInRecipesRewardNative = false;
        if (recipeAccessApi && recipeAccessState) {
          let next = recipeAccessState;
          for (let i = 0; i < gained; i += 1) {
            next = recipeAccessApi.grant(next, REWARD_FREE_MS, Date.now());
          }
          saveRecipeAccessState(next);
        }
        if (shouldEnterRecipes && currentMonTab !== "recipes" && typeof showView === "function") {
          showView("recipes");
        }
      }
    } else if (wasFullScreen && !st.fullScreenShowing) {
      awaitingRecipesWindowRewardNative = false;
      awaitingEnterRecipesNative = false;
      if (awaitingInRecipesRewardNative) {
        awaitingInRecipesRewardNative = false;
        if (currentMonTab === "recipes" && !hasRecipeAccessWindow(st) && !st.adFree) {
          goBackFromLockedRecipes();
        }
      }
    }
    if (awaitingPendingLeaveInterstitial && wasFullScreen && !st.fullScreenShowing) {
      completePendingLeave(pendingLeaveDest);
    }
    if (awaitingDinnerPlanReward) {
      if (st.adFree || st.rewardEarnCount > pendingDinnerPlanStartEarnCount) {
        const cb = pendingDinnerPlanUnlock;
        awaitingDinnerPlanReward = false;
        pendingDinnerPlanUnlock = null;
        if (typeof cb === "function") cb();
      } else if (wasFullScreen && !st.fullScreenShowing) {
        awaitingDinnerPlanReward = false;
        pendingDinnerPlanUnlock = null;
        if (st.rewardedError) {
          toast("No advert available right now — please try again shortly.");
        } else {
          toast("Advert not finished — dinners not planned.");
        }
      }
    }
    if (awaitingTeaReward) {
      if (st.adFree || st.rewardEarnCount > pendingTeaStartEarnCount) {
        const cb = pendingTeaUnlock;
        awaitingTeaReward = false;
        pendingTeaUnlock = null;
        if (typeof cb === "function") cb();
      } else if (wasFullScreen && !st.fullScreenShowing) {
        awaitingTeaReward = false;
        pendingTeaUnlock = null;
        if (st.rewardedError) {
          if (!tryGrantTeaNoFillOnce()) {
            toast("No advert available right now — please try again shortly.");
          }
        } else {
          toast("Advert not finished — no suggestions added.");
        }
      }
    }
    renderSupportCard();
    renderRecipeAccessChip();
  }

  const guideReplayBody = make("div", { className: "am-pro-panel" },
    make("p", {
      className: "am-pro-note",
      textContent: "Take the quick 3-step walkthrough to see how to plan meals, shop the list, and cook when you get home.",
    }),
    make("div", { className: "am-pro-actions" },
      btn("Open how-to guide", () => openOnboardingGuide(0), "list-btn")
    )
  );
  const guideDetails = makeSettingCard(
    "amGuideDetails",
    "How-to guide",
    "Quick 3-step walkthrough of plan, shop, and cook",
    guideReplayBody
  );

  const scanSharingToggle = make("input", {
    type: "checkbox",
    id: "amScanSharingToggle",
    checked: isAnalyticsConsentGranted(),
  });
  const scanSharingBody = make("div", { className: "am-pro-panel" },
    make("label", {
      htmlFor: "amScanSharingToggle",
      style: "display:flex;align-items:flex-start;gap:.6rem;cursor:pointer;font-size:.9rem;color:var(--ink);",
    },
      scanSharingToggle,
      make("span", { textContent: "Help improve AisleAgent by sharing anonymous product scans" })
    ),
    make("p", {
      className: "am-pro-note",
      textContent: "When enabled (and signed in), scanned product names, barcodes, and optional actual till totals may be logged anonymously — never your name, email, account ID, or shopping list. Turn off anytime to stop immediately.",
    })
  );
  const scanSharingDetails = makeSettingCard(
    "amScanSharingDetails",
    "Anonymous data sharing",
    isAnalyticsConsentGranted() ? "On · no personal details shared" : "Off · nothing shared",
    scanSharingBody
  );
  scanSharingToggle.addEventListener("change", () => {
    const on = Boolean(scanSharingToggle.checked);
    if (window.AisleHouseholdSync?.setScanSharingPref) {
      window.AisleHouseholdSync.setScanSharingPref(on);
    } else {
      try { localStorage.setItem("aislemate-scan-sharing-v1", on ? "1" : "0"); } catch {}
    }
    scanSharingDetails._setSub?.(on ? "On · no personal details shared" : "Off · nothing shared");
  });
  window.addEventListener("aislemate-scan-sharing-changed", (ev) => {
    const on = typeof ev?.detail?.enabled === "boolean" ? ev.detail.enabled : isAnalyticsConsentGranted();
    scanSharingToggle.checked = on;
    scanSharingDetails._setSub?.(on ? "On · no personal details shared" : "Off · nothing shared");
    const gateCb = document.getElementById("amAuthGateScanSharing");
    if (gateCb && gateCb.checked !== on) gateCb.checked = on;
    const guideCb = document.getElementById("amOnboardingScanSharing");
    if (guideCb && guideCb.checked !== on) guideCb.checked = on;
  });

  // ---------- WEEKLY TEA REMINDERS (Android local notifications) ----------
  const weeklyApi = window.WeeklyNudges;
  const weeklyNative = weeklyApi?.nativeSchedulerAvailable?.(window.NativeNotify);
  let weeklyPrefs = weeklyApi ? weeklyApi.readPrefs() : null;
  const weeklyRemindersBody = make("div", { className: "am-voice-panel", id: "amWeeklyRemindersPanel" });
  const weeklyRemindersDetails = makeSettingCard(
    "amWeeklyRemindersDetails",
    "Weekly reminders",
    weeklyNative ? "Sunday plan · Friday cook" : "Android app only",
    weeklyRemindersBody
  );

  function weeklyNotifyPermission() {
    if (window.NativeNotify && typeof window.NativeNotify.getPermission === "function") {
      try { return String(window.NativeNotify.getPermission() || "default"); } catch { return "default"; }
    }
    if (typeof Notification !== "undefined") return String(Notification.permission || "default");
    return "unsupported";
  }

  function persistWeeklyPrefs(next) {
    weeklyPrefs = weeklyApi.writePrefs(next);
    return weeklyPrefs;
  }

  function syncWeeklyNativeSchedule() {
    if (!weeklyApi || !weeklyNative) return;
    const perm = weeklyNotifyPermission();
    if (weeklyApi.shouldAutoEnable(perm)) {
      persistWeeklyPrefs(weeklyApi.applyPermissionGrant(weeklyPrefs));
    }
    try {
      window.NativeNotify.scheduleWeeklyNudges(JSON.stringify(weeklyApi.schedulePayload(weeklyPrefs)));
    } catch {}
  }

  function weeklySummaryText() {
    if (!weeklyNative) return "Android app only";
    if (!weeklyPrefs) return "Sunday plan · Friday cook";
    const bits = [];
    if (weeklyPrefs.plan.enabled) bits.push(weeklyApi.formatNudgeWhen(weeklyPrefs.plan));
    if (weeklyPrefs.cook.enabled) bits.push(weeklyApi.formatNudgeWhen(weeklyPrefs.cook));
    return bits.length ? bits.join(" · ") : "Off";
  }

  function renderWeeklyRemindersPanel() {
    if (!weeklyRemindersBody) return;
    weeklyRemindersDetails._setSub?.(weeklySummaryText());
    if (!weeklyApi) {
      weeklyRemindersBody.replaceChildren(make("p", { className: "am-nudge-note", textContent: "Weekly reminders are unavailable." }));
      return;
    }
    if (!weeklyNative) {
      weeklyRemindersBody.replaceChildren(
        make("p", {
          className: "am-nudge-note",
          textContent: "Weekly reminders run in the Android app, using this device’s clock. They stay off in the browser.",
        })
      );
      return;
    }
    const perm = weeklyNotifyPermission();
    const makeNudgeBlock = (kind, title, blurb) => {
      const nudge = weeklyPrefs[kind];
      const toggle = make("button", {
        type: "button",
        className: `am-voice-switch${nudge.enabled ? " on" : ""}`,
        role: "switch",
        ariaLabel: `Toggle ${title}`,
        onclick: () => {
          const nextOn = !weeklyPrefs[kind].enabled;
          persistWeeklyPrefs(weeklyApi.setNudgeEnabled(weeklyPrefs, kind, nextOn));
          if (nextOn && weeklyNotifyPermission() !== "granted") {
            try { window.NativeNotify.requestPermission(); } catch {}
          }
          syncWeeklyNativeSchedule();
          renderWeeklyRemindersPanel();
        },
      });
      toggle.setAttribute("aria-checked", String(nudge.enabled));
      const day = make("select", { ariaLabel: `${title} day` });
      weeklyApi.WEEKDAY_LABELS.forEach((label, idx) => {
        const opt = make("option", { value: String(idx), textContent: label });
        if (idx === nudge.weekday) opt.selected = true;
        day.append(opt);
      });
      const time = make("input", {
        type: "time",
        value: `${String(nudge.hour).padStart(2, "0")}:${String(nudge.minute).padStart(2, "0")}`,
        ariaLabel: `${title} time`,
      });
      const applyWhen = () => {
        const [hh, mm] = String(time.value || "10:00").split(":");
        persistWeeklyPrefs(weeklyApi.setNudgeSchedule(weeklyPrefs, kind, {
          weekday: Number(day.value),
          hour: Number(hh),
          minute: Number(mm),
        }));
        syncWeeklyNativeSchedule();
        weeklyRemindersDetails._setSub?.(weeklySummaryText());
      };
      day.addEventListener("change", applyWhen);
      time.addEventListener("change", applyWhen);
      return make("div", { className: "am-nudge-block" },
        make("div", { className: "am-nudge-row" },
          make("div", { className: "am-voice-head-copy" },
            make("strong", { textContent: title }),
            make("small", { textContent: blurb })
          ),
          toggle
        ),
        make("div", { className: "am-nudge-fields" },
          make("label", {}, "Day", day),
          make("label", {}, "Time", time)
        )
      );
    };
    weeklyRemindersBody.replaceChildren(
      makeNudgeBlock("plan", "Plan the weekly shop", "Asks what’s for dinner before the big shop."),
      makeNudgeBlock("cook", "Skip the takeaway this week", "A midweek nudge to cook from the last shop."),
      make("p", {
        className: "am-nudge-note",
        textContent: perm === "granted"
          ? "Uses this phone’s local time, including clock changes. Mute Weekly reminders in Android settings if you only want household alerts."
          : "Turn on notifications to receive these reminders. You can change the day and time here.",
      })
    );
  }

  const notifyPromptDialog = make("dialog", { id: "amNotifyPromptDialog", className: "am-dialog" });
  notifyPromptDialog.setAttribute("aria-labelledby", "amNotifyPromptTitle");
  document.body.append(notifyPromptDialog);

  function closeNotifyPrompt(markPrompted) {
    if (markPrompted && weeklyApi) persistWeeklyPrefs(weeklyApi.markPermissionPrompted(weeklyPrefs));
    if (notifyPromptDialog.open) notifyPromptDialog.close();
  }

  function maybeAskNotifyAfterFirstShop() {
    if (!weeklyApi || !weeklyNative) return;
    if ((store.history || []).length && !weeklyPrefs.firstShopDone) {
      persistWeeklyPrefs(weeklyApi.markFirstShopDone(weeklyPrefs));
    }
    const perm = weeklyNotifyPermission();
    if (weeklyApi.shouldAutoEnable(perm)) {
      persistWeeklyPrefs(weeklyApi.applyPermissionGrant(weeklyPrefs));
      persistWeeklyPrefs(weeklyApi.markPermissionPrompted(weeklyPrefs));
      syncWeeklyNativeSchedule();
      renderWeeklyRemindersPanel();
      return;
    }
    if (!weeklyApi.shouldAskPermissionPrompt({
      nativeSupported: weeklyNative,
      firstShopDone: weeklyPrefs.firstShopDone,
      permission: perm,
      permissionPrompted: weeklyPrefs.permissionPrompted,
    })) return;
    if (hasOpenBlockingDialog()) {
      setTimeout(maybeAskNotifyAfterFirstShop, 600);
      return;
    }
    notifyPromptDialog.replaceChildren(
      make("h3", { id: "amNotifyPromptTitle", textContent: "Turn on notifications" }),
      make("p", {
        className: "catalog-note",
        textContent: "AisleAgent can send weekly dinner reminders and household list updates. You can change or turn these off in Settings.",
      }),
      make("div", { className: "am-nudge-actions" },
        btn("Turn on notifications", () => {
          persistWeeklyPrefs(weeklyApi.markPermissionPrompted(weeklyPrefs));
          try { window.NativeNotify.requestPermission(); } catch {}
          notifyPromptDialog.close();
        }, "add-btn primary"),
        btn("Not now", () => closeNotifyPrompt(true), "list-btn")
      )
    );
    notifyPromptDialog.showModal();
  }

  window._amOnFirstShopFinished = () => {
    if (!weeklyApi) return;
    persistWeeklyPrefs(weeklyApi.markFirstShopDone(weeklyPrefs));
    setTimeout(maybeAskNotifyAfterFirstShop, 280);
  };

  function openRecipeSubtab(tab) {
    if (typeof window._amSwitchRecipeSubtab === "function") {
      window._amSwitchRecipeSubtab(tab);
      return;
    }
    document.querySelector(`.am-recipe-subtabs [data-sub="${tab}"]`)?.click();
  }

  function runWeeklyNudge(action) {
    const clean = String(action || "").trim().toLowerCase();
    if (clean === "plan") {
      if (typeof showView === "function") showView("recipes");
      setTimeout(() => openRecipeSubtab("planner"), 80);
      return;
    }
    if (clean === "cook") {
      if (typeof showView === "function") showView("recipes");
      setTimeout(() => {
        openRecipeSubtab("browse");
        const hint = weeklyApi?.lastShopSearchHint?.(store.history, window.ShoppingCore?.normalizeName);
        const input = document.getElementById("mealSearch");
        if (hint && input) {
          input.value = hint;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }, 80);
    }
  }

  renderWeeklyRemindersPanel();
  weeklyRemindersDetails.addEventListener("toggle", () => {
    if (weeklyRemindersDetails.open) renderWeeklyRemindersPanel();
  });
  if (weeklyNative) syncWeeklyNativeSchedule();
  setTimeout(maybeAskNotifyAfterFirstShop, 420);

  window.addEventListener("aislemate-notify-permission", () => {
    if (!weeklyApi) return;
    const perm = weeklyNotifyPermission();
    if (weeklyApi.shouldAutoEnable(perm)) {
      persistWeeklyPrefs(weeklyApi.applyPermissionGrant(weeklyPrefs));
      persistWeeklyPrefs(weeklyApi.markPermissionPrompted(weeklyPrefs));
      syncWeeklyNativeSchedule();
    } else if (weeklyPrefs.firstShopDone) {
      persistWeeklyPrefs(weeklyApi.markPermissionPrompted(weeklyPrefs));
    }
    renderWeeklyRemindersPanel();
  });
  window.addEventListener("aislemate-nudge", (e) => {
    runWeeklyNudge(e?.detail?.action);
  });
  if (window.__amPendingNudge) {
    const pendingNudge = window.__amPendingNudge;
    window.__amPendingNudge = "";
    setTimeout(() => runWeeklyNudge(pendingNudge), 260);
  }

  // Assemble More tab in the requested order: Your lists first, List templates next, Ad-free at the bottom!
  const orderedMore = [
    listsDetails,
    templatesDetails,
    storeDetails,
    voiceDetails,
    prefDetailsEl,
    dietDetailsEl,
    celebrationsDetails,
    accessibilityDetails,
    weeklyRemindersDetails,
    guideDetails,
    scanSharingDetails,
    (() => {
      const soundsOn = prefOnSafe("aislemate-scanner-sounds-v1");
      const awakeOn = prefOnSafe("aislemate-keep-awake-v1");
      const body = make("div", { className: "am-pro-panel" });
      const addToggle = (label, key, sub) => {
        const input = make("input", { type: "checkbox", checked: prefOnSafe(key) });
        const row = make("label", { style: "display:flex;align-items:center;gap:.6rem;min-height:48px;cursor:pointer" }, input, make("span", { textContent: label }));
        input.addEventListener("change", () => {
          try { localStorage.setItem(key, input.checked ? "1" : "0"); } catch {}
        });
        body.append(row);
        if (sub) body.append(make("p", { className: "am-pro-note", textContent: sub }));
      };
      function prefOnSafe(key) { try { return localStorage.getItem(key) !== "0"; } catch { return true; } }
      addToggle("Scanner sounds", "aislemate-scanner-sounds-v1");
      body.append(btn("Test beep", () => {
        window._amPlayScanSound?.("success", true);
        setTimeout(() => window._amPlayScanSound?.("new", true), 500);
        setTimeout(() => window._amPlayScanSound?.("alert", true), 1200);
      }, "list-btn"));
      addToggle("Keep screen awake while shopping", "aislemate-keep-awake-v1");
      return makeSettingCard("amAppChoiceDetails", "App choices", "Sounds and screen", body);
    })(),
    backupWrap,
    adFreeDetails,
  ].filter(Boolean);
  viewLists.prepend(...orderedMore.filter((el) => el !== backupWrap && el !== adFreeDetails));
  if (backupWrap) viewLists.append(backupWrap);
  viewLists.append(adFreeDetails);
  const cloudCardEl = document.getElementById("amCloudSyncCard");
  if (cloudCardEl) viewLists.prepend(cloudCardEl);

  async function openCreditsDialog() {
    try {
      await window.ensureRecipeCatalog();
    } catch (error) {
      console.warn("Could not load recipe credits", error);
      toast("Could not load recipe credits. Please try again.");
      return;
    }
    const dialog = make("dialog", { id: "amCreditsDialog", className: "am-dialog am-credits-dialog" });
    dialog.setAttribute("aria-labelledby", "amCreditsTitle");
    const catalog = window.RECIPE_CATALOG?.recipes || [];
    const grouped = new Map();
    catalog.forEach((recipe) => {
      const attr = recipe.imageAttribution;
      if (!attr) return;
      const key = `${attr.source || "Unknown"} · ${attr.license || "Licence not listed"}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(recipe);
    });
    const sections = [];
    for (const [key, recipes] of grouped) {
      const rows = recipes.map((recipe) => {
        const attr = recipe.imageAttribution || {};
        const credit = String(attr.credit || attr.source || "Unknown source");
        const pageUrl = String(attr.url || "");
        const line = make("li");
        line.append(document.createTextNode(`${recipe.name} — ${credit}`));
        if (/^https?:\/\//.test(pageUrl)) {
          line.append(document.createTextNode(" · "), make("a", {
            href: pageUrl,
            target: "_blank",
            rel: "noopener noreferrer",
            textContent: "Source",
          }));
        }
        return line;
      });
      sections.push(
        make("section", { style: "margin-bottom:.9rem" },
          make("h4", { textContent: `${key} (${rows.length})` }),
          make("ul", { style: "margin:.35rem 0 0;padding-left:1.1rem" }, ...rows)
        )
      );
    }
    if (!sections.length) {
      sections.push(make("p", { textContent: "No attribution records are bundled for recipes." }));
    }
    dialog.replaceChildren(
      make("h3", { id: "amCreditsTitle", textContent: "Credits & licences" }),
      make("input", {
        id: "amCreditsSearch",
        type: "search",
        placeholder: "Search credits",
        ariaLabel: "Search recipe image credits",
        style: "width:100%;min-height:48px;margin:.35rem 0 .7rem;padding:.55rem .7rem",
      }),
      make("div", { id: "amCreditsList", style: "max-height:55vh;overflow:auto" }, ...sections),
      make("div", { className: "am-actions", style: "margin-top:.65rem" },
        make("span", { className: "spacer" }),
        btn("Close", () => dialog.close(), "add-btn")
      )
    );
    document.body.append(dialog);
    const search = dialog.querySelector("#amCreditsSearch");
    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      dialog.querySelectorAll("#amCreditsList section").forEach((section) => {
        section.hidden = q ? !section.textContent.toLowerCase().includes(q) : false;
      });
    });
    dialog.showModal();
  }

  function renderSupportCard() {
    if (!supportCardEl) return;
    const st = readMonState();
    const remMs = (recipeAccessApi && recipeAccessState) ? Number(recipeAccessState.remainingMs) || 0 : 0;
    const ui = getRewardedUiState(st, remMs);
    const children = [
      make("h3", { textContent: "Support AisleAgent" }),
    ];
    if (st.adFree) {
      children.push(
        make("p", { className: "am-pro-note", textContent: ui.status || "Thank you for subscribing — no ads are shown anywhere in AisleAgent." })
      );
    } else {
      if (remMs > 0) {
        const timeText = recipeAccessApi ? recipeAccessApi.formatTimer(remMs) : "0:00";
        children.push(
          make("div", { className: "am-support-timer-row" },
            make("span", {
              className: "am-tab-timer",
              textContent: `🟢 ${timeText} ad-free remaining`,
            })
          ),
          make("p", { className: "am-pro-note", textContent: "Ad-free time keeps running when you leave the app. Optional short ads add 5 more minutes at a time (up to 60m)." })
        );
      } else {
        children.push(
          make("p", { className: "am-pro-note", textContent: "Recipes stay open. Optional short ads add 5 more ad-free minutes at a time. The timer keeps running when you leave the app." })
        );
      }
      const actions = [
        (() => {
          const b = make("button", {
            type: "button",
            id: "amSupportRewardBtn",
            className: "add-btn",
            textContent: ui.label,
            ariaLabel: ui.label,
            disabled: ui.disabled,
            onclick: () => {
              const latest = readMonState();
              const latestRem = (recipeAccessApi && recipeAccessState) ? Number(recipeAccessState.remainingMs) || 0 : 0;
              const latestUi = getRewardedUiState(latest, latestRem);
              if (latestUi.mode === "error" || latestUi.mode === "offline") {
                preloadRewardedAd(true);
                renderSupportCard();
                return;
              }
              if (latest.native && !latest.rewardedReady) {
                preloadRewardedAd(true);
                renderSupportCard();
                return;
              }
              startRewardAdNow();
            },
          });
          return b;
        })(),
      ];
      if (ui.status) {
        actions.push(make("p", { className: "am-pro-status", id: "amSupportRewardStatus", textContent: ui.status }));
      }
      children.push(make("div", { className: "am-support-actions" }, ...actions));
    }
    const rateLink = make("a", {
      href: "https://play.google.com/store/apps/details?id=app.aisleagent.shopping",
      target: "_blank",
      rel: "noopener",
      id: "amSupportRateLink",
      className: "list-btn",
      textContent: "⭐ Rate on Play Store",
      onclick: () => {
        try { localStorage.setItem("aislemate-reviewed-v1", "1"); } catch {}
      },
    });
    const fbToggleBtn = btn(supportFeedbackOpen ? "Hide feedback" : "Send feedback", () => {
      supportFeedbackOpen = !supportFeedbackOpen;
      supportFeedbackSent = false;
      supportFeedbackMailHref = "";
      renderSupportCard();
    }, "list-btn");
    fbToggleBtn.id = "amSupportFeedbackToggle";
    const creditsBtn = make("button", {
      type: "button",
      id: "amCreditsLicencesBtn",
      className: "list-btn",
      textContent: "Credits & licences",
      onclick: openCreditsDialog,
    });
    children.push(
      make("div", { className: "am-support-row" }, rateLink, fbToggleBtn, creditsBtn)
    );
    if (supportFeedbackOpen) {
      if (supportFeedbackSent) {
        children.push(
          make("p", { className: "am-pro-status active", textContent: "Thank you — your feedback has been sent." })
        );
      } else if (supportFeedbackMailHref) {
        children.push(
          make("p", { className: "am-pro-note", textContent: "You're offline or browsing as a guest, so tap below to email your note directly." }),
          make("a", { href: supportFeedbackMailHref, className: "add-btn", textContent: "Open email app", style: "min-height:48px;text-decoration:none" })
        );
      } else {
        const fbInput = make("textarea", {
          id: "amSupportFeedbackInput",
          rows: 3,
          placeholder: "Tell us what works well or what we should fix…",
          ariaLabel: "Send feedback message",
          style: "width:100%;min-height:4.5rem;padding:.6rem .75rem;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);font:500 .9rem Inter,system-ui,sans-serif",
        });
        const fbForm = make("form", {
          id: "amSupportFeedbackForm",
          style: "display:grid;gap:.45rem",
          onsubmit: async (e) => {
            e.preventDefault();
            const msg = String(fbInput.value || "").trim();
            if (!msg) { fbInput.focus(); return; }
            const sent = await window.AisleHouseholdSync?.logAnonymousFeedback?.({
              message: msg,
              context: "more_support",
            });
            if (sent) {
              supportFeedbackSent = true;
              supportFeedbackMailHref = "";
              toast("Thank you — your feedback has been sent.");
            } else {
              supportFeedbackMailHref = `mailto:matthewvize@gmail.com?subject=${encodeURIComponent("AisleAgent feedback")}&body=${encodeURIComponent(msg)}`;
            }
            renderSupportCard();
          },
        },
          fbInput,
          make("button", { type: "submit", className: "add-btn", textContent: "Send feedback", style: "min-height:48px" })
        );
        children.push(fbForm);
      }
    }
    supportCardEl.hidden = false;
    supportCardEl.replaceChildren(...children);
  }

  function ensureSupportCardVisible() {
    if (!viewLists) return null;
    if (!supportCardEl) {
      supportCardEl = document.getElementById("amSupportCard") || make("section", {
        id: "amSupportCard",
        className: "am-support-card",
        ariaLabel: "Support AisleAgent",
      });
    }
    supportCardEl.hidden = false;
    if (viewLists.firstElementChild !== supportCardEl) {
      viewLists.prepend(supportCardEl);
    }
    renderSupportCard();
    preloadRewardedAd(true);
    return supportCardEl;
  }

  ensureSupportCardVisible();
  syncSettingSubtitles();
  renderAdFreeCard();

  function triggerInterstitial(force = false) {
    const st = readMonState();
    const now = Date.now();
    if (st.adFree || st.fullScreenShowing) return false;
    if (!force && (document.hidden || !navigator.onLine || hasOpenBlockingDialog())) return false;
    if (!force && INTERSTITIAL_COOLDOWN_MS > 0 && (now - effectiveLastInterstitialAt(st)) < INTERSTITIAL_COOLDOWN_MS) return false;

    if (st.native) {
      if (nativeMon && typeof nativeMon.showInterstitialAd === "function") {
        try {
          const started = Boolean(nativeMon.showInterstitialAd());
          if (!started && force) {
            localMonStatus = st.interstitialError
              ? `Interstitial not ready (${st.interstitialError}).`
              : "Interstitial isn't ready yet — check cooldown/load state and retry.";
            renderAdFreeCard();
          }
          return started;
        } catch {}
      }
      return false;
    }

    // Web preview modal only (never shown inside Android native shell).
    monTimers.lastInterstitialAt = now;
    saveMonTimers(monTimers);
    showWebInterstitialPreview();
    return true;
  }

  function triggerDeleteInterstitial(kind = "item") {
    if (!DELETE_INTERSTITIAL_ENABLED) return false;
    const st = readMonState();
    const now = Date.now();
    if (st.adFree || st.fullScreenShowing) return false;
    if (document.hidden || !navigator.onLine || hasOpenBlockingDialog()) return false;
    const cooldownMs = Math.max(INTERSTITIAL_COOLDOWN_MS, Number(recipeAccessApi?.FULLSCREEN_GAP_MS) || 0);
    const lastAdAt = Math.max(
      effectiveLastInterstitialAt(st),
      Number(recipeAccessState?.lastFullScreenAdAt) || 0,
      Number(recipeAccessState?.lastInterstitialAt) || 0
    );
    if (cooldownMs > 0 && lastAdAt > 0 && (now - lastAdAt) < cooldownMs) return false;

    if (st.native) {
      if (nativeMon && typeof nativeMon.showInterstitialAd === "function") {
        try {
          const started = Boolean(nativeMon.showInterstitialAd());
          if (started) {
            monTimers.lastInterstitialAt = now;
            saveMonTimers(monTimers);
            if (recipeAccessApi && recipeAccessState) {
              saveRecipeAccessState(recipeAccessApi.recordFullScreenAd(recipeAccessState, now), { force: true });
            }
          } else {
            preloadInterstitialAd();
          }
          return started;
        } catch {}
      }
      return false;
    }

    monTimers.lastInterstitialAt = now;
    saveMonTimers(monTimers);
    if (recipeAccessApi && recipeAccessState) {
      saveRecipeAccessState(recipeAccessApi.recordFullScreenAd(recipeAccessState, now), { force: true });
    }
    const targetLabel = kind === "list" ? "a shopping list" : (kind === "recipe" ? "a saved recipe" : "an item");
    showWebInterstitialPreview(undefined, {
      description: `On Android this shows occasionally after deleting ${targetLabel} (never more than once every 5 minutes, and never for ad-free subscribers).`,
    });
    return true;
  }

  function showWebInterstitialPreview(onDismiss, opts = {}) {
    const st = readMonState();
    if (st.adFree || document.querySelector(".am-interstitial-overlay")) {
      if (typeof onDismiss === "function") onDismiss();
      return;
    }
    const price = `${st.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL}/month`;
    const previewDesc = (opts && typeof opts.description === "string" && opts.description)
      ? opts.description
      : "On Android this shows only after a 5-minute ad-free Recipes period has ended and you deliberately tap away from Recipes (with a confirmation warning first), or after deleting a list or saved recipe.";
    const interstitialStatusEl = make("p", { className: "am-pro-status", hidden: true });
    let closed = false;
    const dismiss = () => {
      if (closed) return;
      closed = true;
      overlay.remove();
      syncAdBanner();
      if (typeof onDismiss === "function") onDismiss();
    };
    const overlay = make("div", {
      className: "am-interstitial-overlay",
      role: "dialog",
      ariaModal: "true",
      ariaLabel: "Interstitial preview",
    },
      make("div", { className: "am-interstitial-card" },
        make("button", {
          type: "button",
          className: "am-popup-close",
          ariaLabel: "Close preview",
          textContent: "✕",
          onclick: dismiss,
        }),
        make("span", { className: "am-interstitial-badge", textContent: "Web preview · Interstitial" }),
        make("div", { className: "am-popup-ad-body" },
          make("div", { className: "am-popup-ad-pill", textContent: "Android AdMob slot" }),
          make("h3", { className: "am-interstitial-title", textContent: "Full-screen interstitial ad" }),
          make("p", { className: "am-interstitial-desc", textContent: previewDesc })
        ),
        interstitialStatusEl,
        make("div", { className: "am-interstitial-actions" },
          make("button", {
            type: "button",
            className: "am-interstitial-btn",
            textContent: `Remove all ads · ${price}`,
            onclick: () => startAdFreeSubscriptionFromOverlay({
              closeOverlay: dismiss,
              statusEl: interstitialStatusEl,
            }),
          }),
          makeSubscriptionDisclosure(price),
          make("button", {
            type: "button",
            className: "am-interstitial-skip",
            textContent: "Close preview",
            onclick: dismiss,
          })
        )
      )
    );
    document.body.append(overlay);
    syncAdBanner();
  }

  function showDinnerPlanAdGate(onUnlock) {
    const initialSt = readMonState();
    if (initialSt.adFree) {
      if (typeof onUnlock === "function") onUnlock();
      return;
    }
    if (activeFeatureOverlay) return;
    if (initialSt.native && nativeMon && typeof nativeMon.prepareRewardedAd === "function") {
      try { nativeMon.prepareRewardedAd(); } catch {}
    }
    const price = `${initialSt.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL}/month`;
    const statusEl = make("p", {
      className: "am-pro-status",
      textContent: !navigator.onLine ? "You're offline — reconnect to watch an ad and unlock 5 dinners." : "",
    });
    const overlay = make("div", {
      className: "am-interstitial-overlay am-reward-overlay",
      role: "dialog",
      ariaModal: "true",
      ariaLabel: "Watch ad to unlock 5 dinners",
    },
      make("div", { className: "am-interstitial-card" },
        make("button", {
          type: "button",
          className: "am-popup-close",
          ariaLabel: "Cancel",
          textContent: "✕",
          onclick: cancelFeatureOverlay,
        }),
        make("span", { className: "am-interstitial-badge", textContent: "Watch to unlock" }),
        make("h3", { className: "am-interstitial-title", textContent: "Watch a quick ad for 5 dinners" }),
        make("p", {
          className: "am-interstitial-desc",
          textContent: "Watch one short ad to plan 5 dinners for you. Removing ads unlocks this straight away.",
        }),
        statusEl,
        make("div", { className: "am-interstitial-actions" },
          make("button", {
            type: "button",
            className: "am-interstitial-btn",
            textContent: "Watch ad",
            onclick: () => {
              const st = readMonState();
              if (st.adFree) {
                cancelFeatureOverlay();
                if (typeof onUnlock === "function") onUnlock();
                return;
              }
              if (!navigator.onLine) {
                statusEl.textContent = "You're offline — reconnect to watch an ad and unlock 5 dinners.";
                return;
              }
              if (st.native) {
                if (!st.rewardedReady) {
                  if (nativeMon && typeof nativeMon.prepareRewardedAd === "function") {
                    try { nativeMon.prepareRewardedAd(); } catch {}
                  }
                  statusEl.textContent = st.rewardedError
                    ? `Ad not ready (${st.rewardedError}) — please try again shortly.`
                    : "Ad is still loading — please try again in a moment.";
                  return;
                }
                if (st.fullScreenShowing) {
                  statusEl.textContent = "Another ad is currently showing — try again in a moment.";
                  return;
                }
                pendingDinnerPlanStartEarnCount = st.rewardEarnCount || 0;
                pendingDinnerPlanUnlock = onUnlock;
                awaitingDinnerPlanReward = true;
                cancelFeatureOverlay();
                try {
                  const started = Boolean(nativeMon.showRewardedAdForFeature());
                  if (!started) {
                    awaitingDinnerPlanReward = false;
                    pendingDinnerPlanUnlock = null;
                    localMonStatus = st.rewardedError
                      ? `Ad not ready (${st.rewardedError}).`
                      : "Ad isn't ready yet — please try again in a moment.";
                    renderAdFreeCard();
                  }
                } catch {
                  awaitingDinnerPlanReward = false;
                  pendingDinnerPlanUnlock = null;
                }
                return;
              }
              // Web preview simulation (no AdMob in browser): unlock 5 dinners only.
              cancelFeatureOverlay();
              renderAdFreeCard();
              if (typeof onUnlock === "function") onUnlock();
            },
          }),
          make("button", {
            type: "button",
            className: "am-interstitial-subscribe",
            textContent: `Remove all ads · ${price}`,
            onclick: () => startAdFreeSubscriptionFromOverlay({
              closeOverlay: cancelFeatureOverlay,
              statusEl,
              onUnlock,
            }),
          }),
          makeSubscriptionDisclosure(price),
          make("button", {
            type: "button",
            className: "am-interstitial-skip",
            textContent: "Cancel",
            onclick: cancelFeatureOverlay,
          })
        )
      )
    );
    activeFeatureOverlay = overlay;
    document.body.append(overlay);
    syncAdBanner();
  }

  const planWeekBtn = document.getElementById("planWeek");
  if (planWeekBtn) {
    const origPlanWeekClick = planWeekBtn.onclick;
    planWeekBtn.onclick = () => {
      if (readMonState().adFree) {
        if (typeof origPlanWeekClick === "function") origPlanWeekClick.call(planWeekBtn);
        return;
      }
      showDinnerPlanAdGate(() => {
        if (typeof origPlanWeekClick === "function") origPlanWeekClick.call(planWeekBtn);
      });
    };
  }

  function serveOneTeaSuggestion({ openModalIfClosed = true, adFree = false, origFallback = null } = {}) {
    const ctrl = window._amTeaController;
    if (ctrl && typeof ctrl.pickNext === "function") {
      const res = ctrl.pickNext();
      if (!adFree && res && res.isGenuinelyNew && recipeAccessApi) {
        const nextStep = recipeAccessApi.consumeTeaCreditOnNewSuggestion(
          recipeAccessApi.loadTeaState(),
          { adFree: false, isGenuinelyNew: true }
        );
        recipeAccessApi.saveTeaState(nextStep.state);
      }
      if (openModalIfClosed && typeof ctrl.openDialog === "function") {
        ctrl.openDialog();
      }
      return res;
    }
    if (typeof origFallback === "function") {
      origFallback();
    }
    return { ok: true, isGenuinelyNew: true };
  }

  function grantTeaCreditsAndServe(amount = 3) {
    if (recipeAccessApi) {
      const granted = recipeAccessApi.grantTeaTopUp(recipeAccessApi.loadTeaState(), amount);
      recipeAccessApi.saveTeaState(granted.state);
    }
    const st = readMonState();
    serveOneTeaSuggestion({ openModalIfClosed: true, adFree: Boolean(st.adFree) });
    renderAdFreeCard();
  }

  function tryGrantTeaNoFillOnce(statusEl = null) {
    if (!navigator.onLine || !recipeAccessApi) return false;
    const res = recipeAccessApi.grantTeaNoFillOnce(
      recipeAccessApi.loadTeaState(),
      Date.now(),
      recipeAccessApi.TEA_TOP_UP_AMOUNT
    );
    if (!res.granted) return false;
    recipeAccessApi.saveTeaState(res.state);
    dismissTeaGateDialog();
    toast("No advert available right now — added 3 suggestions for today.");
    const st = readMonState();
    serveOneTeaSuggestion({ openModalIfClosed: true, adFree: Boolean(st.adFree) });
    renderAdFreeCard();
    if (statusEl) statusEl.textContent = "";
    return true;
  }

  function dismissTeaGateDialog() {
    document.querySelectorAll("dialog.am-tea-gate-dialog").forEach((el) => {
      try { if (el.open) el.close(); } catch {}
      el.remove();
    });
    syncAdBanner();
  }

  function showTeaAdGate(onUnlock) {
    const initialSt = readMonState();
    if (initialSt.adFree) {
      if (typeof onUnlock === "function") onUnlock();
      return;
    }
    if (document.querySelector("dialog.am-tea-gate-dialog")) return;
    if (initialSt.native && nativeMon && typeof nativeMon.prepareRewardedAd === "function") {
      try { nativeMon.prepareRewardedAd(); } catch {}
    }
    const price = `${initialSt.subscriptionPriceLabel || FALLBACK_SUB_PRICE_LABEL}/month`;
    const statusEl = make("p", {
      className: "am-pro-status",
      textContent: !navigator.onLine ? "You're offline — reconnect to watch a short advert for 3 more dinner suggestions." : "",
    });
    const gateDlg = make("dialog", {
      id: "teaGateDialog",
      className: "am-tea-gate-dialog",
      ariaModal: "true",
      ariaLabelledby: "teaGateTitle",
    });
    const card = make("div", { className: "am-interstitial-card" },
      make("button", {
        type: "button",
        className: "am-popup-close",
        ariaLabel: "Not now",
        textContent: "✕",
        onclick: dismissTeaGateDialog,
      }),
      make("h3", { id: "teaGateTitle", className: "am-interstitial-title", textContent: "Want 3 more suggestions?" }),
      make("p", {
        className: "am-interstitial-desc",
        textContent: "Watch a short advert and we'll add 3 more dinner suggestions.",
      }),
      statusEl,
      make("div", { className: "am-interstitial-actions" },
        make("button", {
          type: "button",
          className: "am-interstitial-btn",
          textContent: "Watch advert",
          onclick: () => {
            const st = readMonState();
            if (st.adFree) {
              dismissTeaGateDialog();
              if (typeof onUnlock === "function") onUnlock();
              return;
            }
            if (!navigator.onLine) {
              statusEl.textContent = "You're offline — reconnect to watch a short advert for 3 more dinner suggestions.";
              return;
            }
            if (st.native) {
              if (!st.rewardedReady) {
                if (nativeMon && typeof nativeMon.prepareRewardedAd === "function") {
                  try { nativeMon.prepareRewardedAd(); } catch {}
                }
                if (st.rewardedError || !st.rewardedLoading) {
                  if (tryGrantTeaNoFillOnce(statusEl)) return;
                  statusEl.textContent = "No advert available right now — please try again shortly.";
                } else {
                  statusEl.textContent = "Advert is still loading — please try again in a moment.";
                }
                return;
              }
              if (st.fullScreenShowing) {
                statusEl.textContent = "Another advert is currently showing — please try again in a moment.";
                return;
              }
              pendingTeaStartEarnCount = st.rewardEarnCount || 0;
              pendingTeaUnlock = onUnlock;
              awaitingTeaReward = true;
              dismissTeaGateDialog();
              try {
                const started = Boolean(nativeMon.showRewardedAdForFeature());
                if (!started) {
                  awaitingTeaReward = false;
                  pendingTeaUnlock = null;
                  if (st.rewardedError && tryGrantTeaNoFillOnce()) return;
                  toast("No advert available right now — please try again shortly.");
                }
              } catch {
                awaitingTeaReward = false;
                pendingTeaUnlock = null;
                toast("No advert available right now — please try again shortly.");
              }
              return;
            }
            // Web preview simulation (no AdMob SDK in browser)
            dismissTeaGateDialog();
            if (typeof onUnlock === "function") onUnlock();
          },
        }),
        make("button", {
          type: "button",
          className: "am-interstitial-subscribe",
          textContent: `Remove all ads · ${price}`,
          onclick: () => startAdFreeSubscriptionFromOverlay({
            closeOverlay: dismissTeaGateDialog,
            statusEl,
            onUnlock,
          }),
        }),
        makeSubscriptionDisclosure(price),
        make("button", {
          type: "button",
          className: "am-interstitial-skip",
          textContent: "Not now",
          onclick: dismissTeaGateDialog,
        })
      )
    );
    gateDlg.append(card);
    gateDlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      dismissTeaGateDialog();
    });
    gateDlg.addEventListener("click", (e) => {
      if (e.target === gateDlg) dismissTeaGateDialog();
    });
    document.body.append(gateDlg);
    if (typeof gateDlg.showModal === "function") gateDlg.showModal();
    else gateDlg.setAttribute("open", "");
    syncAdBanner();
  }

  function runTeaPickWithGate(origFallback, { openModalIfClosed = true } = {}) {
    const st = readMonState();
    if (st.adFree) {
      serveOneTeaSuggestion({ openModalIfClosed, adFree: true, origFallback });
      return;
    }
    const teaState = recipeAccessApi ? recipeAccessApi.loadTeaState() : { credits: 3, noFillGrantDay: "" };
    if (recipeAccessApi && recipeAccessApi.shouldShowTeaPopup(teaState, false)) {
      showTeaAdGate(() => grantTeaCreditsAndServe(recipeAccessApi.TEA_TOP_UP_AMOUNT));
      return;
    }
    serveOneTeaSuggestion({ openModalIfClosed, adFree: false, origFallback });
  }

  const whatsForTeaBtn = document.getElementById("whatsForTea");
  if (whatsForTeaBtn) {
    const origTeaBtnClick = whatsForTeaBtn.onclick;
    whatsForTeaBtn.onclick = () => runTeaPickWithGate(() => {
      if (typeof origTeaBtnClick === "function") origTeaBtnClick.call(whatsForTeaBtn);
    }, { openModalIfClosed: true });
  }
  const teaSpinBtn = document.getElementById("teaSpin");
  if (teaSpinBtn) {
    const origTeaSpinClick = teaSpinBtn.onclick;
    teaSpinBtn.onclick = () => runTeaPickWithGate(() => {
      if (typeof origTeaSpinClick === "function") origTeaSpinClick.call(teaSpinBtn);
    }, { openModalIfClosed: true });
  }

  window.AisleMateShowUpgrade = () => triggerInterstitial(true);
  window.AisleMateShowPopUpAd = () => triggerInterstitial(true);
  window.AisleMateShowRewardOffer = (force = true) => showRewardOffer(Boolean(force));
  window._amPreloadDeleteInterstitial = () => preloadInterstitialAd();
  window._amTriggerDeleteInterstitial = (kind) => triggerDeleteInterstitial(kind);

  if (typeof showView === "function") {
    const baseMonShowView = showView;
    showView = (which) => {
      const nextTab = String(which || "tour");
      const prevTab = currentMonTab;
      if (nextTab === "recipes" && prevTab !== "recipes") {
        tickRecipeAccessForeground(false, { offerIfExpired: false });
        const monSt = readMonState();
        if (!monSt.adFree && navigator.onLine && !document.hidden && recipeAccessApi && recipeAccessState
            && recipeAccessApi.shouldOfferRewarded(recipeAccessState, Date.now(), { adFree: monSt.adFree, online: navigator.onLine })) {
          pendingEnterRecipesAfterReward = true;
          preloadRewardedAd(false);
          showRewardOffer(false, "recipes");
          return;
        }
      }
      if (prevTab === "recipes" && nextTab !== "recipes") {
        tickRecipeAccessForeground(false, { offerIfExpired: false });
        if (recipeAccessApi && recipeAccessState) {
          saveRecipeAccessState(recipeAccessApi.leaveRecipesState(recipeAccessState, Date.now()));
        }
      }
      if (currentMonTab && currentMonTab !== "recipes") {
        lastUnlockedTab = currentMonTab;
      }
      currentMonTab = nextTab;
      if (nextTab === "tour") {
        cancelRewardOffer();
        cancelFeatureOverlay();
      }
      baseMonShowView(which);
      syncAdBanner();
      if (nextTab === "lists") {
        ensureSupportCardVisible();
      }
      if (nextTab === "recipes") {
        if (recipeAccessApi && recipeAccessState) {
          saveRecipeAccessState(recipeAccessApi.enterRecipes(recipeAccessState, Date.now()));
        }
        renderRecipeAccessChip();
        preloadInterstitialAd();
        preloadRewardedAd(false);
        if (suppressNextTabAd) {
          suppressNextTabAd = false;
        }
      } else {
        suppressNextTabAd = false;
      }
    };
  }
  if (recipeAccessApi && recipeAccessState) {
    if (currentMonTab === "recipes") {
      const monSt = readMonState();
      if (!monSt.adFree && navigator.onLine && !document.hidden
          && recipeAccessApi.shouldOfferRewarded(recipeAccessState, Date.now(), { adFree: monSt.adFree, online: navigator.onLine })) {
        goBackFromLockedRecipes();
        pendingEnterRecipesAfterReward = true;
        preloadRewardedAd(false);
        showRewardOffer(false, "recipes");
      } else {
        saveRecipeAccessState(recipeAccessApi.enterRecipes(recipeAccessState, Date.now()));
      }
    }
    startRecipeAccessTicker();
    renderRecipeAccessChip();
  }
  if (typeof addMealToList === "function") {
    const baseAddMealToList = addMealToList;
    addMealToList = (meal, opts = {}) => {
      const res = baseAddMealToList(meal, opts);
      if (res && !opts.leftovers && !opts.topUp && recipeAccessApi && recipeAccessState) {
        const out = recipeAccessApi.recordFirstRecipeAdd(recipeAccessState, Date.now());
        if (out.granted) {
          saveRecipeAccessState(out.state);
          if (!readMonState().adFree) openFirstRecipeAddPopup();
        }
      }
      return res;
    };
  }
  window.addEventListener("resize", syncAdBanner);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", syncAdBanner);
  }
  window.addEventListener("focusin", () => {
    if (kbFocusOutTimer) { clearTimeout(kbFocusOutTimer); kbFocusOutTimer = null; }
    syncAdBanner();
  });
  window.addEventListener("focusout", () => {
    if (kbFocusOutTimer) clearTimeout(kbFocusOutTimer);
    kbFocusOutTimer = setTimeout(() => {
      kbFocusOutTimer = null;
      syncAdBanner();
    }, 120);
  });
  try {
    const tabsEl = document.getElementById("tabs");
    if (tabsEl && typeof ResizeObserver === "function") {
      let tabsAdRaf = 0;
      const tabsResizeObs = new ResizeObserver(() => {
        if (tabsAdRaf) return;
        tabsAdRaf = requestAnimationFrame(() => {
          tabsAdRaf = 0;
          syncAdBanner();
        });
      });
      tabsResizeObs.observe(tabsEl);
    }
  } catch {}

  window.addEventListener("online", () => {
    if (nativeMon && typeof nativeMon.retryAdInit === "function") {
      try { nativeMon.retryAdInit(); } catch {}
    }
    preloadRewardedAd(true);
    if (currentMonTab === "recipes") {
      preloadInterstitialAd();
      tickRecipeAccessForeground(false, { offerIfExpired: true });
    }
    syncAdBanner();
    renderSupportCard();
  });
  window.addEventListener("offline", () => {
    cancelRewardOffer();
    syncAdBanner();
    renderSupportCard();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      tickRecipeAccessForeground(true, { offerIfExpired: false });
      stopRecipeAccessTicker();
      cancelRewardOffer();
      syncAdBanner();
    } else {
      renderAdFreeCard();
      renderSupportCard();
      syncAdBanner();
      preloadRewardedAd(false);
      startRecipeAccessTicker();
      if (currentMonTab === "recipes") {
        preloadInterstitialAd();
        tickRecipeAccessForeground(false, { offerIfExpired: true });
      } else {
        tickRecipeAccessForeground(false, { offerIfExpired: false });
      }
      tickRewardScheduler();
    }
  });
  window.addEventListener("pagehide", () => {
    tickRecipeAccessForeground(true, { offerIfExpired: false });
    clearRewardCountdown();
    stopRewardScheduler();
  });
  window.addEventListener("pageshow", () => {
    if (!readMonState().adFree) startRewardScheduler();
    syncAdBanner();
  });
  window.addEventListener("aislemate-monetization-updated", renderAdFreeCard);
  try {
    const dlgObserver = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const el = m.target;
        if (!el || el === webAdSlot || webAdSlot.contains(el)) return false;
        return el.tagName === "DIALOG" || el.id === "photoDialog" || el.classList?.contains("am-shout-overlay");
      });
      if (relevant) syncAdBanner();
    });
    dlgObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });
  } catch {}
  syncAdBanner();
  startRewardScheduler();

  // Put a subtle one-tap offline strip at top of #app only when offline
  const offlineBar = make("div", {
    className: "am-offline-bar",
    role: "status",
    ariaLive: "polite",
    hidden: navigator.onLine,
    textContent: "Offline — your lists, prices, and saved aisles still work.",
  });
  $("#app")?.prepend(offlineBar);
  const syncOffline = () => { offlineBar.hidden = navigator.onLine; };
  window.addEventListener("online", syncOffline);
  window.addEventListener("offline", syncOffline);

  // Add compact Voice on/off beside "← All aisles" and "Forgot something?" bar in Tour
  {
    const tourCard = $("#viewTour .section-card");
    const allAislesBtn = [...(tourCard?.querySelectorAll("button") || [])].find((b) => b.textContent.includes("All aisles"));
    if (allAislesBtn && tourCard && !tourCard.querySelector(".am-tour-toprow")) {
      allAislesBtn.addEventListener("click", clearAutoSkip);
      const rightGroup = make("div", { className: "am-tour-top-right" });

      if (voiceApi) {
        const audioOnIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
        const audioOffIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>`;
        const miniVoice = make("button", {
          type: "button",
          className: "list-btn",
          ariaLabel: "Toggle spoken aisle guidance",
          onclick: () => {
            const next = !voiceApi.isEnabled();
            voiceApi.setEnabled(next);
            if (next) voiceApi.speak("Spoken guide on.", { force: true });
          },
        });
        const syncMiniVoice = () => {
          const on = voiceApi.isEnabled();
          miniVoice.innerHTML = `${on ? audioOnIcon : audioOffIcon}<span>${on ? "Audio on" : "Audio off"}</span>`;
          miniVoice.setAttribute("aria-pressed", String(on));
        };
        syncMiniVoice();
        window.addEventListener("aislemate-voices-updated", syncMiniVoice);
        rightGroup.append(miniVoice);
      }
      const topRow = make("div", { className: "am-tour-toprow" }, allAislesBtn, rightGroup);
      tourCard.prepend(topRow);
    }

    if (tourCard && !$("#amForgotBar")) {
      const forgotBar = make("div", { className: "am-forgot-bar", id: "amForgotBar", hidden: true },
        btn("+ Forgot something?", openForgotDialog, "am-forgot-btn")
      );
      tourCard.append(forgotBar);
    }

    $("#btnPrev")?.addEventListener("click", clearAutoSkip);
    $("#btnNext")?.addEventListener("click", clearAutoSkip);
  }

  // ---------- 7b. POP & SHAKE AISLE-CHANGE OVERLAY TOAST ----------
  const shoutMsgEl = make("p", { className: "am-shout-msg" });
  const shoutDismissBtn = btn("Got it", () => hideShoutOverlay(), "am-shout-dismiss");
  const shoutAllBtn = btn("All aisles", () => {
    hideShoutOverlay();
    clearAutoSkip();
    aisleIndex = -1;
    refreshCurrent();
    window.scrollTo(0, 0);
  }, "am-shout-all");
  const shoutCard = make("div", { className: "am-shout-card", role: "alertdialog", ariaModal: "true", ariaLabelledby: "amShoutTitle" },
    make("div", { className: "am-shout-head" },
      make("h3", { id: "amShoutTitle", className: "am-shout-title", textContent: "Items still left here" }),
      make("button", { type: "button", className: "am-shout-close", textContent: "×", ariaLabel: "Dismiss alert", onclick: () => hideShoutOverlay() })
    ),
    shoutMsgEl,
    make("div", { className: "am-shout-actions" },
      shoutAllBtn,
      shoutDismissBtn
    )
  );
  const shoutOverlay = make("div", { className: "am-shout-overlay", id: "amShoutOverlay", hidden: true }, shoutCard);
  shoutOverlay.addEventListener("click", (e) => {
    if (e.target === shoutOverlay) hideShoutOverlay();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !shoutOverlay.hidden) {
      e.preventDefault();
      hideShoutOverlay();
    }
  });
  document.body.append(shoutOverlay);

  function hideShoutOverlay() {
    shoutOverlay.hidden = true;
    shoutCard.classList.remove("anim");
  }
  function showShoutOverlay(msg) {
    shoutMsgEl.textContent = msg;
    shoutOverlay.hidden = false;
    shoutCard.classList.remove("anim");
    void shoutCard.offsetWidth;
    shoutCard.classList.add("anim");
    try {
      navigator.vibrate?.([35, 35, 50]);
      native.buzz?.();
    } catch {}
    setTimeout(() => { if (!shoutOverlay.hidden) shoutDismissBtn.focus?.(); }, 30);
  }

  if (typeof setGuide === "function") {
    const baseSetGuide = setGuide;
    setGuide = (msg, opts = {}) => {
      const guideBox = $("#guide");
      if (opts && opts.shout) {
        if (guideBox) {
          guideBox.classList.remove("shout", "gentle");
          delete guideBox.dataset.redundant;
        }
        showShoutOverlay(msg);
        return;
      }
      baseSetGuide(msg, opts);
      if (guideBox) {
        const isRedundant = !opts?.gentle && /^\d+ items? left in this aisle\.$/i.test(String(msg || "").trim());
        if (isRedundant) guideBox.dataset.redundant = "1";
        else delete guideBox.dataset.redundant;
      }
    };
  }

  syncStoreSelects();
  renderStorePanel();
  renderListsManager();

  // ---------- 8. RECIPE SERVING SCALER, LIST PICKER & ON-LIST CHECK (NO PANTRY) ----------
  const recipeListDialog = make("dialog", { id: "amRecipeListDialog", className: "am-dialog" });
  recipeListDialog.setAttribute("aria-labelledby", "amRecipeListTitle");
  document.body.append(recipeListDialog);

  function addRecipeIntoSpecificList(meal, targetList, chosenItems, multiplier = 1, { onDone } = {}) {
    if (!targetList || !meal) return;
    const sid = targetList.storeId || activeStoreId();
    hydrateListSectionsForStore(targetList, sid, { reApplyOverrides: false });
    const mealId = `${meal.id}-${Date.now()}`;
    const rawAdditions = Array.isArray(chosenItems) && chosenItems.length
      ? chosenItems.map((d) => {
          const scaledQty = Math.round((Number(d.qty) || 1) * multiplier * 100) / 100;
          const res = resolveAisle(d.name, [], sid, d.unit || "each");
          return {
            name: d.name,
            qty: scaledQty,
            unit: d.unit || "each",
            aisleId: res.aisleId,
            aisleVerified: res.verified,
            source: { id: `${mealId}:${d.name}`, type: "meal", mealId, recipeId: meal.id, mealName: meal.name, label: meal.name, qty: scaledQty, unit: d.unit || "each" },
          };
        })
      : (meal.ingredients || [])
          .map((item) => ShoppingCore.shoppingIngredient(item))
          .filter((item) => !/^(?:(?:cold|hot|warm|boiling|fresh|filtered) )?water$/i.test(item.name))
          .map((item, idx) => {
            const scaledQty = Math.round((Number(item.qty) || 1) * multiplier * 100) / 100;
            const res = resolveAisle(item.name, [], sid, item.unit || "each");
            return {
              name: item.name,
              qty: scaledQty,
              unit: item.unit || "each",
              aisleId: res.aisleId,
              aisleVerified: res.verified,
              source: { id: `${mealId}:${idx}`, type: "meal", mealId, recipeId: meal.id, mealName: meal.name, label: meal.name, qty: scaledQty, unit: item.unit || "each" },
            };
          });

    const mealRecord = {
      ...meal,
      servings: Math.round((Number(meal.servings) || 4) * multiplier * 10) / 10,
    };
    const result = window.ShoppingCore?.mergeRecipeIntoList
      ? window.ShoppingCore.mergeRecipeIntoList(targetList, mealRecord, rawAdditions)
      : (() => {
          targetList.meals = Array.isArray(targetList.meals) ? targetList.meals : [];
          if (!targetList.meals.some((e) => e.recipeId === meal.id)) {
            const ingredients = (meal.ingredients || []).map((i) => ({ ...i }));
            targetList.meals.push({
              id: mealId, recipeId: meal.id, name: meal.name, thumbnail: meal.thumbnail || "",
              servings: mealRecord.servings, ingredientCount: ingredients.length, ingredients,
              cuisine: meal.cuisine || "", method: meal.method || "", instructions: meal.instructions || "",
              video: meal.video || "", sourceUrl: meal.sourceUrl || meal.attribution?.url || "",
            });
          }
          mergeIntoList(targetList, rawAdditions);
          return { addedCount: rawAdditions.length, mergedCount: 0 };
        })();

    saveStore();
    if (targetList.id === store.activeId) {
      redrawAll();
    }
    renderListsManager();
    updateHeader();
    renderPlannedMeals?.();
    updateMealSelectionIndicators?.();

    const parts = [];
    if (result.addedCount) parts.push(`${result.addedCount} added`);
    if (result.mergedCount) parts.push(`${result.mergedCount} merged`);
    const detail = parts.length ? ` (${parts.join(", ")})` : "";
    toast(`Added ${meal.name} to “${targetList.name}”${detail}`);
    if (mealStatus) mealStatus.textContent = `Added ${meal.name} to “${targetList.name}”${detail}.`;
    onDone?.(targetList, result);
  }

  function openRecipeListPicker(meal, { chosenItems = null, multiplier = 1, onComplete = null } = {}) {
    if (!meal) return;

    const showPickerMain = () => {
      const rows = store.lists.map((list) => {
        const count = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);
        const sName = activeStoreName(list.storeId || "tesco");
        const isCurrent = list.id === store.activeId;
        return make("button", {
          type: "button",
          className: `am-list-pick-row${isCurrent ? " current" : ""}`,
          onclick: () => {
            recipeListDialog.close();
            addRecipeIntoSpecificList(meal, list, chosenItems, multiplier, { onDone: onComplete });
          },
        },
          make("span", {},
            make("strong", { textContent: list.name }),
            make("small", { textContent: `${sName} · ${count} item${count === 1 ? "" : "s"}${isCurrent ? " · Current" : ""}` })
          ),
          make("span", { textContent: "Add" })
        );
      });

      const newListBtn = make("button", {
        type: "button",
        className: "am-list-pick-row new-list",
        textContent: "+ New list",
        onclick: showNewListForm,
      });

      recipeListDialog.replaceChildren(
        make("h3", { id: "amRecipeListTitle", textContent: `Add “${meal.name}” to…` }),
        make("p", { className: "catalog-status", textContent: "Pick a shopping list or create a new one. Duplicate ingredients will be merged." }),
        make("div", { className: "am-list-pick-rows" }, ...rows, newListBtn),
        make("div", { className: "am-actions" },
          btn("Cancel", () => recipeListDialog.close(), "list-btn")
        )
      );
    };

    const showNewListForm = () => {
      const storeSel = make("select", { ariaLabel: "Store" },
        ...allStores().map((s) => new Option(storePickerLabel(s) + (s.builtIn ? "" : " (custom)"), s.id))
      );
      storeSel.value = activeStoreId();
      const nameIn = make("input", {
        type: "text",
        maxlength: 48,
        placeholder: "e.g. Weekend dinner shop",
        ariaLabel: "List name",
      });
      const errEl = make("p", { className: "catalog-status", style: "color:var(--red);margin:0", textContent: "" });

      const createAndAdd = () => {
        const nm = nameIn.value.trim();
        if (!nm) {
          errEl.textContent = "Please enter a list name.";
          nameIn.focus();
          return;
        }
        const chosenStore = storeSel.value || activeStoreId();
        const defs = getStoreAisles(chosenStore);
        const newId = `list-${Date.now()}`;
        const newList = {
          id: newId,
          name: nm,
          storeId: chosenStore,
          meals: [],
          sections: defs.map((a) => ({ id: a.id, title: a.title, tip: a.tip || "", items: [] })),
          done: [],
          aisleVersion: AISLE_VERSION,
        };
        store.lists.push(newList);
        window.AisleAnalytics?.track?.("first_list_created");
        store.noListSelected = false;
        store.activeId = newId;
        saveStore();
        recipeListDialog.close();
        addRecipeIntoSpecificList(meal, newList, chosenItems, multiplier, { onDone: onComplete });
      };
      nameIn.addEventListener("input", () => {
        if (nameIn.value.trim()) {
          nameIn.classList.remove("invalid");
          errEl.textContent = "";
        }
      });
      nameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); createAndAdd(); } });

      recipeListDialog.replaceChildren(
        make("h3", { id: "amRecipeListTitle", textContent: "New blank shopping list" }),
        make("p", { className: "am-list-field-note", style: "margin:0 0 .5rem", textContent: "Starts blank with this recipe’s ingredients added — enter a name first." }),
        make("div", { className: "am-edit-grid" },
          make("label", {}, "Store", storeSel),
          make("label", {}, "List name (required)", nameIn),
          errEl
        ),
        make("div", { className: "am-actions" },
          ...(store.lists.length ? [btn("Back", showPickerMain, "list-btn")] : []),
          make("span", { className: "spacer" }),
          btn("Cancel", () => recipeListDialog.close(), "list-btn"),
          btn("Create & add", createAndAdd, "add-btn")
        )
      );
      setTimeout(() => nameIn.focus(), 20);
    };

    if (store.lists.length === 0) showNewListForm();
    else showPickerMain();
    recipeListDialog.showModal();
  }
  window._amOpenRecipeListPicker = (meal, opts) => openRecipeListPicker(meal, opts);

  function openTargetListPicker({ title = "Add to which list?", subtitle = "Pick a shopping list or create a new one. Duplicate ingredients will be merged.", onSelect = null, onCancel = null } = {}) {
    if (typeof onSelect !== "function") return;

    const showPickerMain = () => {
      const rows = (store.lists || []).map((list) => {
        const count = (list.sections || []).reduce((n, s) => n + (s.items || []).length, 0);
        const sName = activeStoreName(list.storeId || "tesco");
        const isCurrent = list.id === store.activeId && !store.noListSelected;
        return make("button", {
          type: "button",
          className: `am-list-pick-row${isCurrent ? " current" : ""}`,
          onclick: () => {
            recipeListDialog.close();
            onSelect(list);
          },
        },
          make("span", {},
            make("strong", { textContent: list.name }),
            make("small", { textContent: `${sName} · ${count} item${count === 1 ? "" : "s"}${isCurrent ? " · Current" : ""}` })
          ),
          make("span", { textContent: "Add" })
        );
      });

      const newListBtn = make("button", {
        type: "button",
        className: "am-list-pick-row new-list",
        textContent: "+ New list",
        onclick: showNewListForm,
      });

      recipeListDialog.replaceChildren(
        make("h3", { id: "amRecipeListTitle", textContent: title }),
        make("p", { className: "catalog-status", textContent: subtitle }),
        make("div", { className: "am-list-pick-rows" }, ...rows, newListBtn),
        make("div", { className: "am-actions" },
          btn("Cancel", () => { recipeListDialog.close(); onCancel?.(); }, "list-btn")
        )
      );
    };

    const showNewListForm = () => {
      const storeSel = make("select", { ariaLabel: "Store" },
        ...allStores().map((s) => new Option(storePickerLabel(s) + (s.builtIn ? "" : " (custom)"), s.id))
      );
      storeSel.value = activeStoreId();
      const nameIn = make("input", {
        type: "text",
        maxlength: 48,
        placeholder: "e.g. Weekly shop",
        ariaLabel: "List name",
      });
      const errEl = make("p", { className: "catalog-status", style: "color:var(--red);margin:0", textContent: "" });

      const createAndPick = () => {
        const nm = nameIn.value.trim();
        if (!nm) {
          errEl.textContent = "Please enter a list name.";
          nameIn.focus();
          return;
        }
        const chosenStore = storeSel.value || activeStoreId();
        const defs = getStoreAisles(chosenStore);
        const newId = `list-${Date.now()}`;
        const newList = {
          id: newId,
          name: nm,
          storeId: chosenStore,
          meals: [],
          sections: defs.map((a) => ({ id: a.id, title: a.title, tip: a.tip || "", items: [] })),
          done: [],
          aisleVersion: AISLE_VERSION,
        };
        store.lists.push(newList);
        window.AisleAnalytics?.track?.("first_list_created");
        store.noListSelected = false;
        store.activeId = newId;
        saveStore();
        recipeListDialog.close();
        onSelect(newList);
      };
      nameIn.addEventListener("input", () => {
        if (nameIn.value.trim()) {
          nameIn.classList.remove("invalid");
          errEl.textContent = "";
        }
      });
      nameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); createAndPick(); } });

      recipeListDialog.replaceChildren(
        make("h3", { id: "amRecipeListTitle", textContent: "New shopping list" }),
        make("p", { className: "am-list-field-note", style: "margin:0 0 .5rem", textContent: "Name your new list and we’ll add these dinners and ingredients straight to it." }),
        make("div", { className: "am-edit-grid" },
          make("label", {}, "Store", storeSel),
          make("label", {}, "List name (required)", nameIn),
          errEl
        ),
        make("div", { className: "am-actions" },
          ...((store.lists || []).length ? [btn("Back", showPickerMain, "list-btn")] : []),
          make("span", { className: "spacer" }),
          btn("Cancel", () => { recipeListDialog.close(); onCancel?.(); }, "list-btn"),
          btn("Create & add", createAndPick, "add-btn")
        )
      );
      setTimeout(() => nameIn.focus(), 20);
    };

    if (!(store.lists || []).length) showNewListForm();
    else showPickerMain();
    recipeListDialog.showModal();
  }
  window._amPickTargetList = (opts) => openTargetListPicker(opts);

  const recipeDialog = $("#recipeDialog");
  const recipeAddBtn = $("#recipeAdd");
  if (recipeAddBtn && !recipeAddBtn.parentElement?.classList.contains("am-recipe-sticky-footer")) {
    const stickyFooter = make("div", { className: "am-recipe-sticky-footer" });
    recipeAddBtn.before(stickyFooter);
    stickyFooter.append(recipeAddBtn);
  }
  const staticIngredientsUl = $("#recipeIngredients");
  const staticIngredientsH4 = staticIngredientsUl?.previousElementSibling;
  const baseShowRecipe = showRecipe;
  showRecipe = (meal, opts = {}) => {
    opts = opts || {};
    baseShowRecipe(meal, opts);
    recipeDialog.querySelector("#amRecipeControls")?.remove();
    const stickyFooterEl = recipeAddBtn?.parentElement?.classList.contains("am-recipe-sticky-footer")
      ? recipeAddBtn.parentElement
      : null;
    if (opts.viewOnly || opts.readOnly) {
      if (staticIngredientsUl) staticIngredientsUl.classList.remove("am-recipe-hidden");
      if (staticIngredientsH4 && staticIngredientsH4.tagName === "H4") staticIngredientsH4.classList.remove("am-recipe-hidden");
      recipeAddBtn.hidden = true;
      if (stickyFooterEl) stickyFooterEl.hidden = true;
      return;
    }
    if (stickyFooterEl) stickyFooterEl.hidden = false;
    const baseServings = Number(meal.servings) || 4;
    let multiplier = 1;
    const onListSet = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const stapleRegex = /\b(oil|salt|pepper|flour|sugar|stock|vinegar|spice|herb|paprika|cumin|oregano|thyme|rosemary|soy sauce|chilli flakes|cinnamon|nutmeg|mustard|honey|mayonnaise|ketchup)\b/i;

    // Snapshot original ingredients for change detection and reset
    const initialIngredients = (meal.ingredients || []).map((ing) => {
      const parsed = ShoppingCore.shoppingIngredient(ing);
      const norm = ShoppingCore.normalizeName(parsed.name);
      const onList = onListSet.has(norm);
      return {
        origName: parsed.name,
        origQty: parsed.qty,
        origUnit: parsed.unit,
        name: parsed.name,
        qty: parsed.qty,
        unit: parsed.unit,
        onList,
        include: !onList,
        isEdited: false,
        isCustomAdded: false,
        _editing: false,
      };
    });
    let draft = JSON.parse(JSON.stringify(initialIngredients));

    const scaleSel = make("select", { ariaLabel: "Recipe serving size" },
      new Option(`½× (${Math.max(1, Math.round(baseServings * 0.5))} servings)`, "0.5"),
      new Option(`1× (${baseServings} servings)`, "1"),
      new Option(`1.5× (${Math.round(baseServings * 1.5)} servings)`, "1.5"),
      new Option(`2× (${baseServings * 2} servings)`, "2"),
      new Option(`4× (${baseServings * 4} servings)`, "4")
    );
    scaleSel.value = "1";

    const changeBanner = make("div", {
      className: "am-recipe-change-banner",
      style: "display:none;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;padding:.55rem .8rem;border-radius:12px;background:var(--card);border:1px solid var(--line);font-size:.82rem;font-weight:600;",
    });

    const subbar = make("div", { className: "am-recipe-subbar" });
    const checksBox = make("div", { className: "am-review-list" });
    const extrasChipsWrap = make("div", { className: "am-recipe-extras-chips" });

    function countChanges() {
      let count = 0;
      if (multiplier !== 1) count++;
      draft.forEach((d) => {
        if (d.isCustomAdded) count++;
        else if (d.isEdited) count++;
      });
      if (draft.length < initialIngredients.length) {
        count += (initialIngredients.length - draft.length);
      }
      return count;
    }

    function syncChangeBanner() {
      const changes = countChanges();
      if (changes > 0) {
        changeBanner.style.display = "flex";
        changeBanner.replaceChildren(
          make("span", {}, `Customised · `, make("strong", { textContent: `${changes} change${changes === 1 ? "" : "s"}` })),
          btn("Reset", () => {
            draft = JSON.parse(JSON.stringify(initialIngredients));
            multiplier = 1;
            scaleSel.value = "1";
            syncChangeBanner();
            drawChecks();
            toast("Reset recipe ingredients");
          }, "list-btn", { style: "min-height:48px;padding:.35rem .9rem;font-size:.8rem;border-radius:999px" })
        );
      } else {
        changeBanner.style.display = "none";
        changeBanner.replaceChildren();
      }
    }

    const syncAddLabel = () => {
      const buyCount = draft.filter((d) => d.include).length;
      const haveCount = draft.length - buyCount;
      const countText = haveCount > 0 ? `${buyCount} to buy · ${haveCount} at home` : `${buyCount} to buy`;
      const matchingStaples = draft.filter((d) => d.include && stapleRegex.test(d.name));
      const parts = [make("span", { className: "am-recipe-count", textContent: countText })];
      if (matchingStaples.length > 0) {
        parts.push(
          make("button", {
            type: "button",
            className: "am-recipe-staples-btn",
            textContent: `Untick ${matchingStaples.length} staple${matchingStaples.length === 1 ? "" : "s"}`,
            onclick: () => {
              matchingStaples.forEach((d) => { d.include = false; });
              drawChecks();
              toast(`Unticked ${matchingStaples.length} cupboard staple${matchingStaples.length === 1 ? "" : "s"}`);
            },
          })
        );
      }
      subbar.replaceChildren(...parts);
      if (opts.onDinnerPlanSave) {
        recipeAddBtn.textContent = buyCount ? `Save to 5-day plan (${buyCount} item${buyCount === 1 ? "" : "s"})` : "Save dinner to plan";
        recipeAddBtn.disabled = false;
      } else {
        recipeAddBtn.textContent = buyCount ? `Add ${buyCount} ingredient${buyCount === 1 ? "" : "s"} to list` : "Nothing to add";
        recipeAddBtn.disabled = buyCount === 0;
      }
    };

    const suggestions = ["Crusty bread", "Side salad", "Garlic bread", "Parmesan", "Sour cream", "Lemon"];
    const drawExtras = () => {
      extrasChipsWrap.replaceChildren(
        ...suggestions.map((extra) => {
          const already = draft.some((d) => d.name.toLowerCase() === extra.toLowerCase());
          return make("button", {
            type: "button",
            className: "list-btn am-extra-chip" + (already ? " added" : ""),
            textContent: already ? `✓ ${extra}` : `+ ${extra}`,
            onclick: () => {
              const existingIdx = draft.findIndex((d) => d.name.toLowerCase() === extra.toLowerCase());
              if (existingIdx !== -1) {
                if (draft[existingIdx].isCustomAdded) {
                  draft.splice(existingIdx, 1);
                  drawChecks();
                } else {
                  toast(`“${extra}” is already in this recipe`);
                }
                return;
              }
              draft.push({
                origName: extra,
                origQty: 1,
                origUnit: "each",
                name: extra,
                qty: 1,
                unit: "each",
                include: true,
                isEdited: false,
                isCustomAdded: true,
                _editing: false,
              });
              drawChecks();
            },
          });
        })
      );
    };

    const pencilSvg = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

    const STD_UNITS = [
      ["each", "each"], ["pack", "pack"], ["tin", "tin"], ["bottle", "bottle"],
      ["bag", "bag"], ["box", "box"], ["jar", "jar"], ["carton", "carton"],
      ["pint", "pint"], ["loaf", "loaf"], ["bunch", "bunch"], ["roll", "roll"],
      ["tub", "tub"], ["tray", "tray"], ["punnet", "punnet"],
      ["g", "g"], ["kg", "kg"], ["ml", "ml"], ["l", "litres"],
    ];
    const buildUnitSelect = (selectedUnit = "each", className = "am-add-unit", ariaLabel = "Unit") => {
      const sel = make("select", { className, ariaLabel });
      const norm = String(selectedUnit || "each").trim() || "each";
      STD_UNITS.forEach(([val, label]) => sel.append(new Option(label, val)));
      if (!STD_UNITS.some(([val]) => val === norm)) {
        sel.append(new Option(norm, norm));
      }
      sel.value = norm;
      return sel;
    };

    const drawChecks = () => {
      syncChangeBanner();
      drawExtras();
      checksBox.replaceChildren(
        ...draft.map((d, idx) => {
          if (d._editing) {
            const qtyIn = make("input", {
              type: "number",
              min: "0.1",
              step: "any",
              value: String(d.qty),
              inputMode: "decimal",
              className: "am-add-qty",
              ariaLabel: "Ingredient quantity",
            });
            let prevUnit = d.unit || "each";
            const unitIn = buildUnitSelect(prevUnit, "am-add-unit", "Ingredient unit");
            unitIn.onchange = () => {
              const nextUnit = unitIn.value;
              if (window.ShoppingCore && typeof ShoppingCore.convertQtyForUnitChange === "function") {
                const converted = ShoppingCore.convertQtyForUnitChange(Number(qtyIn.value) || 1, prevUnit, nextUnit);
                qtyIn.value = String(converted);
              }
              prevUnit = nextUnit;
            };
            const nameIn = make("input", {
              type: "text",
              value: d.name,
              style: "flex:1 1 100%;min-width:0;",
              ariaLabel: "Ingredient name",
            });
            const saveBtn = btn("Save", () => {
              const newName = nameIn.value.trim();
              const newQty = Number(qtyIn.value) || d.qty;
              const newUnit = unitIn.value || "each";
              if (!newName) return;
              d.name = newName;
              d.qty = newQty;
              d.unit = newUnit;
              d.isEdited = (d.name !== d.origName || d.qty !== d.origQty || d.unit !== d.origUnit);
              d._editing = false;
              drawChecks();
            }, "add-btn", { style: "min-height:48px;padding:.35rem .95rem;font-size:.84rem;border-radius:12px" });
            const cancelBtn = btn("Cancel", () => {
              d._editing = false;
              drawChecks();
            }, "list-btn", { style: "min-height:48px;padding:.35rem .9rem;font-size:.84rem;border-radius:12px" });

            return make("div", {
              className: "am-ingredient-edit-row",
              style: "display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;padding:.55rem 0;border-bottom:1px solid var(--line);",
            }, qtyIn, unitIn, nameIn, saveBtn, cancelBtn);
          }

          const scaled = Math.round(d.qty * multiplier * 100) / 100;
          const cb = make("input", { type: "checkbox", checked: d.include, ariaLabel: `Buy ${d.name}` });
          const rowEl = make("label", { className: "am-checkline" + (d.include ? "" : " is-have") });
          cb.onchange = () => {
            d.include = cb.checked;
            rowEl.classList.toggle("is-have", !d.include);
            syncAddLabel();
          };

          const unitLabel = d.unit && d.unit !== "each" ? `${d.unit} ` : "";
          const lineText = make("span", { className: "am-checkline-text" }, `${scaled} ${unitLabel}${d.name}`);

          const badges = [];
          if (d.onList) badges.push(make("span", { className: "am-badge est", textContent: "On list" }));
          if (d.isCustomAdded) badges.push(make("span", { className: "am-badge verified", textContent: "Added" }));
          else if (d.isEdited) badges.push(make("span", { className: "am-badge est", textContent: "Edited" }));

          const editBtn = make("button", {
            type: "button",
            className: "list-btn am-ing-icon-btn",
            ariaLabel: `Edit ${d.name}`,
            title: `Edit ${d.name}`,
            onclick: (e) => { e.preventDefault(); e.stopPropagation(); d._editing = true; drawChecks(); },
          });
          editBtn.innerHTML = pencilSvg;

          const delBtn = make("button", {
            type: "button",
            className: "list-btn danger am-ing-icon-btn",
            ariaLabel: `Remove ${d.name}`,
            title: `Remove ${d.name}`,
            textContent: "✕",
            onclick: (e) => { e.preventDefault(); e.stopPropagation(); draft.splice(idx, 1); drawChecks(); },
          });

          rowEl.append(cb, lineText, ...badges, editBtn, delBtn);
          return rowEl;
        })
      );
      syncAddLabel();
    };

    scaleSel.onchange = () => {
      multiplier = Number(scaleSel.value) || 1;
      drawChecks();
    };

    // Standard item searcher (reuses app's product catalog, staples, recipes, and live UK supermarket search)
    const addQtyInput = make("input", {
      className: "am-add-qty",
      type: "number",
      min: "0.1",
      step: "any",
      value: "1",
      inputMode: "decimal",
      ariaLabel: "Quantity",
    });
    let addPrevUnit = "each";
    const addUnitSelect = buildUnitSelect("each", "am-add-unit", "Unit");
    addUnitSelect.onchange = () => {
      const nextUnit = addUnitSelect.value;
      if (window.ShoppingCore && typeof ShoppingCore.convertQtyForUnitChange === "function") {
        addQtyInput.value = String(ShoppingCore.convertQtyForUnitChange(Number(addQtyInput.value) || 1, addPrevUnit, nextUnit));
      }
      addPrevUnit = nextUnit;
    };
    const recipeAddMount = make("div");
    const recipeQtyRow = make("div", { className: "am-recipe-add-row" }, addQtyInput, addUnitSelect);

    const commitIngredient = (rawName, overrideUnit = "") => {
      const name = String(rawName || "").trim();
      if (!name) return false;
      const qty = Math.max(0.1, Number(addQtyInput.value) || 1);
      const unit = addUnitSelect.value || overrideUnit || "each";
      const dup = typeof ProductCatalog !== "undefined" && typeof ProductCatalog.isDuplicateEntry === "function"
        ? ProductCatalog.isDuplicateEntry(name, draft, ShoppingCore?.normalizeName)
        : draft.some((d) => d.name.toLowerCase() === name.toLowerCase());
      if (dup) {
        toast(`“${name}” is already in this recipe`);
        return false;
      }
      draft.push({
        origName: name,
        origQty: qty,
        origUnit: unit,
        name,
        qty,
        unit,
        include: true,
        isEdited: false,
        isCustomAdded: true,
        _editing: false,
      });
      addQtyInput.value = "1";
      addUnitSelect.value = "each";
      addPrevUnit = "each";
      drawChecks();
      toast(`Added “${name}”`);
      return true;
    };

    window.AisleAddProduct?.mount?.({
      container: recipeAddMount,
      compact: true,
      includeRecipes: true,
      includeUsage: true,
      openOnFocus: true,
      targetLabel: "recipe",
      extraControls: recipeQtyRow,
      placeholder: "Search products or ingredients, e.g. chicken",
      ariaLabel: "Search products or ingredients",
      getExistingItems: () => draft,
      onAddProduct: (product, name) => commitIngredient(name, product?.unit || product?.quantity || ""),
      onAddCustom: (typed) => commitIngredient(typed),
    });

    const addCustomRow = make("div", { className: "am-recipe-add-box" },
      make("div", { className: "am-recipe-add-title", textContent: "+ Add an ingredient" }),
      make("div", { className: "am-recipe-add-grid" }, recipeAddMount)
    );

    const suggestionChips = make("div", { className: "am-recipe-extras" },
      make("span", { className: "am-recipe-extras-label", textContent: "Optional extras" }),
      extrasChipsWrap
    );

    drawChecks();

    if (staticIngredientsUl) staticIngredientsUl.classList.add("am-recipe-hidden");
    if (staticIngredientsH4 && staticIngredientsH4.tagName === "H4") staticIngredientsH4.classList.add("am-recipe-hidden");

    const controls = make("div", { id: "amRecipeControls", className: "add-panel" },
      make("div", { className: "am-recipe-top-bar" },
        make("h4", { textContent: "Ingredients" }),
        scaleSel
      ),
      make("p", { className: "am-recipe-helper", textContent: "Untick anything you already have in your cupboard or fridge." }),
      changeBanner,
      subbar,
      checksBox,
      addCustomRow,
      suggestionChips
    );
    if (staticIngredientsH4) staticIngredientsH4.before(controls);
    else recipeAddBtn.before(controls);

    recipeAddBtn.onclick = () => {
      const chosen = draft.filter((d) => d.include);
      if (!chosen.length && !opts.onDinnerPlanSave) {
        toast("Select at least one ingredient to add.");
        return;
      }

      // If opened from 5-day dinner plan, commit back to the dinner plan!
      if (typeof opts.onDinnerPlanSave === "function") {
        opts.onDinnerPlanSave({
          ...meal,
          ingredients: draft.map((d) => ({
            name: d.name,
            qty: d.qty * multiplier,
            unit: d.unit,
            include: d.include,
            inCupboard: !d.include,
          })),
          servings: Math.round(baseServings * multiplier),
          isCustomized: true,
        });
        if (recipeDialog.open) recipeDialog.close();
        toast(`Updated “${meal.name}” in your 5-day dinners!`);
        return;
      }

      const openPicker = () => openRecipeListPicker(meal, {
        chosenItems: chosen,
        multiplier,
        onComplete: () => {
          if (recipeDialog.open) recipeDialog.close();
        },
      });

      const activeDiet = Array.isArray(store.dietaryRequirements) ? store.dietaryRequirements : [];
      if (activeDiet.length && ShoppingCore.applyDietaryRestrictions) {
        const evalRes = ShoppingCore.applyDietaryRestrictions(
          { ...meal, ingredients: chosen.map((d) => ({ name: d.name })) },
          activeDiet
        );
        if (!evalRes.allowed) {
          const reasons = [];
          if (evalRes.violations?.length) {
            reasons.push(`Not suitable for ${evalRes.violations.join(", ")}.`);
          }
          if (evalRes.unknownIngredients?.length) {
            reasons.push(`Unverified ingredients: ${evalRes.unknownIngredients.slice(0, 4).join(", ")}.`);
          }
          reasons.push(evalRes.checkLabelNote || "Always check the label.");
          showConfirm("Dietary warning", reasons.join(" "), "Add anyway", openPicker, true);
          return;
        }
      }
      openPicker();
    };
  };

  // ---------- 9. ANDROID BACK & EXIT CONFIRMATION DIALOG ----------
  const exitDialog = make("dialog", { id: "exitDialog", className: "am-dialog" });
  exitDialog.setAttribute("aria-labelledby", "exitDialogTitle");
  exitDialog.append(
    make("h3", { id: "exitDialogTitle", textContent: "Exit AisleAgent?" }),
    make("p", { className: "catalog-status", textContent: "Are you sure you want to close AisleAgent?" }),
    make("div", { className: "am-exit-actions" },
      btn("Cancel", () => exitDialog.close(), "list-btn"),
      btn("Exit", () => {
        exitDialog.close();
        if (native.exitApp) native.exitApp();
        else toast("You can safely close this tab.");
      }, "add-btn")
    )
  );
  document.body.append(exitDialog);

  const prevAppBack = window.appBack;
  window.appBack = () => {
    if (window.AisleMateLiveScan?.isActive?.()) { window.AisleMateLiveScan.stop(); return true; }
    if (activeRewardOverlay) { skipRewardOffer(); return true; }
    if (activeFeatureOverlay) { cancelFeatureOverlay(); return true; }
    const openInterstitial = document.querySelector(".am-interstitial-overlay");
    if (openInterstitial) {
      const dismissBtn = openInterstitial.querySelector(".am-popup-close, .am-interstitial-skip");
      if (dismissBtn) dismissBtn.click();
      else openInterstitial.remove();
      return true;
    }
    if (!shoutOverlay.hidden) { hideShoutOverlay(); return true; }
    if (listLogDialog.open) { listLogDialog.close(); return true; }
    if (recipeLeaveDialog.open) { recipeLeaveDialogPendingDest = ""; recipeLeaveDialog.close(); return true; }
    if (firstRecipeAddDialog.open) { firstRecipeAddDialog.close(); return true; }
    if (confirmDialog.open) { confirmDialog.close(); return true; }
    if (itemActionDialog.open) { itemActionDialog.close(); return true; }
    if (recipeListDialog.open) { recipeListDialog.close(); return true; }
    if (forgotDialog.open) { forgotDialog.close(); return true; }
    if (finishShopDialog.open) { finishShopDialog.close(); return true; }
    if (shareDialog.open) { shareDialog.close(); return true; }
    if (barcodeDialog.open) { closeBarcodeScanner(); return true; }
    if (voiceDialog.open) { try { speechRec?.stop(); } catch {} voiceDialog.close(); return true; }
    if (editDialog.open) { editDialog.close(); return true; }
    if (aisleDialog.open) { aisleDialog.close(); return true; }
    if (shopDialog.open) { shopDialog.close(); return true; }
    if (shopSwitchDialog.open) { shopSwitchDialog.close(); return true; }
    if (listRenameDialog.open) { listRenameDialog.close(); return true; }
    if (templateEditDialog.open) { templateEditDialog.close(); return true; }
    if (templatesDialog.open) { templatesDialog.close(); return true; }
    if (privacyPolicyDialog.open) { privacyPolicyDialog.close(); return true; }
    if (exitDialog.open) { exitDialog.close(); return true; }
    if ($("#photoDialog") && !$("#photoDialog").hidden) { $("#photoCancel")?.click(); return true; }
    if (typeof prevAppBack === "function") {
      if (document.querySelector("dialog[open]")) return prevAppBack();
      if (document.body.classList.contains("in-aisle") && !viewTour.hidden) {
        clearAutoSkip();
        aisleIndex = -1;
        refreshCurrent();
        return true;
      }
      if (prevAppBack()) return true;
    }
    exitDialog.showModal();
    return true;
  };

  // Refresh enhanced panels when switching views or lists
  const prevShow = showView;
  showView = (which) => {
    clearAutoSkip();
    hideShoutOverlay();
    prevShow(which);
    syncAddItemsReview();
    syncStoreSelects();
    syncAisleDropdowns();
    if (which === "tour") {
      hydrateListSectionsForStore(activeList(), activeStoreId(), { reApplyOverrides: false });
      refreshCurrent();
    }
    if (which === "list") {
      addPanelOpen = false;
      hydrateListSectionsForStore(activeList(), activeStoreId(), { reApplyOverrides: false });
      syncAddDrawer();
      renderBudgetBar();
      renderUsualsCard();
      renderFavouritesBar();
      renderFullList();
    }
    if (which === "lists") {
      renderStorePanel();
      renderListsManager();
      renderTemplatesPanels();
    }
    updateStickyTotalBar();
  };

  // Keep newly created / switched lists synced with their shop's custom aisles
  const prevSwitchList = switchList;
  switchList = (id) => {
    clearAutoSkip();
    lastSummaryListKey = "";
    addPanelOpen = false;
    prevSwitchList(id);
    const sid = activeStoreId();
    hydrateListSectionsForStore(activeList(), sid, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
    syncAddDrawer();
    renderBudgetBar();
    renderUsualsCard();
    renderFavouritesBar();
    renderFullList();
    refreshCurrent();
  };

  // Keep newly created / template-overwritten lists synced with custom shop aisles & refreshed UI
  const syncAfterListLoad = (e) => {
    const created = e?.detail?.list || activeList();
    const sid = created?.storeId || activeStoreId();
    addPanelOpen = false;
    hydrateListSectionsForStore(created, sid, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
    syncAddDrawer();
    renderBudgetBar();
    renderUsualsCard();
    renderFavouritesBar();
    renderFullList();
    refreshCurrent();
    renderTemplatesPanels();
    syncSettingSubtitles();
  };
  window.addEventListener("aislemate-list-created", syncAfterListLoad);
  window.addEventListener("aislemate-template-loaded", syncAfterListLoad);
  window.addEventListener("aislemate-templates-updated", () => {
    renderTemplatesPanels();
    syncSettingSubtitles();
  });

  window.addEventListener("aislemate-fsd-updated", () => {
    updateHeader();
    refreshCurrent();
    if (!viewList.hidden) renderFullList();
  });
  window.addEventListener("aislemate-fsd-aisle-snap", (e) => {
    const snap = e?.detail;
    if (snap?.aisleId) {
      window._amLiveDetectedAisleId = snap.aisleId;
      if (!viewTour.hidden && aisleIndex < 0) refreshCurrent();
    }
  });

  // ---------- FIRST-LAUNCH HOW-TO GUIDE WALKTHROUGH ----------
  const ONBOARDING_SEEN_KEY = "aislemate-onboarding-seen-v1";
  const ONBOARDING_STEPS = [
    { id: "welcome", title: "Welcome to AisleAgent" },
    { id: "food", title: "Food preferences" },
    { id: "app", title: "App choices" },
  ];
  const onboardingDialog = make("dialog", {
    id: "amOnboardingDialog",
    className: "am-dialog am-guide-dialog",
    ariaLabelledby: "amGuideTitle",
  });
  document.body.append(onboardingDialog);

  function markOnboardingSeen(kind) {
    try { localStorage.setItem(ONBOARDING_SEEN_KEY, "1"); } catch {}
    if (kind === "skip") window.AisleAnalytics?.track?.("onboarding_skipped");
    else window.AisleAnalytics?.track?.("onboarding_finished");
  }

  function prefOn(key, fallbackOn = true) {
    try {
      const v = localStorage.getItem(key);
      if (v === "0") return false;
      if (v === "1") return true;
    } catch {}
    return fallbackOn;
  }
  function setPrefFlag(key, on) {
    try { localStorage.setItem(key, on ? "1" : "0"); } catch {}
  }
  function makePrefChip(label, selected, onToggle) {
    const chip = make("button", {
      type: "button",
      className: `am-onb-chip${selected ? " on" : ""}`,
      textContent: selected ? `✓ ${label}` : label,
    });
    chip.setAttribute("aria-pressed", String(selected));
    chip.setAttribute("aria-label", `${label}, ${selected ? "selected" : "not selected"}`);
    chip.onclick = onToggle;
    return chip;
  }
  function makePrefToggle(label, key, subtext) {
    const on = prefOn(key, true);
    const row = make("button", { type: "button", className: "am-onb-toggle" });
    row.setAttribute("role", "switch");
    row.setAttribute("aria-checked", String(on));
    row.setAttribute("aria-label", `${label}, ${on ? "on" : "off"}`);
    const sw = make("span", { className: `am-onb-switch${on ? " on" : ""}` }, make("i"));
    row.append(make("span", { textContent: label }), sw);
    row.onclick = () => {
      const next = row.getAttribute("aria-checked") !== "true";
      setPrefFlag(key, next);
      if (key === "aislemate-scan-sharing-v1") {
        if (window.AisleHouseholdSync?.setScanSharingPref) window.AisleHouseholdSync.setScanSharingPref(next);
        else window.dispatchEvent(new CustomEvent("aislemate-scan-sharing-changed", { detail: { on: next, enabled: next } }));
      }
      renderOnboardingStep();
    };
    const wrap = make("div", {}, row);
    if (subtext) wrap.append(make("p", { className: "am-onb-sub", textContent: subtext }));
    return wrap;
  }

  let onboardingStep = 0;
  function renderOnboardingStep() {
    const total = ONBOARDING_STEPS.length;
    onboardingStep = Math.max(0, Math.min(total - 1, onboardingStep));
    const data = ONBOARDING_STEPS[onboardingStep];
    const isFirst = onboardingStep === 0;
    const isLast = onboardingStep === total - 1;
    if (isFirst) window.AisleAnalytics?.track?.("onboarding_started");

    const kickers = ["WELCOME TO AISLEAGENT", "FOOD PREFERENCES", "APP CHOICES"];
    const headlines = ["Plan. Shop. Cook.", "What do you eat?", "Make it yours."];
    const body = make("div", { className: "am-onb-body" });
    body.append(
      make("div", { className: "am-onb-kicker", textContent: kickers[onboardingStep] }),
      make("h3", { id: "amGuideTitle", className: "am-onb-headline", textContent: headlines[onboardingStep], tabIndex: -1 })
    );

    if (onboardingStep === 0) {
      body.append(
        make("p", { className: "am-onb-lead", textContent: "Plan. Shop. Cook." }),
        make("p", { className: "am-onb-lead", textContent: "Pick meals, shop the list, then cook from Ready to cook." }),
        make("p", { className: "am-onb-lead", textContent: "Set your preferences now, or skip and do it later in Settings." }),
        make("div", { className: "am-onb-stats" },
          make("div", { className: "am-onb-stat", textContent: "🍝 Plan the week's dinners" }),
          make("div", { className: "am-onb-stat", textContent: "🛒 Shop once, aisle by aisle" }),
          make("div", { className: "am-onb-stat", textContent: "🍳 Cook when the shop is done" })
        )
      );
    } else if (onboardingStep === 1) {
      const dietWrap = make("div", { className: "am-onb-chips" });
      const reqs = ShoppingCore.DIETARY_REQUIREMENTS || {};
      const allergyIds = ["nut-free", "gluten-free", "dairy-free", "egg-free", "lactose-free"];
      const lifestyleIds = Object.keys(reqs).filter((id) => !allergyIds.includes(id));
      const toggleDiet = (id) => {
        store.dietaryRequirements = store.dietaryRequirements || [];
        const i = store.dietaryRequirements.indexOf(id);
        if (i >= 0) store.dietaryRequirements.splice(i, 1);
        else store.dietaryRequirements.push(id);
        saveStore();
        if (typeof renderDietaryRequirements === "function") renderDietaryRequirements();
        renderOnboardingStep();
      };
      lifestyleIds.forEach((id) => {
        const selected = (store.dietaryRequirements || []).includes(id);
        dietWrap.append(makePrefChip(reqs[id].label || id, selected, () => toggleDiet(id)));
      });
      body.append(make("p", { className: "am-onb-label", textContent: "Lifestyle diets" }), dietWrap);
      const allergyWrap = make("div", { className: "am-onb-chips" });
      allergyIds.forEach((id) => {
        if (!reqs[id]) return;
        const selected = (store.dietaryRequirements || []).includes(id);
        allergyWrap.append(makePrefChip(reqs[id].label || id, selected, () => toggleDiet(id)));
      });
      body.append(make("p", { className: "am-onb-label", textContent: "Allergies to avoid" }), allergyWrap);
      const dislikeWrap = make("div", { className: "am-onb-chips" });
      const catalog = typeof ShoppingCore.flattenCatalog === "function" ? ShoppingCore.flattenCatalog() : [];
      const dislikeItems = catalog.filter((item) => item.parent !== "Cuisines" && item.parent !== "Cooking methods").slice(0, 12);
      dislikeItems.forEach((item) => {
        const id = typeof item === "string" ? item : (item.id || item.name);
        const label = typeof item === "string" ? item : (item.name || item.label || id);
        if (!id) return;
        store.preferences = store.preferences || {};
        store.preferences.ingredients = store.preferences.ingredients || {};
        const selected = store.preferences.ingredients[id] === "DISLIKE";
        dislikeWrap.append(makePrefChip(label, selected, () => {
          store.preferences.ingredients[id] = selected ? "NEUTRAL" : "DISLIKE";
          saveStore();
          renderOnboardingStep();
        }));
      });
      if (dislikeWrap.childNodes.length) {
        body.append(make("p", { className: "am-onb-label", textContent: "Dislikes" }), dislikeWrap);
      }
      let hh = "4";
      try { hh = localStorage.getItem("aislemate-household-size-v1") || "4"; } catch {}
      const hhWrap = make("div", { className: "am-onb-chips" });
      [["2", "2"], ["3", "3"], ["4", "4"], ["5", "5+"]].forEach(([val, lab]) => {
        hhWrap.append(makePrefChip(lab, hh === val, () => {
          try { localStorage.setItem("aislemate-household-size-v1", val); } catch {}
          renderOnboardingStep();
        }));
      });
      body.append(make("p", { className: "am-onb-label", textContent: "Household size" }), hhWrap);
      const storeSel = make("select", { className: "am-onb-store", ariaLabel: "Usual supermarket" });
      const src = $("#supermarketSelect");
      if (src) [...src.options].forEach((opt) => {
        if (opt.value && opt.value !== "__manage__") storeSel.add(new Option(opt.textContent, opt.value));
      });
      storeSel.value = src?.value && src.value !== "__manage__" ? src.value : storeSel.value;
      storeSel.onchange = () => {
        if (src) { src.value = storeSel.value; src.dispatchEvent(new Event("change")); }
        try { localStorage.setItem(window.AisleMateKeys?.SHOP_KEY || "aislemate-store-id", storeSel.value); } catch {}
      };
      body.append(make("p", { className: "am-onb-label", textContent: "Usual supermarket" }), storeSel);
    } else {
      body.append(
        makePrefToggle("Scanner sounds", "aislemate-scanner-sounds-v1"),
        makePrefToggle("Keep screen awake while shopping", "aislemate-keep-awake-v1"),
        makePrefToggle("Share anonymous scan data", "aislemate-scan-sharing-v1", "Helps build the barcode database. Only the barcode and product details are shared — never your name, lists or location. Only works when signed in.")
      );
      const alreadyGuest = Boolean(window.AisleHouseholdSync?.isGuestMode?.());
      if (!alreadyGuest) {
        const signInBtn = btn("Sync and share lists", () => {
          window.AisleHouseholdSync?.signInWithGoogle?.() || window.AisleHouseholdSync?.openSignInGate?.();
          finishGuide();
        }, "add-btn am-onb-signin");
        const guestBtn = btn("Continue without account", () => {
          window.AisleHouseholdSync?.enterGuestMode?.();
          finishGuide();
        }, "list-btn am-onb-guest");
        body.append(make("div", { className: "am-onb-auth" }, signInBtn, guestBtn));
      }
    }

    const dots = make("div", { className: "am-guide-dots", ariaHidden: "true" },
      ...ONBOARDING_STEPS.map((_, idx) => make("span", {
        className: `am-guide-dot${idx === onboardingStep ? " active" : ""}`,
      }))
    );
    const skipGuide = () => {
      markOnboardingSeen("skip");
      if (onboardingDialog.open) onboardingDialog.close();
    };
    const finishGuide = () => {
      markOnboardingSeen("finish");
      if (onboardingDialog.open) onboardingDialog.close();
    };
    const nextBtn = btn(
      isFirst ? "Get started" : (isLast ? "Finish" : "Next"),
      () => {
        if (isLast) finishGuide();
        else { onboardingStep++; renderOnboardingStep(); }
      },
      "add-btn"
    );
    onboardingDialog.replaceChildren(
      make("div", { className: "am-onb-sr", textContent: `Step ${onboardingStep + 1} of ${total}` }),
      body,
      dots,
      make("div", { className: "am-guide-foot" },
        btn("Skip", skipGuide, "am-guide-skip"),
        ...(isFirst ? [] : [btn("Back", () => { onboardingStep--; renderOnboardingStep(); }, "list-btn")]),
        nextBtn
      )
    );
    onboardingDialog.querySelector(".am-onb-headline")?.focus();
  }

  function openOnboardingGuide(startAt = 0) {
    onboardingStep = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(startAt) || 0));
    renderOnboardingStep();
    if (!onboardingDialog.open) onboardingDialog.showModal();
  }
  window._amOpenHowToGuide = openOnboardingGuide;

  onboardingDialog.addEventListener("cancel", () => {
    markOnboardingSeen("skip");
  });
  onboardingDialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (onboardingStep < ONBOARDING_STEPS.length - 1) {
        onboardingStep++;
        renderOnboardingStep();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (onboardingStep > 0) {
        onboardingStep--;
        renderOnboardingStep();
      }
    }
  });
  let guideSwipeX = null;
  onboardingDialog.addEventListener("touchstart", (e) => {
    guideSwipeX = e.touches?.length === 1 ? e.touches[0].clientX : null;
  }, { passive: true });
  onboardingDialog.addEventListener("touchend", (e) => {
    if (guideSwipeX === null || !e.changedTouches?.length) return;
    const dx = e.changedTouches[0].clientX - guideSwipeX;
    guideSwipeX = null;
    if (Math.abs(dx) < 48) return;
    if (dx < 0 && onboardingStep < ONBOARDING_STEPS.length - 1) {
      onboardingStep++;
      renderOnboardingStep();
    } else if (dx > 0 && onboardingStep > 0) {
      onboardingStep--;
      renderOnboardingStep();
    }
  }, { passive: true });

  // Initial render
  syncAddDrawer();
  renderBudgetBar();
  renderUsualsCard();
  renderFavouritesBar();
  renderFullList();
  refreshCurrent();
  renderReadyToCookStrip();
  syncListFooterActions();
  syncBackupPanelVisibility();
  renderStorePanel();
  renderTemplatesPanels();
  syncSettingSubtitles();

  window.addEventListener("aislemate-cloud-state-changed", () => {
    syncBackupPanelVisibility();
    syncListFooterActions();
    renderFavouritesBar();
    renderStorePanel();
    renderTemplatesPanels();
    syncSettingSubtitles();
  });

  // Auto-open How-to guide on user's very first launch (after sign-in gate unlocks)
  function maybeOpenOnboardingGuide() {
    try {
      if (localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1") {
        setTimeout(() => {
          if (!hasOpenBlockingDialog() && localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1") {
            openOnboardingGuide(0);
          }
        }, 180);
      }
    } catch {}
  }
  maybeOpenOnboardingGuide();
  window.addEventListener("aislemate-auth-unlocked", maybeOpenOnboardingGuide);

  // Android home-screen shortcut navigation ("scan" | "add" | "list") — works as guest & offline.
  function runAppShortcut(action) {
    const clean = String(action || "").trim().toLowerCase();
    if (!clean) return;
    if (clean === "scan") {
      if (window.AisleMateLiveScan?.open) {
        try { window.AisleMateLiveScan.open(); return; } catch {}
      }
      if (typeof openBarcodeScanner === "function") {
        openBarcodeScanner();
      }
      return;
    }
    if (clean === "list") {
      if (typeof showView === "function") showView("list");
      switchListSubtab("list");
      return;
    }
    if (clean === "add") {
      if (typeof showView === "function") showView("list");
      switchListSubtab("add", { focusSearch: true });
    }
  }
  window.addEventListener("aislemate-shortcut", (e) => {
    runAppShortcut(e?.detail?.action);
  });
  if (window.__amPendingShortcut) {
    const pending = window.__amPendingShortcut;
    window.__amPendingShortcut = "";
    setTimeout(() => runAppShortcut(pending), 220);
  }
})();

