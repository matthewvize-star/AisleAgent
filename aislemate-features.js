/* AisleMate feature layer: custom shops & full per-shop aisle editor,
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
  ];
  const BASE_STORE_IDS = new Set(BASE_STORES.map((s) => s.id));

  // Safe store extensions (never deletes existing user data)
  store.aisleOverrides = store.aisleOverrides && typeof store.aisleOverrides === "object" ? store.aisleOverrides : {};
  store.storeLayouts = store.storeLayouts && typeof store.storeLayouts === "object" ? store.storeLayouts : {};
  store.storeAisles = store.storeAisles && typeof store.storeAisles === "object" ? store.storeAisles : {};
  store.customStores = Array.isArray(store.customStores) ? store.customStores : [];
  store.favourites = Array.isArray(store.favourites) ? store.favourites : [];
  store.barcodes = store.barcodes && typeof store.barcodes === "object" ? store.barcodes : {};
  store.budgets = store.budgets && typeof store.budgets === "object" ? store.budgets : {};

  let listFilterQuery = "";
  let budgetEditing = false;
  let compactMode = localStorage.getItem("aislemate-compact") === "1";
  const collapsedAisles = new Set(
    (() => {
      try {
        const raw = JSON.parse(localStorage.getItem("aislemate-collapsed") || "[]");
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    })()
  );

  function saveCollapsed() {
    try { localStorage.setItem("aislemate-collapsed", JSON.stringify([...collapsedAisles])); } catch {}
  }

  // ---------- STORES & PER-SHOP CUSTOM AISLES ----------
  function defaultAisleDefs() {
    return AISLE_TEMPLATE.map((a) => ({ id: a.id, title: a.title, tip: a.tip || "" }));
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

  function getStoreAisles(storeId = activeStoreId()) {
    const saved = store.storeAisles?.[storeId];
    if (Array.isArray(saved) && saved.length) {
      return saved
        .filter((a) => a && a.id && a.title)
        .map((a) => ({ id: String(a.id), title: String(a.title), tip: String(a.tip || "") }));
    }
    // Seamlessly upgrade any earlier reorder-only storeLayouts[storeId]
    const base = defaultAisleDefs();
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
          const res = ShoppingCore.resolveAisleForStore(it.name, [], storeId, store.aisleOverrides);
          if (res.verified && validIds.has(res.aisleId)) {
            destId = res.aisleId;
            verified = true;
          } else {
            verified = Boolean(store.aisleOverrides?.[storeId]?.[ShoppingCore.normalizeName(it.name)] && validIds.has(destId));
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
    if (aisleIndex >= list.sections.length) aisleIndex = -1;
  }

  function syncStoreSelects() {
    if (!supermarketSelect) return;
    const current = activeStoreId();
    supermarketSelect.replaceChildren(
      ...allStores().map((s) => new Option(s.name + (s.builtIn ? "" : " (custom)"), s.id))
    );
    if (allStores().some((s) => s.id === current)) supermarketSelect.value = current;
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
    try { localStorage.setItem("tesco-supermarket", nextId); } catch {}
    hydrateListSectionsForStore(list, nextId, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
    redrawAll();
    renderStorePanel();
    if (!silent) toast(`Switched to ${activeStoreName(nextId)}`);
  }

  // Ensure initial active list uses its saved store's customised aisles
  {
    const initSid = activeStoreId();
    activeList().storeId = initSid;
    selectedSupermarket = initSid;
    hydrateListSectionsForStore(activeList(), initSid, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
  }

  // Toast helper
  let toastTimer;
  function toast(text, undo) {
    let box = $("#toast");
    if (!box) {
      box = make("div", { id: "toast", hidden: true, role: "status" });
      document.body.append(box);
    }
    box.replaceChildren(
      make("span", { textContent: text }),
      ...(undo ? [btn("Undo", () => { undo(); box.hidden = true; }, "")] : [])
    );
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 5200);
  }

  // Unified non-blocking confirmation modal (replaces all native browser confirm() popups)
  const confirmDialog = make("dialog", { id: "amConfirmDialog", className: "am-dialog" });
  confirmDialog.setAttribute("aria-labelledby", "amConfirmTitle");
  document.body.append(confirmDialog);

  function showConfirm(title, message, confirmLabel, onConfirm, danger = false) {
    confirmDialog.replaceChildren(
      make("h3", { id: "amConfirmTitle", textContent: title }),
      make("p", { className: "catalog-status", textContent: message, style: "font-size:.92rem;color:var(--ink)" }),
      make("div", { className: "am-exit-actions" },
        btn("Cancel", () => confirmDialog.close(), "list-btn"),
        btn(confirmLabel || "Confirm", () => {
          confirmDialog.close();
          onConfirm?.();
        }, danger ? "list-btn danger-solid" : "add-btn")
      )
    );
    confirmDialog.showModal();
  }
  window._amConfirm = showConfirm;
  window._amDeleteList = (list) => {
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
        store.lists = store.lists.filter((l) => l.id !== list.id);
        if (store.activeId === list.id) store.activeId = store.lists[0].id;
        aisleIndex = -1;
        saveStore();
        syncStoreSelects();
        syncAisleDropdowns();
        renderListsManager();
        redrawAll();
        toast(`Deleted “${list.name}”`, () => {
          store.lists = JSON.parse(snapshot);
          store.activeId = prevActive;
          saveStore();
          syncStoreSelects();
          syncAisleDropdowns();
          renderListsManager();
          redrawAll();
        });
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
    const key = ShoppingCore.normalizeName(item.name);
    const rep = REPORTED_PRICES[key];
    if (rep && rep.count >= 2) return { unit: rep.price, source: "reported" };
    const low = String(item.name || "").toLowerCase();
    const hit = PRICE_GUESS.find(([rx]) => rx.test(low));
    const fallback = hit ? hit[1] : AISLE_PRICE_DEFAULT[item.aisleId || ShoppingCore.assignAisle(item.name)] || 1.5;
    return { unit: fallback, source: "estimate" };
  }
  function packCount(item) {
    const u = String(item.unit || "each").toLowerCase();
    return ["g", "ml", "pinch"].includes(u) ? 1 : Math.max(1, Math.ceil(Number(item.qty) || 1));
  }
  function itemTotalCost(item) {
    const p = estimatePrice(item);
    return { total: p.unit * packCount(item), source: p.source };
  }
  function basketTotal() {
    return sections().flatMap((s) => s.items.map((it) => ({ ...it, aisleId: s.id })))
      .reduce((sum, it) => sum + itemTotalCost(it).total, 0);
  }
  function isAisleVerified(itemName, storeId = activeStoreId()) {
    const norm = ShoppingCore.normalizeName(itemName);
    return Boolean(store.aisleOverrides?.[storeId]?.[norm]);
  }
  function resolveAisle(name, categories = [], storeId = activeStoreId()) {
    const res = ShoppingCore.resolveAisleForStore(name, categories, storeId, store.aisleOverrides);
    const defs = getStoreAisles(storeId);
    if (defs.some((a) => a.id === res.aisleId)) return res;
    const fallback = defs.some((a) => a.id === "other") ? "other" : defs[defs.length - 1]?.id || "other";
    return { aisleId: fallback, verified: false };
  }
  function addSmartItems(entries) {
    const sid = activeStoreId();
    const defs = getStoreAisles(sid);
    const validIds = new Set(defs.map((a) => a.id));
    const fallback = validIds.has("other") ? "other" : defs[defs.length - 1]?.id || "other";
    const prepared = entries.map((e) => {
      const resolved = e.aisleId && validIds.has(e.aisleId)
        ? { aisleId: e.aisleId, verified: Boolean(e.verified) }
        : resolveAisle(e.name, [], sid);
      return {
        qty: 1,
        unit: "each",
        ...e,
        aisleId: validIds.has(resolved.aisleId) ? resolved.aisleId : fallback,
        aisleVerified: resolved.verified,
      };
    });
    mergeIntoList(activeList(), prepared);
    persistDone();
    redrawAll();
  }
  function redrawAll() {
    saveStore();
    updateHeader();
    renderBudgetBar();
    renderFavouritesBar();
    renderFullList();
    refreshCurrent();
  }

  // Material 3 adaptive Light & Dark theme — Emerald Forest / Soft Mint / Warm Amber / Soft Off-White
  const style = make("style", {
    textContent: `
      :root{
        color-scheme:light dark;
        --bg:#FBFDFA;--card:#FFFFFF;--paper:#EFF4F0;--ink:#111E17;--muted:#55645C;--line:#DCE5DE;
        --primary:#146B46;--head:#146B46;--leaf:#146B46;--good:#146B46;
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
          --primary:#7BD8AB;--head:#7BD8AB;--leaf:#7BD8AB;--good:#7BD8AB;
          --primary-btn:#146B46;--primary-btn-fg:#FFFFFF;
          --mint:#1C4433;--on-mint:#D2ECD9;--accent:#1C4433;--lime:#F2B463;
          --amber:#F2B463;--amber-soft:#4A2F0A;--on-amber-soft:#FBDCA9;
          --red:#FFB4AB;--danger-bg:#531D1A;
          --hero-bg:#16211C;--hero-border:#2A3932;--hero-fg:#EDF3EF;--hero-muted:#9FB0A6;
          --toast-bg:#1C4433;--toast-fg:#EDF3EF;--toast-accent:#F2B463;
          --shadow:0 8px 28px rgba(0,0,0,.32);
        }
      }

      html body{background:var(--bg)!important;color:var(--ink)!important;font-family:Figtree,system-ui,-apple-system,sans-serif}
      header{background:var(--bg)!important;color:var(--ink)!important;border-bottom:1px solid var(--line)!important}
      header h1{color:var(--ink)!important}
      #listName,.list-switch{background:var(--paper)!important;border-color:var(--line)!important;color:var(--primary)!important}
      .list-switch:hover{background:var(--mint)!important}
      .header-progress .progress{background:var(--line)!important}
      .header-progress .progress>*{background:var(--primary)!important}

      #app :is(.add-panel,.section-card,.lists-panel){background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important;box-shadow:var(--shadow)!important}
      #app :is(input:not([type=checkbox]),select,textarea){background:var(--paper)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
      #app :is(.add-btn,.nav-btn){background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border:0!important}
      #app :is(.list-btn,.chips button),#app .nav-btn.secondary{background:var(--card)!important;color:var(--primary)!important;border:1.5px solid var(--line)!important}
      #app .list-btn.primary{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:var(--primary-btn)!important}
      #app .list-btn.danger{color:var(--red)!important;border-color:color-mix(in srgb,var(--red) 45%,transparent)!important;background:var(--card)!important}
      #app .ghost-btn{color:var(--muted)!important;border-color:var(--line)!important}
      #app .camera-btn{background:var(--card)!important;color:var(--ink)!important;border:1.5px solid var(--line)!important}
      #app .qty-btn{background:var(--paper)!important;color:var(--ink)!important}
      .item-name .qty{background:var(--mint)!important;color:var(--on-mint)!important}
      label.item{border-color:var(--line)!important}
      input[type=checkbox]{border-color:var(--muted)!important;background:transparent}
      input:checked{border-color:var(--primary-btn)!important;background:var(--primary-btn)!important}
      .catalog-result,.meal-card,.preference-category,.preference-ingredient button,.list-choice,#listChooser .list-choice{background:var(--card)!important;color:var(--ink)!important;border-color:var(--line)!important}
      .catalog-image-placeholder,.meal-placeholder{background:var(--paper)!important;color:var(--muted)!important}
      .preference-ingredient button.active{background:var(--primary-btn)!important;color:#fff!important;border-color:var(--primary-btn)!important}
      #listChoices .list-choice.current{background:var(--mint)!important;border-color:var(--primary)!important;color:var(--on-mint)!important}
      #voiceSettings{background:var(--card)!important;border-color:var(--line)!important}
      .voice-controls button,.meal-search-row button,.retry-btn{background:var(--paper)!important;color:var(--ink)!important;border-color:var(--line)!important}
      .section-card h2{color:var(--ink)!important}
      .am-badge{display:inline-flex;align-items:center;gap:.2rem;margin-left:.35rem;padding:.08rem .46rem;border-radius:999px;font-size:.66rem;font-weight:700;vertical-align:middle}
      .am-badge.verified{background:var(--mint);color:var(--on-mint)}
      .am-badge.est{background:var(--paper);color:var(--muted)}
      .am-badge.warn{background:var(--amber-soft);color:var(--on-amber-soft)}
      .am-badge.bad{background:var(--danger-bg);color:var(--red)}

      #tabs{background:var(--card)!important;border-top:1px solid var(--line)!important}
      #tabs button{color:var(--muted)!important}
      #tabs button.on{color:var(--primary)!important;box-shadow:none!important}
      #tabs button.on svg{background:var(--mint)!important;color:var(--on-mint)!important}

      dialog,#recipeDialog,#pairingDialog,.photo-dialog,#listChooser{background:var(--card)!important;color:var(--ink)!important;border:1px solid var(--line)!important}
      dialog::backdrop{background:rgba(10,18,14,.58)!important}
      #photoDialog textarea{background:var(--paper)!important;color:var(--ink)!important;border-color:var(--line)!important}
      #guide{background:var(--card)!important;color:var(--ink)!important;border-color:var(--line)!important}
      #route{background:var(--hero-bg)!important;color:var(--hero-fg)!important;border:1px solid var(--hero-border)!important;box-shadow:var(--shadow)!important;padding:0 0 .9rem!important;overflow:hidden;border-radius:24px!important}
      .am-route-hero{position:relative;width:100%;aspect-ratio:16/8.2;overflow:hidden;background:var(--paper);border-bottom:1px solid var(--line)}
      .am-route-hero img{width:100%;height:100%;object-fit:cover;display:block}
      @media(prefers-color-scheme:dark){.am-route-hero img{opacity:.82;filter:saturate(.9) brightness(.86)}}
      .am-route-body{padding:.9rem 1.1rem .1rem}
      .am-route-tagline{font-size:.7rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--amber);margin:0 0 .2rem}
      #route .big{color:var(--primary)!important;font-size:3.6rem!important;line-height:.95!important;margin-top:.15rem}
      #route p{color:var(--hero-muted)!important;margin:.3rem 0 .9rem!important;font-size:.98rem!important}
      #route>button{margin:0 1.1rem;width:calc(100% - 2.2rem)!important;color:var(--hero-fg)!important;border-bottom:1px solid var(--line)!important;padding:.72rem 0!important}
      #route>button:last-child{border-bottom:0!important}
      #route>button i{background:var(--hero-bg)!important;border-color:var(--amber)!important}
      #route>button:not(:last-child)::after{background:var(--line)!important}
      #route>button small{color:var(--muted)!important}
      #route>button.done i{background:var(--primary)!important;border-color:var(--primary)!important}
      #route>button.done span{color:var(--muted)!important}

      .am-route-top{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:0 0 .55rem;padding-bottom:.55rem;border-bottom:1px solid var(--line)}
      .am-route-top span{font-size:.82rem;color:var(--muted);font-weight:650}
      .am-route-top strong{color:var(--ink)}
      .am-route-top button{padding:.3rem .75rem;border-radius:999px;border:1px solid var(--line);background:var(--mint);color:var(--on-mint);font-size:.76rem;font-weight:750;cursor:pointer;white-space:nowrap}

      .am-hero-card{background:var(--card);color:var(--ink);border:1px solid var(--line);border-left:4px solid var(--primary);border-radius:20px;padding:.92rem 1rem;margin-bottom:.75rem;display:grid;gap:.5rem;box-shadow:var(--shadow)}
      .am-hero-top{display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap}
      .am-hero-top strong{font-size:1.12rem;letter-spacing:-.015em;color:var(--ink)}
      .am-hero-top small{color:var(--muted);font-size:.76rem;display:block;margin-top:.08rem}
      .am-store-pill{display:inline-flex;align-items:center;gap:.3rem;padding:.4rem .8rem;border-radius:999px;border:1px solid transparent;background:var(--mint);color:var(--on-mint);font-size:.82rem;font-weight:750;cursor:pointer;white-space:nowrap}
      .am-budget-bar{height:6px;border-radius:999px;background:var(--paper);overflow:hidden}
      .am-budget-bar>i{display:block;height:100%;background:var(--primary);transition:width .25s}
      .am-budget-bar.over>i{background:var(--amber)}
      .am-budget-meta{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap;font-size:.76rem;color:var(--muted)}
      .am-link-btn{background:none;border:0;color:var(--primary);font-weight:750;font-size:.78rem;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
      .am-budget-edit{display:flex;gap:.4rem;align-items:center;margin-top:.1rem}
      .am-budget-edit input{flex:1;max-width:8rem;min-height:2.25rem;padding:.25rem .6rem;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink)!important}
      .am-budget-edit button{min-height:2.25rem;padding:0 .85rem;border-radius:999px;border:0;background:var(--primary-btn);color:#fff;font-weight:800;font-size:.78rem;cursor:pointer}
      .am-budget-edit button.ghost{background:var(--paper);color:var(--ink)}

      .am-quick-add{display:flex;gap:.45rem;align-items:center;margin-bottom:.6rem}
      .am-quick-add input{flex:1;min-height:2.9rem;padding:.5rem .95rem;border-radius:999px!important;border:1px solid var(--line)!important;background:var(--card)!important;color:var(--ink)!important}
      .am-quick-add button{min-height:2.9rem;padding:0 1.1rem;border-radius:999px;border:0;background:var(--primary-btn);color:#fff;font-weight:750;font-size:.88rem;white-space:nowrap;cursor:pointer}

      .am-toolbar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;margin-bottom:.6rem}
      .am-toolbar button{min-height:2.6rem;padding:.45rem .5rem;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-weight:700;font-size:.84rem;cursor:pointer;white-space:nowrap}
      .am-toolbar button.primary{background:var(--primary-btn);color:#fff;border-color:var(--primary-btn)}
      .am-toolbar button.accent{background:var(--mint);color:var(--on-mint);border-color:transparent}

      .am-search-row{display:flex;gap:.4rem;align-items:center;margin-bottom:.75rem}
      .am-search-row input{flex:1;min-height:2.55rem;padding:.4rem .85rem;border-radius:999px!important;border:1px solid var(--line)!important;background:var(--card)!important;font-size:.9rem!important}
      .am-search-row button{min-height:2.55rem;padding:0 .75rem;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:700;font-size:.78rem;white-space:nowrap;cursor:pointer}

      .am-aisle-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;width:100%;border:0;background:none;padding:.35rem 0;text-align:left;cursor:pointer;color:var(--ink)}
      .am-aisle-head h2{margin:0;font-size:1.06rem;font-weight:750}
      .am-aisle-head span{font-size:.76rem;color:var(--muted);font-weight:700;white-space:nowrap}
      body.am-compact label.item{min-height:2.45rem!important;padding:.22rem 0!important}
      body.am-compact .item-note{display:none}
      body.am-compact .section-card{padding:.55rem .9rem .65rem!important;margin-bottom:.55rem!important}

      details.am-collapse{background:var(--card);border:1px solid var(--line);border-radius:20px;margin-bottom:.75rem;overflow:hidden}
      details.am-collapse>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;padding:.95rem 1.1rem;font-weight:750;font-size:1rem;color:var(--ink);cursor:pointer}
      details.am-collapse>summary::-webkit-details-marker{display:none}
      details.am-collapse>summary::after{content:"▾";color:var(--muted);font-size:.95rem;transition:transform .2s}
      details.am-collapse:not([open])>summary::after{transform:rotate(-90deg)}
      details.am-collapse>.add-panel{margin:0;padding:0 1.1rem 1.1rem!important;border-radius:0;border:0!important;box-shadow:none!important}

      .am-dialog{width:calc(100% - 1.4rem);max-width:30rem;max-height:88vh;overflow:auto;padding:1.15rem;border:1px solid var(--line);border-radius:22px;background:var(--card);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.28)}
      .am-dialog::backdrop{background:rgba(10,18,14,.58)}
      .am-dialog h3{margin:0 0 .35rem;font-size:1.18rem;font-weight:800;color:var(--ink)}
      .am-dialog input:not([type=checkbox]),.am-dialog select,.am-dialog textarea{width:100%;min-height:2.65rem;padding:.45rem .7rem;border-radius:11px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.95rem}
      .am-video-wrap{position:relative;width:100%;aspect-ratio:4/3;background:#0d1713;border-radius:16px;overflow:hidden;margin:.6rem 0}
      .am-video-wrap video{width:100%;height:100%;object-fit:cover;display:block}
      .am-reticle{position:absolute;inset:25% 12%;border:2px solid var(--amber);border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.38);pointer-events:none}
      .am-review-list{display:grid;gap:.45rem;margin:.6rem 0}
      .am-review-row{display:grid;grid-template-columns:auto 1fr auto;gap:.4rem .5rem;align-items:center;padding:.55rem .65rem;border:1px solid var(--line);border-radius:12px;background:var(--paper)}
      .am-review-row.uncertain{border-color:var(--amber);background:var(--amber-soft)}
      .am-review-fields{display:flex;gap:.35rem;flex-wrap:wrap;grid-column:2/4}
      .am-review-fields input,.am-review-fields select{min-height:2.2rem!important;padding:.25rem .45rem!important;border-radius:8px!important;border:1px solid var(--line)!important;background:var(--card)!important;font-size:.85rem!important;width:auto}
      .am-review-fields .nm{flex:2;min-width:8rem}
      .am-review-fields .qt{width:4rem}
      .am-review-fields .un{width:5.6rem}

      .am-store-grid{display:flex;flex-wrap:wrap;gap:.4rem;margin:.6rem 0}
      .am-store-chip{padding:.48rem .85rem;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:700;font-size:.86rem;cursor:pointer}
      .am-store-chip.active{background:var(--mint);color:var(--on-mint);border-color:var(--primary)}
      .am-store-actions{display:flex;gap:.4rem;flex-wrap:wrap;margin:.55rem 0 .75rem}
      .am-aisle-list{border-top:1px solid var(--line);margin-top:.55rem}
      .am-aisle-row{display:flex;align-items:center;gap:.45rem;padding:.5rem 0;border-bottom:1px solid var(--line)}
      .am-aisle-num{flex:none;width:1.65rem;height:1.65rem;border-radius:999px;background:var(--paper);color:var(--muted);font-size:.75rem;font-weight:800;display:grid;place-content:center}
      .am-aisle-copy{flex:1;min-width:0}
      .am-aisle-copy strong{display:block;font-size:.92rem;line-height:1.25;color:var(--ink)}
      .am-aisle-copy small{display:block;font-size:.75rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-aisle-btns{display:flex;gap:.2rem;flex:none}
      .am-icon-btn{width:2rem;height:2rem;padding:0!important;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:800;font-size:.88rem;cursor:pointer;display:grid;place-content:center}
      .am-icon-btn:disabled{opacity:.3;cursor:not-allowed}
      .am-icon-btn.del{color:var(--red);border-color:color-mix(in srgb,var(--red) 45%,transparent)}

      .am-edit-grid{display:grid;gap:.55rem;margin:.6rem 0}
      .am-edit-row{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
      .am-edit-grid label{display:grid;gap:.22rem;font-size:.78rem;font-weight:700;color:var(--muted)}
      .am-checkline{display:flex;align-items:center;gap:.5rem;font-size:.88rem;font-weight:650;color:var(--ink);margin:.2rem 0}
      .am-actions{display:flex;gap:.45rem;flex-wrap:wrap;justify-content:flex-end;margin-top:.85rem}
      .am-actions .spacer{flex:1}
      .am-exit-actions{display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem}
      .list-btn.danger-solid{background:#BA1A1A!important;color:#fff!important;border-color:#BA1A1A!important}
      .am-shop-choice{display:flex;align-items:center;justify-content:space-between;gap:.5rem;width:100%;padding:.7rem .85rem;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-weight:700;text-align:left;cursor:pointer}
      .am-shop-choice.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-shop-choice small{color:var(--muted);font-weight:600;font-size:.76rem}
      .am-shop-choice.active small{color:var(--on-mint);opacity:.85}
      .am-recipe-hidden{display:none!important}
      .photo-actions{flex-wrap:wrap}

      .am-voice-panel{display:grid;gap:.65rem}
      .am-voice-head{display:flex;align-items:center;justify-content:space-between;gap:.6rem}
      .am-voice-head h3{margin:0!important}
      .am-voice-toggle{min-height:2.25rem;padding:.35rem .95rem;border-radius:999px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);font-weight:800;font-size:.82rem;cursor:pointer;white-space:nowrap}
      .am-voice-toggle.on{background:var(--primary-btn);border-color:var(--primary-btn);color:var(--primary-btn-fg)}
      .am-voice-sub{margin:0;font-size:.78rem;color:var(--muted);line-height:1.4}
      .am-voice-status{margin:0;padding:.42rem .68rem;border-radius:10px;background:var(--paper);border:1px solid var(--line);font-size:.76rem;font-weight:650;color:var(--primary)}
      .am-voice-status.warn{color:var(--amber);border-color:var(--amber)}
      .am-voice-status:empty{display:none}
      .am-voice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem}
      .am-voice-card{display:flex;align-items:center;justify-content:space-between;gap:.4rem;padding:.6rem .65rem;border-radius:14px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);text-align:left;cursor:pointer;min-width:0}
      .am-voice-card.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-voice-meta{min-width:0;flex:1}
      .am-voice-name{display:flex;align-items:center;gap:.35rem;font-weight:800;font-size:.9rem;line-height:1.2}
      .am-voice-accent{display:inline-block;padding:.06rem .34rem;border-radius:6px;background:var(--card);color:var(--primary);font-size:.62rem;font-weight:800;letter-spacing:.03em;border:1px solid var(--line)}
      .am-voice-card.active .am-voice-accent{background:var(--primary-btn);color:#fff;border-color:transparent}
      .am-voice-tag{display:block;font-size:.72rem;color:var(--muted);margin-top:.12rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .am-voice-card.active .am-voice-tag{color:var(--on-mint);opacity:.86}
      .am-voice-play{flex:none;width:2rem;height:2rem;padding:0;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--primary);font-size:.76rem;display:grid;place-content:center;cursor:pointer}
      .am-voice-card.active .am-voice-play{background:var(--primary-btn);color:#fff;border-color:transparent}
      .am-voice-auto{width:100%;display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.58rem .78rem;border-radius:14px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);font-weight:750;font-size:.86rem;cursor:pointer}
      .am-voice-auto.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-voice-auto small{font-weight:600;color:var(--muted);font-size:.74rem}
      .am-voice-auto.active small{color:var(--on-mint);opacity:.86}
      details.am-voice-offline{border-top:1px solid var(--line);padding-top:.55rem}
      details.am-voice-offline>summary{cursor:pointer;font-weight:700;font-size:.82rem;color:var(--muted);list-style:none;display:flex;justify-content:space-between;align-items:center}
      details.am-voice-offline>summary::-webkit-details-marker{display:none}
      details.am-voice-offline>summary::after{content:"▾";font-size:.85rem}
      details.am-voice-offline:not([open])>summary::after{transform:rotate(-90deg)}
      .am-voice-offline-list{display:grid;gap:.35rem;margin-top:.5rem}
      .am-voice-row{display:flex;align-items:center;gap:.4rem;padding:.45rem .6rem;border-radius:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:.82rem;font-weight:650;cursor:pointer}
      .am-voice-row.active{border-color:var(--primary);background:var(--mint);color:var(--on-mint)}
      .am-voice-row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    `,
  });
  document.head.append(style);
  if (compactMode) document.body.classList.add("am-compact");

  // ---------- 1. LIVE CAMERA BARCODE SCANNER ----------
  const barcodeDialog = make("dialog", { id: "liveBarcodeDialog", className: "am-dialog" });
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

  barcodeDialog.append(
    make("h3", { id: "barcodeDialogTitle", textContent: "Scan barcode" }),
    barcodeStatus,
    make("div", { className: "am-video-wrap" }, barcodeVideo, make("div", { className: "am-reticle" })),
    make("div", { className: "am-toolbar", style: "grid-template-columns:1fr 1fr" },
      barcodeTorchBtn,
      btn("Close", closeBarcodeScanner, "list-btn")
    ),
    make("div", { className: "am-search-row" },
      barcodeManualInput,
      btn("Look up", () => {
        const code = barcodeManualInput.value.trim();
        if (code) handleScannedBarcode(code);
      }, "add-btn")
    ),
    barcodeResultBox
  );
  document.body.append(barcodeDialog);

  function stopBarcodeStream() {
    barcodeActive = false;
    clearTimeout(barcodeLoopTimer);
    barcodeLoopTimer = null;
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
    if (barcodeDialog.open) barcodeDialog.close();
  }
  barcodeDialog.addEventListener("close", stopBarcodeStream);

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
    const cached = store.barcodes[code];
    if (cached && typeof cached === "object" && cached.name) {
      return { ...cached, code, fromCache: true };
    }
    if (typeof cached === "string" && cached.trim()) {
      return { code, name: cached.trim(), brand: "", quantity: "", fromCache: true };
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

  async function handleScannedBarcode(code) {
    barcodeActive = false;
    native.buzz?.();
    barcodeStatus.textContent = `Scanned ${code}. Looking up product…`;
    barcodeResultBox.replaceChildren();
    const found = await lookupBarcodeProduct(code);
    const sid = activeStoreId();
    if (found) {
      const resolved = found.aisleId && getStoreAisles(sid).some((a) => a.id === found.aisleId)
        ? { aisleId: found.aisleId, verified: Boolean(found.source === "manual" || isAisleVerified(found.name, sid)) }
        : resolveAisle(found.name, found.categories || [], sid);
      barcodeStatus.textContent = found.fromCache
        ? `Found in offline cache (${code}).`
        : `Found on Open Food Facts & saved for offline (${code}).`;
      barcodeResultBox.replaceChildren(
        make("div", { className: "add-panel", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
          make("strong", { textContent: found.name }),
          make("p", {
            className: "catalog-status",
            textContent: `${found.quantity ? found.quantity + " · " : ""}Aisle: ${aisleTitleFor(resolved.aisleId, sid)} (${resolved.verified ? "Verified" : "Est."})`,
          }),
          make("div", { className: "am-actions" },
            btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
            btn("Add to list", () => {
              addSmartItems([{
                name: found.name,
                qty: 1,
                unit: "each",
                productCode: code,
                aisleId: resolved.aisleId,
                verified: resolved.verified,
                note: found.quantity || "",
              }]);
              toast(`Added ${found.name}`);
              closeBarcodeScanner();
            }, "add-btn")
          )
        )
      );
      return;
    }
    barcodeStatus.textContent = `No match for ${code} (unknown or offline). Save it manually for next time:`;
    const nameInput = make("input", { type: "text", placeholder: "Product name", ariaLabel: "Product name" });
    const sizeInput = make("input", { type: "text", placeholder: "Size / weight (optional, e.g. 500g)", ariaLabel: "Size" });
    const aisleSel = make("select", { ariaLabel: "Aisle" }, ...getStoreAisles(sid).map((a) => new Option(a.title, a.id)));
    barcodeResultBox.replaceChildren(
      make("div", { className: "add-panel am-edit-grid", style: "margin:.5rem 0 0;border:1px solid var(--line)" },
        nameInput, sizeInput, aisleSel,
        make("div", { className: "am-actions" },
          btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
          btn("Save & add", () => {
            const nm = nameInput.value.trim();
            if (!nm) { nameInput.focus(); return; }
            store.barcodes[code] = { code, name: nm, quantity: sizeInput.value.trim(), aisleId: aisleSel.value, source: "manual" };
            store.aisleOverrides[sid] = store.aisleOverrides[sid] || {};
            store.aisleOverrides[sid][ShoppingCore.normalizeName(nm)] = aisleSel.value;
            addSmartItems([{ name: nm, qty: 1, unit: "each", productCode: code, aisleId: aisleSel.value, verified: true, note: sizeInput.value.trim() }]);
            toast(`Saved & added ${nm}`);
            closeBarcodeScanner();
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
        await new Promise((ok, fail) => {
          const s = make("script", { src: "/ocr/zxing.js", onload: ok, onerror: fail });
          document.head.append(s);
        });
      }
      barcodeReader = new window.ZXing.BrowserMultiFormatReader();
      barcodeReader.decodeFromVideoElementContinuously(barcodeVideo, (result) => {
        if (barcodeActive && result?.getText) handleScannedBarcode(result.getText());
      });
    } catch {
      barcodeStatus.textContent = "Live decoder unavailable in this browser. Type the barcode below or use the Android APK.";
    }
  }

  async function openBarcodeScanner() {
    barcodeResultBox.replaceChildren();
    barcodeManualInput.value = "";
    barcodeDialog.showModal();
    if (!navigator.mediaDevices?.getUserMedia) {
      barcodeStatus.textContent = "Live camera is unavailable here. Type the barcode below.";
      return;
    }
    try {
      barcodeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      barcodeVideo.srcObject = barcodeStream;
      await barcodeVideo.play();
      const caps = barcodeStream.getVideoTracks()[0]?.getCapabilities?.();
      if (caps && caps.torch) barcodeTorchBtn.hidden = false;
      startBarcodeLoop();
    } catch (err) {
      barcodeStatus.textContent = err?.name === "NotAllowedError"
        ? "Camera permission denied. Allow camera access in settings, or type the barcode below."
        : "Could not open the camera on this device. Type the barcode below.";
    }
  }

  // Remove the duplicate old "Scan a barcode" button that c.js placed above #manualForm
  for (const b of [...viewList.querySelectorAll("button")]) {
    if (b.textContent.trim() === "Scan a barcode") b.remove();
  }

  // ---------- 2. VOICE SHOPPING-LIST ENTRY ----------
  const voiceDialog = make("dialog", { id: "voiceEntryDialog", className: "am-dialog" });
  voiceDialog.setAttribute("aria-labelledby", "voiceEntryTitle");
  const voiceTranscript = make("textarea", {
    placeholder: "Example: Two bottles of milk, a loaf of bread, six eggs and a bag of potatoes",
    ariaLabel: "Spoken shopping items",
    style: "min-height:4.6rem",
  });
  const voiceStatus = make("p", { className: "catalog-status", textContent: "Tap Listen or type a phrase, then check the items before adding." });
  const voiceReviewBox = make("div", { className: "am-review-list" });
  let speechRec = null;
  let parsedVoiceDraft = [];

  function renderVoiceReview() {
    const sid = activeStoreId();
    const defs = getStoreAisles(sid);
    parsedVoiceDraft = ShoppingCore.parseVoiceInput(voiceTranscript.value);
    if (!parsedVoiceDraft.length) {
      voiceReviewBox.replaceChildren(
        voiceTranscript.value.trim()
          ? make("p", { className: "catalog-status", textContent: "No items recognised yet — try separating items with commas or “and”." })
          : make("span")
      );
      return;
    }
    voiceReviewBox.replaceChildren(
      ...parsedVoiceDraft.map((item) => {
        const res = resolveAisle(item.name, [], sid);
        item.aisleId = res.aisleId;
        item.verified = res.verified;
        const cb = make("input", { type: "checkbox", checked: true, ariaLabel: `Include ${item.name}` });
        const nm = make("input", { className: "nm", type: "text", value: item.name, ariaLabel: "Item name" });
        const qt = make("input", { className: "qt", type: "number", min: 0.1, step: "any", value: item.qty, ariaLabel: "Quantity" });
        const un = make("select", { className: "un", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
        if (!UNITS.includes(item.unit)) un.add(new Option(item.unit, item.unit));
        un.value = item.unit;
        const ai = make("select", { ariaLabel: "Aisle" }, ...defs.map((a) => new Option(a.title, a.id)));
        ai.value = item.aisleId;
        cb.onchange = () => { item._skip = !cb.checked; };
        nm.oninput = () => { item.name = nm.value.trim(); };
        qt.oninput = () => { item.qty = Number(qt.value) || 1; };
        un.onchange = () => { item.unit = un.value; };
        ai.onchange = () => { item.aisleId = ai.value; };
        return make("div", { className: "am-review-row" },
          cb,
          make("strong", { textContent: item.name }),
          make("span", { className: `am-badge ${res.verified ? "verified" : "est"}`, textContent: aisleTitleFor(item.aisleId, sid) }),
          make("div", { className: "am-review-fields" }, nm, qt, un, ai)
        );
      })
    );
  }

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      voiceStatus.textContent = "Speech recognition isn’t available in this browser. Type your phrase below instead.";
      voiceTranscript.focus();
      return;
    }
    try {
      if (speechRec) { try { speechRec.stop(); } catch {} }
      speechRec = new SR();
      speechRec.lang = "en-GB";
      speechRec.interimResults = true;
      speechRec.continuous = false;
      voiceStatus.textContent = "Listening… speak naturally (e.g. “Two bottles of milk and six eggs”).";
      speechRec.onresult = (e) => {
        const text = [...e.results].map((r) => r[0].transcript).join(" ");
        voiceTranscript.value = text;
        renderVoiceReview();
      };
      speechRec.onerror = (e) => {
        voiceStatus.textContent = e.error === "not-allowed"
          ? "Microphone permission denied. Allow microphone access or type below."
          : `Could not listen (${e.error}). Type below instead.`;
      };
      speechRec.onend = () => {
        if (voiceTranscript.value.trim()) voiceStatus.textContent = "Review the items below, then tap Add selected.";
      };
      speechRec.start();
    } catch {
      voiceStatus.textContent = "Speech recognition could not start. Type below instead.";
    }
  }

  voiceTranscript.addEventListener("input", renderVoiceReview);
  voiceDialog.append(
    make("h3", { id: "voiceEntryTitle", textContent: "Add items by voice" }),
    voiceStatus,
    voiceTranscript,
    make("div", { className: "am-toolbar", style: "margin-top:.55rem" },
      btn("Listen", startListening, "primary"),
      btn("Parse", renderVoiceReview, "accent"),
      btn("Clear", () => { voiceTranscript.value = ""; renderVoiceReview(); }, "list-btn")
    ),
    voiceReviewBox,
    make("div", { className: "am-actions" },
      btn("Cancel", () => { try { speechRec?.stop(); } catch {} voiceDialog.close(); }, "list-btn"),
      btn("Add selected", () => {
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
      }, "add-btn")
    )
  );
  document.body.append(voiceDialog);

  function openVoiceEntry() {
    renderVoiceReview();
    voiceDialog.showModal();
  }

  // ---------- 3. STRUCTURED HANDWRITING / PHOTO OCR REVIEW ----------
  const photoDialog = $("#photoDialog");
  const photoText = $("#photoText");
  const photoProgress = $("#photoProgress");
  const photoReviewBox = make("div", { className: "am-review-list", id: "photoReviewChecklist" });
  let ocrReviewItems = [];
  if (photoText && photoDialog) {
    const syncPhotoReview = () => {
      const sid = activeStoreId();
      const parsed = ShoppingCore.parseHandwritingLines(photoText.value);
      ocrReviewItems = parsed.map((p) => {
        const res = resolveAisle(p.name, [], sid);
        return { ...p, aisleId: res.aisleId, verified: res.verified, include: !p.uncertain };
      });
      if (!ocrReviewItems.length) {
        photoReviewBox.replaceChildren();
        return;
      }
      photoReviewBox.replaceChildren(
        make("p", { className: "catalog-status", textContent: "Check recognised items before adding. Uncertain lines start unticked:" }),
        ...ocrReviewItems.map((it) => {
          const cb = make("input", { type: "checkbox", checked: it.include, ariaLabel: `Include ${it.name}` });
          const nm = make("input", { className: "nm", type: "text", value: it.name, ariaLabel: "Recognised item" });
          const qt = make("input", { className: "qt", type: "number", min: 0.1, step: "any", value: it.qty, ariaLabel: "Quantity" });
          const un = make("select", { className: "un", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
          if (!UNITS.includes(it.unit)) un.add(new Option(it.unit, it.unit));
          un.value = it.unit;
          cb.onchange = () => { it.include = cb.checked; };
          nm.oninput = () => { it.name = nm.value.trim(); };
          qt.oninput = () => { it.qty = Number(qt.value) || 1; };
          un.onchange = () => { it.unit = un.value; };
          return make("div", { className: `am-review-row${it.uncertain ? " uncertain" : ""}` },
            cb,
            make("strong", { textContent: it.name }),
            it.uncertain ? make("span", { className: "am-badge warn", textContent: "Check" }) : make("span", { className: "am-badge est", textContent: aisleTitleFor(it.aisleId, sid) }),
            make("div", { className: "am-review-fields" }, nm, qt, un)
          );
        })
      );
    };
    photoText.after(photoReviewBox);
    photoText.addEventListener("input", syncPhotoReview);
    if (photoProgress) {
      new MutationObserver(() => {
        if (photoText.value.trim()) syncPhotoReview();
      }).observe(photoProgress, { childList: true, characterData: true, subtree: true });
    }
    // Tidy up competing photo dialog buttons into one crisp action bar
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
      const addTickedBtn = btn("Add ticked items", () => {
        const selected = ocrReviewItems.filter((i) => i.include && i.name);
        if (!selected.length) { toast("Tick at least one verified item to add."); return; }
        addSmartItems(selected.map((i) => ({
          name: i.name, qty: i.qty, unit: i.unit,
          source: { type: "ocr", label: "Handwriting scan", qty: i.qty, unit: i.unit },
        })));
        $("#photoCancel")?.click();
        showView("list");
        toast(`Added ${selected.length} item${selected.length === 1 ? "" : "s"}`);
      }, "add-btn");
      actionsRow.append(addTickedBtn);
    }
  }

  // ---------- 4. QUICK SHOP SWITCHER MODAL (accessible from Shop & List tabs) ----------
  const shopSwitchDialog = make("dialog", { id: "amShopSwitchDialog", className: "am-dialog" });
  shopSwitchDialog.setAttribute("aria-labelledby", "amShopSwitchTitle");
  document.body.append(shopSwitchDialog);

  function openShopSwitcher() {
    const sid = activeStoreId();
    shopSwitchDialog.replaceChildren(
      make("h3", { id: "amShopSwitchTitle", textContent: "Choose your shop" }),
      make("p", { className: "catalog-status", textContent: "Each shop keeps its own aisle order and remembered item positions." }),
      make("div", { className: "am-edit-grid" },
        ...allStores().map((s) => {
          const defs = getStoreAisles(s.id);
          const ov = Object.keys(store.aisleOverrides?.[s.id] || {}).length;
          return make("button", {
            type: "button",
            className: `am-shop-choice${s.id === sid ? " active" : ""}`,
            onclick: () => {
              shopSwitchDialog.close();
              if (s.id !== sid) switchActiveStore(s.id);
            },
          },
            make("span", { textContent: s.name }),
            make("small", { textContent: `${defs.length} aisles${ov ? ` · ${ov} saved` : ""}${s.builtIn ? "" : " · Custom"}` })
          );
        })
      ),
      make("div", { className: "am-actions" },
        btn("Edit shops & aisles", () => {
          shopSwitchDialog.close();
          showView("lists");
          setTimeout(() => storePanel.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        }, "list-btn"),
        make("span", { className: "spacer" }),
        btn("Close", () => shopSwitchDialog.close(), "list-btn")
      )
    );
    shopSwitchDialog.showModal();
  }

  // ---------- 5. LIST TAB — CLEAN HIERARCHY & QUICK ADD ----------
  const budgetBox = make("div", { className: "am-hero-card", id: "amBudgetBox" });
  function renderBudgetBar() {
    const list = activeList();
    const sid = activeStoreId();
    const total = basketTotal();
    const customCount = sections().flatMap((s) => s.items).filter((it) => typeof it.price === "number").length;
    const budget = Number(store.budgets?.[list.id]) || 0;
    const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 0;
    const over = budget > 0 && total > budget;
    const parts = [
      make("div", { className: "am-hero-top" },
        make("div", {},
          make("strong", { textContent: `Est. £${total.toFixed(2)}${budget > 0 ? ` / £${budget.toFixed(2)}` : ""}` }),
          make("small", { textContent: customCount ? `${customCount} custom price${customCount === 1 ? "" : "s"} · rest est. UK` : "Estimated UK prices (not live)" })
        ),
        btn(`${activeStoreName(sid)} ▾`, openShopSwitcher, "am-store-pill", { "aria-label": "Change shop" })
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
        value: budget || "", placeholder: "e.g. 60", ariaLabel: "List budget in GBP",
      });
      parts.push(
        make("div", { className: "am-budget-edit" },
          budgetInput,
          btn("Save £", () => {
            const val = Number(budgetInput.value);
            if (val > 0) store.budgets[list.id] = val;
            else delete store.budgets[list.id];
            budgetEditing = false;
            saveStore();
            renderBudgetBar();
          }, ""),
          btn("Cancel", () => { budgetEditing = false; renderBudgetBar(); }, "ghost")
        )
      );
      setTimeout(() => budgetInput.focus(), 20);
    } else {
      parts.push(
        make("div", { className: "am-budget-meta" },
          make("span", {
            textContent: budget > 0
              ? (over ? `£${(total - budget).toFixed(2)} over budget` : `£${(budget - total).toFixed(2)} remaining`)
              : "No budget set",
          }),
          btn(budget > 0 ? "Edit budget" : "Set budget", () => { budgetEditing = true; renderBudgetBar(); }, "am-link-btn")
        )
      );
    }
    budgetBox.replaceChildren(...parts);
  }

  // Super-fast single-row Quick Add (type "2 milk" or "bananas" + Enter)
  const quickAddInput = make("input", {
    type: "text",
    placeholder: "Quick add (e.g. milk, 2 tins tomatoes)…",
    ariaLabel: "Quick add item",
    autocomplete: "off",
  });
  quickAddInput.setAttribute("list", "usualNames");
  const quickAddForm = make("form", { className: "am-quick-add" },
    quickAddInput,
    make("button", { type: "submit", textContent: "Add" })
  );
  quickAddForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = quickAddInput.value.trim();
    if (!raw) return;
    const parsed = ShoppingCore.parseVoiceInput(raw);
    const items = parsed.length ? parsed : [{ name: raw, qty: 1, unit: "each" }];
    addSmartItems(items.map((it) => ({
      name: it.name,
      qty: it.qty || 1,
      unit: it.unit || "each",
    })));
    quickAddInput.value = "";
    quickAddInput.focus();
    const firstAisle = resolveAisle(items[0].name, [], activeStoreId()).aisleId;
    toast(items.length === 1 ? `Added ${items[0].name} → ${aisleTitleFor(firstAisle)}` : `Added ${items.length} items`);
  });

  const quickToolbar = make("div", { className: "am-toolbar" },
    btn("Scan barcode", openBarcodeScanner, "primary"),
    btn("Voice add", openVoiceEntry, "accent"),
    btn("Photo / OCR", () => $("#btnHandwriting")?.click(), "list-btn")
  );

  const searchInput = make("input", { type: "search", placeholder: "Filter list…", ariaLabel: "Filter list items" });
  const compactToggle = btn(compactMode ? "Comfy" : "Compact", () => {
    compactMode = !compactMode;
    document.body.classList.toggle("am-compact", compactMode);
    try { localStorage.setItem("aislemate-compact", compactMode ? "1" : "0"); } catch {}
    compactToggle.textContent = compactMode ? "Comfy" : "Compact";
  }, "list-btn");
  const foldAllBtn = btn("Fold all", () => {
    const nonEmpty = sections().filter((s) => s.items.length).map((s) => s.id);
    const allFolded = nonEmpty.length > 0 && nonEmpty.every((id) => collapsedAisles.has(id));
    if (allFolded) nonEmpty.forEach((id) => collapsedAisles.delete(id));
    else nonEmpty.forEach((id) => collapsedAisles.add(id));
    saveCollapsed();
    renderFullList();
    syncFoldBtn();
  }, "list-btn");
  function syncFoldBtn() {
    const nonEmpty = sections().filter((s) => s.items.length).map((s) => s.id);
    const allFolded = nonEmpty.length > 0 && nonEmpty.every((id) => collapsedAisles.has(id));
    foldAllBtn.textContent = allFolded ? "Expand" : "Fold all";
    foldAllBtn.hidden = nonEmpty.length < 2;
  }
  const searchBar = make("div", { className: "am-search-row" }, searchInput, compactToggle, foldAllBtn);
  searchInput.addEventListener("input", () => {
    listFilterQuery = searchInput.value.trim().toLowerCase();
    renderFullList();
  });

  const favBox = make("div", { className: "add-panel", id: "amFavBox", hidden: true });
  function renderFavouritesBar() {
    const on = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const favs = store.favourites.filter((f) => f && f.name && !on.has(ShoppingCore.normalizeName(f.name)));
    favBox.hidden = !favs.length;
    if (!favs.length) return;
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

  // Reorganise viewList so the actual shopping list is front and centre!
  const manualPanel = $("#manualForm")?.closest(".add-panel");
  const browsePanel = $("#supermarketSelect")?.closest(".add-panel");
  const resetBtn = $("#reset");
  const usualsPanel = [...viewList.querySelectorAll(".add-panel")].find((p) => p.querySelector("h3")?.textContent === "Your usuals");
  const memoryPanel = [...viewList.querySelectorAll(".add-panel")].find(
    (p) => !p.id && p !== manualPanel && p !== browsePanel && p !== usualsPanel && !p.classList.contains("meal-panel")
  );

  // Wrap bulky secondary forms in crisp collapsible panels
  const manualWrap = manualPanel ? make("details", { className: "am-collapse" },
    make("summary", { textContent: "Add item with details (qty, unit, aisle, note)" }),
    manualPanel
  ) : null;
  if (manualPanel?.querySelector("h3")) manualPanel.querySelector("h3").remove();

  const browseWrap = browsePanel ? make("details", { className: "am-collapse" },
    make("summary", { textContent: "Browse supermarket products" }),
    browsePanel
  ) : null;
  if (browsePanel?.querySelector("h3")) browsePanel.querySelector("h3").remove();

  // Mount in clean, intuitive top-to-bottom order
  viewList.append(
    budgetBox,
    quickAddForm,
    quickToolbar,
    searchBar,
    fullList,
    favBox,
    ...(usualsPanel ? [usualsPanel] : []),
    ...(memoryPanel ? [memoryPanel] : []),
    ...(manualWrap ? [manualWrap] : []),
    ...(browseWrap ? [browseWrap] : []),
    ...(resetBtn ? [resetBtn] : [])
  );

  // Also ensure manualForm uses our store-aware aisle resolution & refreshes budget/favourites
  const manualForm = $("#manualForm");
  if (manualForm) {
    manualForm.addEventListener("submit", () => {
      setTimeout(() => {
        renderBudgetBar();
        renderFavouritesBar();
        syncFoldBtn();
      }, 20);
    });
  }

  // Override renderItemRow to show crisp Verified vs Est. badge & accurate GBP price
  const baseRenderItemRow = renderItemRow;
  renderItemRow = (sec, it, opts) => {
    const row = baseRenderItemRow(sec, it, opts);
    const nameEl = row.querySelector(".item-name");
    if (nameEl) {
      const verified = Boolean(it.aisleVerified || isAisleVerified(it.name));
      nameEl.append(make("span", {
        className: `am-badge ${verified ? "verified" : "est"}`,
        textContent: verified ? "Verified" : "Est.",
        title: verified ? `Saved for ${activeStoreName()}` : "Estimated aisle — tap ✎ to change",
      }));
      const existingPrice = nameEl.querySelector(".price");
      const cost = itemTotalCost({ ...it, aisleId: sec.id });
      const label = `${cost.source === "estimate" ? "~" : ""}£${cost.total.toFixed(2)}`;
      if (existingPrice) existingPrice.textContent = label;
      else nameEl.append(make("small", { className: "price", style: "margin-left:.45rem;opacity:.72;font-weight:600", textContent: label }));
    }
    const editBtn = row.querySelector(".item-actions .qty-btn");
    if (editBtn && editBtn.textContent === "✎") {
      editBtn.setAttribute("aria-label", `Edit ${it.name}`);
      editBtn.onclick = (e) => {
        e.preventDefault();
        openEnhancedEdit(sec, it);
      };
    }
    return row;
  };

  // Override renderFullList for live search filtering + collapsible customised aisles
  renderFullList = () => {
    const target = fullList;
    target.replaceChildren();
    const list = activeList();
    let shownCount = 0;
    for (const sec of list.sections) {
      const items = listFilterQuery
        ? sec.items.filter((i) => `${i.name} ${i.note || ""} ${sec.title}`.toLowerCase().includes(listFilterQuery))
        : sec.items;
      if (!items.length) continue;
      shownCount += items.length;
      const card = make("div", { className: "section-card" });
      const isClosed = !listFilterQuery && collapsedAisles.has(sec.id);
      const remaining = items.filter((i) => !doneSet().has(itemKey(sec.id, i.name))).length;
      const head = make("button", {
        type: "button",
        className: "am-aisle-head",
        ariaExpanded: String(!isClosed),
        onclick: () => {
          if (collapsedAisles.has(sec.id)) collapsedAisles.delete(sec.id);
          else collapsedAisles.add(sec.id);
          saveCollapsed();
          renderFullList();
          syncFoldBtn();
        },
      },
        make("h2", { textContent: sec.title }),
        make("span", { textContent: `${remaining}/${items.length} left ${isClosed ? "▸" : "▾"}` })
      );
      card.append(head);
      if (!isClosed) {
        if (sec.tip) card.append(make("div", { className: "aisle-meta", textContent: sec.tip }));
        for (const it of items) card.append(renderItemRow(sec, it));
      }
      target.append(card);
    }
    if (!shownCount) {
      target.append(make("div", { className: "add-panel" },
        make("p", {
          className: "catalog-status",
          textContent: listFilterQuery
            ? `No items match “${listFilterQuery}”.`
            : "Your list is empty. Type above to quick add, scan a barcode, use voice, or snap a photo.",
        })
      ));
    }
    syncFoldBtn();
    renderBudgetBar();
    renderFavouritesBar();
  };

  // Enhance Tour (#route) hero with aisle-route illustration, tagline & quick shop switcher
  const baseRefreshCurrent = refreshCurrent;
  refreshCurrent = () => {
    baseRefreshCurrent();
    const route = $("#route");
    if (route && !route.hidden) {
      route.querySelector(".am-route-hero")?.remove();
      route.querySelector(".am-route-body")?.remove();
      const big = route.querySelector(".big");
      const sub = route.querySelector("p");
      const total = basketTotal();
      const sid = activeStoreId();
      const hero = make("div", { className: "am-route-hero" },
        make("img", { src: "assets/hero-aisles.jpg", alt: "Supermarket aisle walking route", loading: "eager" })
      );
      const topBar = make("div", { className: "am-route-top" },
        make("span", {},
          make("strong", { textContent: activeStoreName(sid) }),
          total > 0 ? ` · est. £${total.toFixed(2)}` : ""
        ),
        btn("Change shop", openShopSwitcher, "")
      );
      const body = make("div", { className: "am-route-body" },
        topBar,
        make("div", { className: "am-route-tagline", textContent: "Plan · Find · Shop Smarter" }),
        ...(big ? [big] : []),
        ...(sub ? [sub] : [])
      );
      route.prepend(hero, body);
    }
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
    const qtyIn = make("input", { type: "number", min: 0.1, step: "any", value: it.qty || 1 });
    const unitIn = make("select", {}, ...UNITS.map((u) => new Option(u, u)));
    if (it.unit && !UNITS.includes(it.unit)) unitIn.add(new Option(it.unit, it.unit));
    unitIn.value = it.unit || "each";
    const aisleIn = make("select", {}, ...defs.map((a) => new Option(a.title, a.id)));
    aisleIn.value = defs.some((a) => a.id === sec.id) ? sec.id : (defs[0]?.id || sec.id);
    const rememberCb = make("input", { type: "checkbox", checked: isAisleVerified(it.name, sid) });
    const noteIn = make("input", { type: "text", value: it.note || "", placeholder: "Optional note" });
    const priceIn = make("input", { type: "number", min: 0, step: "0.01", value: typeof it.price === "number" ? it.price : "", placeholder: "Est. £" });
    const isFav = store.favourites.some((f) => ShoppingCore.normalizeName(f.name) === ShoppingCore.normalizeName(it.name));
    const favCb = make("input", { type: "checkbox", checked: isFav });

    const take = () => {
      const idx = sec.items.indexOf(it);
      if (idx >= 0) sec.items.splice(idx, 1);
      return doneSet().delete(itemKey(sec.id, it.name));
    };

    editDialog.replaceChildren(
      make("h3", { id: "amEditTitle", textContent: "Edit item" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Item name", nameIn),
        make("div", { className: "am-edit-row" },
          make("label", {}, "Quantity", qtyIn),
          make("label", {}, "Unit", unitIn)
        ),
        make("div", { className: "am-edit-row" },
          make("label", {}, "Aisle", aisleIn),
          make("label", {}, "Price (£, optional)", priceIn)
        ),
        make("label", {}, "Note", noteIn),
        make("label", { className: "am-checkline" }, rememberCb, `Remember aisle for ${sName}`),
        make("label", { className: "am-checkline" }, favCb, "Save to Favourites")
      ),
      make("div", { className: "am-actions" },
        btn("Delete", () => {
          const list = activeList();
          const before = JSON.stringify(list);
          take();
          persistDone();
          redrawAll();
          editDialog.close();
          toast(`Removed ${it.name}`, () => {
            Object.assign(list, JSON.parse(before));
            list._done = null;
            redrawAll();
          });
        }, "list-btn danger"),
        make("span", { className: "spacer" }),
        btn("Cancel", () => editDialog.close(), "list-btn"),
        btn("Save", () => {
          const nextName = nameIn.value.trim() || it.name;
          const nextQty = Number(qtyIn.value) || it.qty || 1;
          const nextUnit = unitIn.value || "each";
          const nextPrice = priceIn.value === "" ? undefined : Number(priceIn.value);
          const to = activeList().sections.find((s) => s.id === aisleIn.value) || sec;
          const ticked = take();
          const changedAisle = aisleIn.value !== sec.id;
          const verified = rememberCb.checked || changedAisle;
          if (verified) {
            store.aisleOverrides[sid] = store.aisleOverrides[sid] || {};
            store.aisleOverrides[sid][ShoppingCore.normalizeName(nextName)] = to.id;
          } else if (store.aisleOverrides[sid]) {
            delete store.aisleOverrides[sid][ShoppingCore.normalizeName(nextName)];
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
          delete next.sources;
          to.items.push(next);
          if (ticked) doneSet().add(itemKey(to.id, next.name));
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
          persistDone();
          redrawAll();
          editDialog.close();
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
    const nameIn = make("input", { type: "text", placeholder: "e.g. Corner Co-op, Farm shop, Costco", maxlength: 40, ariaLabel: "Shop name" });
    const templateSel = make("select", { ariaLabel: "Copy aisles from" },
      new Option("Default UK layout (17 aisles)", "__default"),
      ...allStores().map((s) => new Option(`Copy from ${s.name}`, s.id))
    );
    const switchCb = make("input", { type: "checkbox", checked: true });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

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
        btn("Create shop", () => {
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
            ? defaultAisleDefs()
            : getStoreAisles(srcId).map((a) => ({ ...a }));
          store.customStores.push({ id, name: nm, tags: [] });
          RETAILERS[id] = { name: nm, tags: [] };
          saveStoreAisles(id, startingAisles);
          shopDialog.close();
          syncStoreSelects();
          if (switchCb.checked) switchActiveStore(id, { silent: true });
          else renderStorePanel();
          toast(`Created shop: ${nm}`);
        }, "add-btn")
      )
    );
    shopDialog.showModal();
    setTimeout(() => nameIn.focus(), 20);
  }

  function openEditShopDialog(shopId) {
    const cs = store.customStores.find((s) => s && s.id === shopId);
    if (!cs) return;
    const nameIn = make("input", { type: "text", value: cs.name, maxlength: 40, ariaLabel: "Shop name" });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

    shopDialog.replaceChildren(
      make("h3", { id: "amShopDialogTitle", textContent: "Rename custom shop" }),
      make("div", { className: "am-edit-grid" },
        make("label", {}, "Shop name", nameIn),
        errEl
      ),
      make("div", { className: "am-actions" },
        btn("Cancel", () => shopDialog.close(), "list-btn"),
        btn("Save name", () => {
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
        }, "add-btn")
      )
    );
    shopDialog.showModal();
    setTimeout(() => nameIn.focus(), 20);
  }

  function deleteCustomShop(shopId) {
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
          try { localStorage.setItem("tesco-supermarket", "tesco"); } catch {}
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
    if (sid === activeStoreId()) {
      hydrateListSectionsForStore(activeList(), sid, { reApplyOverrides: false });
      syncAisleDropdowns();
      redrawAll();
    }
    renderStorePanel();
  }

  function openAddAisleDialog(sid) {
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
        btn("Add aisle", () => {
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
        }, "add-btn")
      )
    );
    aisleDialog.showModal();
    setTimeout(() => titleIn.focus(), 20);
  }

  function openEditAisleDialog(sid, idx) {
    const aisles = getStoreAisles(sid);
    const current = aisles[idx];
    if (!current) return;
    const sName = activeStoreName(sid);
    const titleIn = make("input", { type: "text", value: current.title, maxlength: 48, ariaLabel: "Aisle name" });
    const tipIn = make("input", { type: "text", value: current.tip || "", maxlength: 80, ariaLabel: "Aisle tip" });
    const errEl = make("p", { className: "catalog-status", style: "color:var(--red)", textContent: "" });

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
        btn("Save", () => {
          const title = titleIn.value.trim();
          if (!title) { errEl.textContent = "Aisle name cannot be empty."; titleIn.focus(); return; }
          const next = aisles.map((a, i) => (i === idx ? { ...a, title, tip: tipIn.value.trim() } : a));
          applyAislesChange(sid, next);
          aisleDialog.close();
          toast(`Updated “${title}”`);
        }, "add-btn")
      )
    );
    aisleDialog.showModal();
    setTimeout(() => titleIn.focus(), 20);
  }

  function deleteAisle(sid, idx) {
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

  const storePanel = make("div", { className: "add-panel", id: "amStorePanel" });
  function renderStorePanel() {
    const sid = activeStoreId();
    const sName = activeStoreName(sid);
    const custom = isCustomStore(sid);
    const aisles = getStoreAisles(sid);
    const overrideCount = Object.keys(store.aisleOverrides?.[sid] || {}).length;

    const moveAisle = (idx, delta) => {
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= aisles.length) return;
      const next = [...aisles];
      [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
      applyAislesChange(sid, next);
    };

    const shopChips = make("div", { className: "am-store-grid" },
      ...allStores().map((s) =>
        btn(s.name + (s.builtIn ? "" : " ★"), () => {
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

    const aisleListEl = make("div", { className: "am-aisle-list" },
      ...aisles.map((a, idx) =>
        make("div", { className: "am-aisle-row" },
          make("span", { className: "am-aisle-num", textContent: String(idx + 1) }),
          make("div", { className: "am-aisle-copy" },
            make("strong", { textContent: a.title }),
            a.tip ? make("small", { textContent: a.tip }) : null
          ),
          make("div", { className: "am-aisle-btns" },
            btn("↑", () => moveAisle(idx, -1), "am-icon-btn", {
              "aria-label": `Move ${a.title} up`,
              ...(idx === 0 ? { disabled: "" } : {}),
            }),
            btn("↓", () => moveAisle(idx, 1), "am-icon-btn", {
              "aria-label": `Move ${a.title} down`,
              ...(idx === aisles.length - 1 ? { disabled: "" } : {}),
            }),
            btn("✎", () => openEditAisleDialog(sid, idx), "am-icon-btn", {
              "aria-label": `Edit ${a.title}`,
            }),
            btn("×", () => deleteAisle(sid, idx), "am-icon-btn del", {
              "aria-label": `Delete ${a.title}`,
              ...(aisles.length <= 1 ? { disabled: "" } : {}),
            })
          )
        )
      )
    );

    storePanel.replaceChildren(
      make("h3", { textContent: "Shops & aisles" }),
      make("p", {
        className: "catalog-status",
        textContent: `Pick a shop to customise its walking order, rename aisles, or add/remove sections. ${overrideCount} remembered item${overrideCount === 1 ? "" : "s"} for ${sName}.`,
      }),
      shopChips,
      shopActions,
      make("div", { className: "am-store-actions", style: "margin-top:.85rem;align-items:center;justify-content:space-between" },
        make("strong", { textContent: `${sName} aisles (${aisles.length})`, style: "font-size:.96rem" }),
        make("div", { style: "display:flex;gap:.35rem;flex-wrap:wrap" },
          btn("+ Add aisle", () => openAddAisleDialog(sid), "list-btn"),
          btn("Reset", () => {
            showConfirm(
              `Reset ${sName} aisles?`,
              `Restores the default 17 UK aisles for ${sName}. Your shopping list items stay safe and will be placed into matching aisles.`,
              "Reset aisles",
              () => {
                delete store.storeAisles[sid];
                delete store.storeLayouts[sid];
                saveStore();
                hydrateListSectionsForStore(activeList(), sid, { reApplyOverrides: true });
                syncAisleDropdowns();
                redrawAll();
                renderStorePanel();
                toast(`Reset ${sName} to default aisles`);
              },
              true
            );
          }, "list-btn")
        )
      ),
      aisleListEl
    );
  }

  // Add Rename button to every list row in the Lists manager
  const baseRenderListsManager = renderListsManager;
  renderListsManager = () => {
    baseRenderListsManager();
    const rows = [...listsContainer.querySelectorAll(".list-item")];
    rows.forEach((row, i) => {
      const list = store.lists[i];
      if (!list) return;
      const renameBtn = btn("Rename", () => {
        const input = make("input", { type: "text", value: list.name, maxlength: 48, ariaLabel: "List name" });
        listRenameDialog.replaceChildren(
          make("h3", { id: "amListRenameTitle", textContent: "Rename list" }),
          make("div", { className: "am-edit-grid" }, input),
          make("div", { className: "am-actions" },
            btn("Cancel", () => listRenameDialog.close(), "list-btn"),
            btn("Save", () => {
              const nm = input.value.trim();
              if (!nm) { input.focus(); return; }
              list.name = nm;
              saveStore();
              updateHeader();
              renderListsManager();
              listRenameDialog.close();
              toast(`Renamed list to “${nm}”`);
            }, "add-btn")
          )
        );
        listRenameDialog.showModal();
        setTimeout(() => input.focus(), 20);
      }, "list-btn");
      const delBtn = row.querySelector(".list-btn.danger");
      if (delBtn) delBtn.before(renameBtn);
      else row.append(renameBtn);
    });
  };

  viewLists.prepend(storePanel);

  // Clean, curated Voice Guide panel in More tab (free HD neural + readable offline fallback)
  const voiceApi = window.AisleMateVoice;
  if (voiceApi) {
    const legacyVoiceDetails = $("#voiceSettings");
    const legacyVoiceBtn = $("#btnVoice");
    if (legacyVoiceDetails) legacyVoiceDetails.hidden = true;
    if (legacyVoiceBtn) legacyVoiceBtn.hidden = true;

    const voicePanel = make("div", { className: "add-panel am-voice-panel", id: "amVoicePanel" });
    const renderVoicePanel = () => {
      const enabled = voiceApi.isEnabled();
      const selected = voiceApi.getSelected();
      const neural = voiceApi.getNeuralVoices();
      const hdReady = voiceApi.isNeuralAvailable();
      const deviceVoices = voiceApi.getDeviceVoices();

      const toggleBtn = make("button", {
        type: "button",
        className: `am-voice-toggle${enabled ? " on" : ""}`,
        textContent: enabled ? "Voice on" : "Voice off",
        onclick: () => {
          voiceApi.setEnabled(!enabled);
          if (!enabled) voiceApi.speak("Voice guidance is on. Ready when you are.", { force: true });
        },
      });

      const autoBtn = make("button", {
        type: "button",
        className: `am-voice-auto${selected === "" ? " active" : ""}`,
        onclick: () => {
          voiceApi.select("");
          voiceApi.speak("Automatic voice selected. I'll guide you aisle by aisle.", { force: true, voiceOverride: "" });
        },
      },
        make("span", { textContent: "Automatic" }),
        make("small", { textContent: hdReady ? "Best free HD voice · Offline fallback" : "Best phone voice" })
      );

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

      const statusEl = make("p", { className: "am-voice-status", id: "amVoiceStatus", role: "status", ariaLive: "polite" });
      const applyStatus = (st) => {
        statusEl.textContent = st && st.message ? st.message : "";
        statusEl.classList.toggle("warn", Boolean(st && st.kind === "fallback"));
      };
      applyStatus(voiceApi.getStatus ? voiceApi.getStatus() : null);

      const children = [
        make("div", { className: "am-voice-head" },
          make("h3", { textContent: "Voice guide" }),
          toggleBtn
        ),
        make("p", {
          className: "am-voice-sub",
          textContent: hdReady
            ? "Free HD natural voices (no API key). Tap any voice to pick and hear a sample. Falls back to your phone voice automatically if signal drops."
            : "Uses voices installed on your device. Automatic picks the clearest British English voice available.",
        }),
        statusEl,
        autoBtn,
      ];

      if (hdReady && neural.length) {
        children.push(hdGrid);
      }

      if (deviceVoices.length) {
        const offlineList = make("div", { className: "am-voice-offline-list" });
        for (const dv of deviceVoices.slice(0, 12)) {
          const active = selected === dv.voiceURI;
          const label = voiceApi.prettyVoiceLabel(dv);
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
            make("span", { textContent: label }),
            make("button", {
              type: "button",
              className: "am-voice-play",
              ariaLabel: `Preview ${label}`,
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
          open: Boolean(!hdReady || (selected && !selected.startsWith("neural:"))),
        },
          make("summary", { textContent: `Phone & offline voices (${Math.min(deviceVoices.length, 12)})` }),
          offlineList
        );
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
    viewLists.append(voicePanel);
  }

  syncStoreSelects();
  renderStorePanel();
  renderListsManager();

  // ---------- 8. RECIPE SERVING SCALER & ON-LIST CHECK (NO PANTRY) ----------
  const recipeDialog = $("#recipeDialog");
  const recipeAddBtn = $("#recipeAdd");
  const staticIngredientsUl = $("#recipeIngredients");
  const staticIngredientsH4 = staticIngredientsUl?.previousElementSibling;
  const baseShowRecipe = showRecipe;
  showRecipe = (meal) => {
    baseShowRecipe(meal);
    recipeDialog.querySelector("#amRecipeControls")?.remove();
    const baseServings = Number(meal.servings) || 4;
    let multiplier = 1;
    const onListSet = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const scaleSel = make("select", { ariaLabel: "Recipe serving size" },
      new Option(`½× (${Math.max(1, Math.round(baseServings * 0.5))} servings)`, "0.5"),
      new Option(`1× (${baseServings} servings)`, "1"),
      new Option(`1.5× (${Math.round(baseServings * 1.5)} servings)`, "1.5"),
      new Option(`2× (${baseServings * 2} servings)`, "2"),
      new Option(`4× (${baseServings * 4} servings)`, "4")
    );
    scaleSel.value = "1";
    const checksBox = make("div", { className: "am-review-list" });
    const draft = (meal.ingredients || []).map((ing) => {
      const parsed = ShoppingCore.shoppingIngredient(ing);
      const norm = ShoppingCore.normalizeName(parsed.name);
      const onList = onListSet.has(norm);
      return { ...parsed, onList, include: !onList };
    });
    const syncAddLabel = () => {
      const n = draft.filter((d) => d.include).length;
      recipeAddBtn.textContent = n ? `Add ${n} ingredient${n === 1 ? "" : "s"}` : "Nothing selected";
      recipeAddBtn.disabled = n === 0;
    };
    const drawChecks = () => {
      checksBox.replaceChildren(
        ...draft.map((d) => {
          const scaled = Math.round(d.qty * multiplier * 100) / 100;
          const cb = make("input", { type: "checkbox", checked: d.include, ariaLabel: `Add ${d.name}` });
          cb.onchange = () => { d.include = cb.checked; syncAddLabel(); };
          const status = d.onList ? make("span", { className: "am-badge est", textContent: "On list" }) : null;
          return make("label", { className: "am-checkline" }, cb, `${scaled} ${d.unit} ${d.name}`, status);
        })
      );
      syncAddLabel();
    };
    scaleSel.onchange = () => { multiplier = Number(scaleSel.value) || 1; drawChecks(); };
    drawChecks();
    // Hide the duplicate static list so ingredients appear once cleanly
    if (staticIngredientsUl) staticIngredientsUl.classList.add("am-recipe-hidden");
    if (staticIngredientsH4 && staticIngredientsH4.tagName === "H4") staticIngredientsH4.classList.add("am-recipe-hidden");
    const controls = make("div", { id: "amRecipeControls", className: "add-panel", style: "margin:.75rem 0;border:1px solid var(--line)" },
      make("h4", { textContent: "Ingredients & serving size", style: "margin:0 0 .45rem" }),
      scaleSel,
      checksBox
    );
    if (staticIngredientsH4) staticIngredientsH4.before(controls);
    else recipeAddBtn.before(controls);

    recipeAddBtn.onclick = () => {
      const chosen = draft.filter((d) => d.include);
      if (!chosen.length) { toast("Every ingredient is already on your list."); recipeDialog.close(); return; }
      addSmartItems(chosen.map((d) => ({
        name: d.name,
        qty: Math.round(d.qty * multiplier * 100) / 100,
        unit: d.unit,
        source: { type: "recipe", label: meal.name, qty: Math.round(d.qty * multiplier * 100) / 100, unit: d.unit },
      })));
      toast(`Added ${chosen.length} ingredient${chosen.length === 1 ? "" : "s"} from ${meal.name}`);
      recipeDialog.close();
    };
  };

  // ---------- 9. ANDROID BACK & EXIT CONFIRMATION DIALOG ----------
  const exitDialog = make("dialog", { id: "exitDialog", className: "am-dialog" });
  exitDialog.setAttribute("aria-labelledby", "exitDialogTitle");
  exitDialog.append(
    make("h3", { id: "exitDialogTitle", textContent: "Exit AisleMate?" }),
    make("p", { className: "catalog-status", textContent: "Are you sure you want to close AisleMate?" }),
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
    if (confirmDialog.open) { confirmDialog.close(); return true; }
    if (barcodeDialog.open) { closeBarcodeScanner(); return true; }
    if (voiceDialog.open) { try { speechRec?.stop(); } catch {} voiceDialog.close(); return true; }
    if (editDialog.open) { editDialog.close(); return true; }
    if (aisleDialog.open) { aisleDialog.close(); return true; }
    if (shopDialog.open) { shopDialog.close(); return true; }
    if (shopSwitchDialog.open) { shopSwitchDialog.close(); return true; }
    if (listRenameDialog.open) { listRenameDialog.close(); return true; }
    if (exitDialog.open) { exitDialog.close(); return true; }
    if ($("#photoDialog") && !$("#photoDialog").hidden) { $("#photoCancel")?.click(); return true; }
    if (typeof prevAppBack === "function") {
      if (document.querySelector("dialog[open]")) return prevAppBack();
      if (document.body.classList.contains("in-aisle") && !viewTour.hidden) {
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
    prevShow(which);
    syncStoreSelects();
    syncAisleDropdowns();
    if (which === "tour") {
      hydrateListSectionsForStore(activeList(), activeStoreId(), { reApplyOverrides: false });
      refreshCurrent();
    }
    if (which === "list") {
      hydrateListSectionsForStore(activeList(), activeStoreId(), { reApplyOverrides: false });
      renderBudgetBar();
      renderFavouritesBar();
      renderFullList();
    }
    if (which === "lists") {
      renderStorePanel();
      renderListsManager();
    }
  };

  // Keep newly created / switched lists synced with their shop's custom aisles
  const prevSwitchList = switchList;
  switchList = (id) => {
    prevSwitchList(id);
    const sid = activeStoreId();
    hydrateListSectionsForStore(activeList(), sid, { reApplyOverrides: true });
    syncStoreSelects();
    syncAisleDropdowns();
    renderBudgetBar();
    renderFavouritesBar();
    renderFullList();
    refreshCurrent();
  };

  // Initial render
  renderBudgetBar();
  renderFavouritesBar();
  renderFullList();
  refreshCurrent();
})();
