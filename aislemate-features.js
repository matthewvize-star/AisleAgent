/* AisleMate upgraded features: live camera barcode scanning, voice entry,
 * structured handwriting review, per-store aisle layouts & verified overrides,
 * pantry tracking, budget tracker, favourites, compact mode, search,
 * collapsible aisles, recipe pantry check & serving scaler, and Exit confirmation.
 */
(function () {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const make = (tag, props = {}, ...children) => {
    const el = Object.assign(document.createElement(tag), props);
    for (const c of children) if (c != null && c !== false) el.append(c);
    return el;
  };
  const btn = (text, onclick, className = "list-btn", attrs = {}) => {
    const b = make("button", { type: "button", textContent: text, onclick, className });
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    return b;
  };
  const native = window.NativeTts || {};
  const UNITS = ["each", "pack", "tin", "bottle", "bag", "box", "jar", "carton", "pint", "loaf", "bunch", "roll", "tub", "tray", "punnet", "g", "kg", "ml", "l"];
  const BASE_STORES = [
    { id: "tesco", name: "Tesco", tags: ["tesco"] },
    { id: "asda", name: "Asda", tags: ["asda"] },
    { id: "sainsburys", name: "Sainsbury’s", tags: ["sainsbury-s", "sainsburys", "sainsbury"] },
    { id: "morrisons", name: "Morrisons", tags: ["morrisons"] },
    { id: "aldi", name: "Aldi", tags: ["aldi"] },
    { id: "lidl", name: "Lidl", tags: ["lidl"] },
    { id: "waitrose", name: "Waitrose", tags: ["waitrose"] },
  ];

  // Safe store extensions (never drops existing user data)
  store.aisleOverrides = store.aisleOverrides && typeof store.aisleOverrides === "object" ? store.aisleOverrides : {};
  store.storeLayouts = store.storeLayouts && typeof store.storeLayouts === "object" ? store.storeLayouts : {};
  store.customStores = Array.isArray(store.customStores) ? store.customStores : [];
  store.pantry = Array.isArray(store.pantry) ? store.pantry : [];
  store.favourites = Array.isArray(store.favourites) ? store.favourites : [];
  store.barcodes = store.barcodes && typeof store.barcodes === "object" ? store.barcodes : {};
  store.budgets = store.budgets && typeof store.budgets === "object" ? store.budgets : {};

  let listFilterQuery = "";
  let compactMode = localStorage.getItem("aislemate-compact") === "1";
  const collapsedAisles = new Set(JSON.parse(localStorage.getItem("aislemate-collapsed") || "[]"));

  function saveCollapsed() {
    try { localStorage.setItem("aislemate-collapsed", JSON.stringify([...collapsedAisles])); } catch {}
  }

  function allStores() {
    const customs = store.customStores.filter((s) => s && s.id && s.name);
    return [...BASE_STORES, ...customs];
  }

  function activeStoreId() {
    const list = activeList();
    return list?.storeId || selectedSupermarket || "tesco";
  }

  function activeStoreName(id = activeStoreId()) {
    return allStores().find((s) => s.id === id)?.name || "Custom store";
  }

  function syncStoreSelects() {
    if (!supermarketSelect) return;
    const current = activeStoreId();
    supermarketSelect.replaceChildren(
      ...allStores().map((s) => new Option(s.name, s.id))
    );
    if (allStores().some((s) => s.id === current)) supermarketSelect.value = current;
  }

  function registerCustomStoreInRetailers() {
    for (const cs of store.customStores) {
      if (cs && cs.id && cs.name && !RETAILERS[cs.id]) {
        RETAILERS[cs.id] = { name: cs.name, tags: [] };
      }
    }
  }
  registerCustomStoreInRetailers();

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
    toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
  }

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
  function isAisleVerified(itemName, storeId = activeStoreId()) {
    const norm = ShoppingCore.normalizeName(itemName);
    return Boolean(store.aisleOverrides?.[storeId]?.[norm]);
  }
  function resolveAisle(name, categories = [], storeId = activeStoreId()) {
    return ShoppingCore.resolveAisleForStore(name, categories, storeId, store.aisleOverrides);
  }
  function applyStoreLayoutToList(list, storeId = list.storeId || activeStoreId()) {
    const layout = store.storeLayouts?.[storeId];
    if (!Array.isArray(layout) || !layout.length) return;
    const rank = (sec) => {
      const i = layout.indexOf(sec.id);
      return i >= 0 ? i : 999;
    };
    list.sections.sort((a, b) => rank(a) - rank(b));
  }
  function moveItemByOverride(item, targetStoreId = activeStoreId()) {
    const res = resolveAisle(item.name, [], targetStoreId);
    return { aisleId: res.aisleId, verified: res.verified };
  }
  function addSmartItems(entries) {
    const sid = activeStoreId();
    const prepared = entries.map((e) => {
      const resolved = e.aisleId ? { aisleId: e.aisleId, verified: Boolean(e.verified) } : resolveAisle(e.name, [], sid);
      return {
        qty: 1,
        unit: "each",
        ...e,
        aisleId: resolved.aisleId,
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

  // Inject polished styles matching the existing Figtree / #10231c / #1f6b4f / #c6f36b design
  const style = make("style", {
    textContent: `
      .am-badge{display:inline-flex;align-items:center;gap:.2rem;margin-left:.35rem;padding:.08rem .42rem;border-radius:999px;font-size:.66rem;font-weight:700;vertical-align:middle}
      .am-badge.verified{background:#dcf4e8;color:#0f5132}
      .am-badge.est{background:#eef1ee;color:#5d6b63}
      .am-badge.warn{background:#fff0d4;color:#8a5300}
      .am-badge.bad{background:#fde2e4;color:#9b1c26}
      .am-toolbar{display:flex;gap:.45rem;flex-wrap:wrap;margin-bottom:.7rem}
      .am-toolbar button{flex:1;min-width:6.2rem;min-height:2.7rem;padding:.5rem .75rem;border:1.5px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);font-weight:700;font-size:.86rem}
      .am-toolbar button.primary{background:var(--ink);color:#fff;border-color:var(--ink)}
      .am-toolbar button.accent{background:var(--lime);color:var(--ink);border-color:var(--lime)}
      .am-search-row{display:flex;gap:.45rem;align-items:center;margin-bottom:.7rem}
      .am-search-row input{flex:1;min-height:2.7rem;padding:.5rem .85rem;border-radius:999px;border:1px solid var(--line);background:#fff}
      .am-search-row button{min-height:2.7rem;padding:0 .85rem;border-radius:999px;border:1.5px solid var(--line);background:#fff;color:var(--ink);font-weight:700;font-size:.8rem;white-space:nowrap}
      .am-budget{background:#10231c;color:#fff;border-radius:18px;padding:.85rem 1rem;margin-bottom:.8rem;display:grid;gap:.45rem}
      .am-budget-top{display:flex;justify-content:space-between;align-items:baseline;gap:.5rem;flex-wrap:wrap}
      .am-budget strong{font-size:1.12rem}
      .am-budget small{color:#b7cac0;font-size:.76rem}
      .am-budget-bar{height:6px;border-radius:999px;background:rgba(255,255,255,.16);overflow:hidden}
      .am-budget-bar>i{display:block;height:100%;background:var(--lime);transition:width .25s}
      .am-budget-bar.over>i{background:#ff7a70}
      .am-budget-edit{display:flex;gap:.4rem;align-items:center;margin-top:.2rem}
      .am-budget-edit input{width:6rem;min-height:2.1rem;padding:.25rem .5rem;border-radius:8px;border:0;background:rgba(255,255,255,.12);color:#fff}
      .am-budget-edit button{min-height:2.1rem;padding:0 .65rem;border-radius:999px;border:0;background:var(--lime);color:#10231c;font-weight:800;font-size:.75rem}
      .am-aisle-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;width:100%;border:0;background:none;padding:.35rem 0;text-align:left;cursor:pointer;color:var(--ink)}
      .am-aisle-head h2{margin:0;font-size:1.08rem}
      .am-aisle-head span{font-size:.78rem;color:var(--muted);font-weight:700}
      body.am-compact label.item{min-height:2.35rem!important;padding:.2rem 0!important}
      body.am-compact .item-note{display:none}
      body.am-compact .section-card{padding:.45rem .85rem .55rem!important;margin-bottom:.55rem!important}
      .am-dialog{width:calc(100% - 1.4rem);max-width:30rem;max-height:88vh;overflow:auto;padding:1.1rem;border:0;border-radius:22px;background:#fff;color:var(--ink)}
      .am-dialog::backdrop{background:rgba(16,35,28,.58)}
      .am-dialog h3{margin:0 0 .35rem;font-size:1.2rem}
      .am-video-wrap{position:relative;width:100%;aspect-ratio:4/3;background:#0d1713;border-radius:16px;overflow:hidden;margin:.6rem 0}
      .am-video-wrap video{width:100%;height:100%;object-fit:cover;display:block}
      .am-reticle{position:absolute;inset:25% 12%;border:2px solid var(--lime);border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.35);pointer-events:none}
      .am-review-list{display:grid;gap:.45rem;margin:.6rem 0}
      .am-review-row{display:grid;grid-template-columns:auto 1fr auto;gap:.4rem .5rem;align-items:center;padding:.55rem .65rem;border:1px solid var(--line);border-radius:12px;background:#f9faf7}
      .am-review-row.uncertain{border-color:#e5a93d;background:#fffaf0}
      .am-review-fields{display:flex;gap:.35rem;flex-wrap:wrap;grid-column:2/4}
      .am-review-fields input,.am-review-fields select{min-height:2.2rem;padding:.25rem .45rem;border-radius:8px;border:1px solid var(--line);background:#fff;font-size:.85rem}
      .am-review-fields .nm{flex:2;min-width:8rem}
      .am-review-fields .qt{width:4rem}
      .am-review-fields .un{width:5.4rem}
      .am-store-layout-row{display:flex;align-items:center;justify-content:space-between;gap:.4rem;padding:.4rem 0;border-top:1px solid var(--line)}
      .am-store-layout-row button{min-height:2rem;padding:0 .6rem;border-radius:8px;border:1px solid var(--line);background:#fff;font-weight:800}
      .am-pantry-row{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.55rem 0;border-top:1px solid var(--line);flex-wrap:wrap}
      .am-pantry-meta{font-size:.76rem;color:var(--muted)}
      .am-edit-grid{display:grid;gap:.5rem;margin:.6rem 0}
      .am-edit-row{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}
      .am-edit-grid label{display:grid;gap:.2rem;font-size:.78rem;font-weight:700;color:var(--muted)}
      .am-edit-grid input,.am-edit-grid select{width:100%;min-height:2.6rem;padding:.4rem .6rem;border-radius:10px;border:1px solid var(--line);background:var(--paper);color:var(--ink)}
      .am-checkline{display:flex;align-items:center;gap:.45rem;font-size:.85rem;font-weight:650;color:var(--ink);margin:.2rem 0}
      .am-actions{display:flex;gap:.45rem;flex-wrap:wrap;justify-content:flex-end;margin-top:.8rem}
      .am-exit-actions{display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem}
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
    make("div", { className: "am-toolbar" },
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
    // 1. Try local server proxy (/off-product/:code) first (avoids CORS in web preview)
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
    if (found) {
      const resolved = resolveAisle(found.name, found.categories || [], activeStoreId());
      barcodeStatus.textContent = found.fromCache
        ? `Found in offline cache (${code}).`
        : `Found on Open Food Facts & saved for offline (${code}).`;
      const addBtn = btn("Add to list", () => {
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
      }, "add-btn");
      barcodeResultBox.replaceChildren(
        make("div", { className: "add-panel", style: "margin:.5rem 0 0" },
          make("strong", { textContent: found.name }),
          make("p", { className: "catalog-status", textContent: `${found.quantity ? found.quantity + " · " : ""}Aisle: ${aisleTitle(resolved.aisleId)} (${resolved.verified ? "Verified" : "Estimated"})` }),
          make("div", { className: "am-actions" },
            btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
            addBtn
          )
        )
      );
      return;
    }
    // Unknown or offline: offer clean manual save & cache!
    barcodeStatus.textContent = `No match for ${code} (unknown or offline). Save it manually for next time:`;
    const nameInput = make("input", { type: "text", placeholder: "Product name", ariaLabel: "Product name" });
    const sizeInput = make("input", { type: "text", placeholder: "Size / weight (optional, e.g. 500g)", ariaLabel: "Size" });
    const aisleSel = make("select", { ariaLabel: "Aisle" }, ...AISLE_TEMPLATE.map((a) => new Option(a.title, a.id)));
    barcodeResultBox.replaceChildren(
      make("div", { className: "add-panel am-edit-grid", style: "margin:.5rem 0 0" },
        nameInput, sizeInput, aisleSel,
        make("div", { className: "am-actions" },
          btn("Scan another", () => { barcodeResultBox.replaceChildren(); startBarcodeLoop(); }, "list-btn"),
          btn("Save & add", () => {
            const nm = nameInput.value.trim();
            if (!nm) { nameInput.focus(); return; }
            store.barcodes[code] = { code, name: nm, quantity: sizeInput.value.trim(), aisleId: aisleSel.value, source: "manual" };
            const sid = activeStoreId();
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
    // ZXing fallback (bundled in APK via /ocr/zxing.js)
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
      barcodeStatus.textContent = "Live decoder unavailable in this browser. Type the barcode below or use a supported Android browser/APK.";
    }
  }

  async function openBarcodeScanner() {
    barcodeResultBox.replaceChildren();
    barcodeManualInput.value = "";
    barcodeDialog.showModal();
    if (!navigator.mediaDevices?.getUserMedia) {
      barcodeStatus.textContent = "Live camera is unavailable here. Enter a barcode below or upload a photo.";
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

  // Upgrade existing "Scan a barcode" button to open the LIVE camera scanner directly
  const oldScanBtn = [...viewList.querySelectorAll("button")].find((b) => b.textContent.includes("Scan a barcode"));
  if (oldScanBtn) {
    oldScanBtn.textContent = "Live barcode scan";
    oldScanBtn.onclick = openBarcodeScanner;
  }

  // ---------- 2. VOICE SHOPPING-LIST ENTRY ----------
  const voiceDialog = make("dialog", { id: "voiceEntryDialog", className: "am-dialog" });
  voiceDialog.setAttribute("aria-labelledby", "voiceEntryTitle");
  const voiceTranscript = make("textarea", {
    placeholder: "Example: Two bottles of milk, a loaf of bread, six eggs and a bag of potatoes",
    ariaLabel: "Spoken shopping items",
    style: "width:100%;min-height:4.5rem;padding:.6rem;border-radius:12px;border:1px solid var(--line)",
  });
  const voiceStatus = make("p", { className: "catalog-status", textContent: "Tap Listen or type/paste a phrase, then review the parsed items." });
  const voiceReviewBox = make("div", { className: "am-review-list" });
  let speechRec = null;
  let parsedVoiceDraft = [];

  function renderVoiceReview() {
    parsedVoiceDraft = ShoppingCore.parseVoiceInput(voiceTranscript.value);
    if (!parsedVoiceDraft.length) {
      voiceReviewBox.replaceChildren(make("p", { className: "catalog-status", textContent: "No items parsed yet." }));
      return;
    }
    voiceReviewBox.replaceChildren(
      ...parsedVoiceDraft.map((item, idx) => {
        const res = resolveAisle(item.name, [], activeStoreId());
        item.aisleId = res.aisleId;
        item.verified = res.verified;
        const cb = make("input", { type: "checkbox", checked: true, ariaLabel: `Include ${item.name}` });
        const nm = make("input", { className: "nm", type: "text", value: item.name, ariaLabel: "Item name" });
        const qt = make("input", { className: "qt", type: "number", min: 0.1, step: "any", value: item.qty, ariaLabel: "Quantity" });
        const un = make("select", { className: "un", ariaLabel: "Unit" }, ...UNITS.map((u) => new Option(u, u)));
        if (!UNITS.includes(item.unit)) un.add(new Option(item.unit, item.unit));
        un.value = item.unit;
        const ai = make("select", { ariaLabel: "Aisle" }, ...AISLE_TEMPLATE.map((a) => new Option(a.title, a.id)));
        ai.value = item.aisleId;
        cb.onchange = () => { item._skip = !cb.checked; };
        nm.oninput = () => { item.name = nm.value.trim(); };
        qt.oninput = () => { item.qty = Number(qt.value) || 1; };
        un.onchange = () => { item.unit = un.value; };
        ai.onchange = () => { item.aisleId = ai.value; };
        return make("div", { className: "am-review-row" },
          cb,
          make("strong", { textContent: `${item.name} (${res.verified ? "Verified" : "Est."})` }),
          make("span", { className: "am-badge est", textContent: aisleTitle(item.aisleId) }),
          make("div", { className: "am-review-fields" }, nm, qt, un, ai)
        );
      })
    );
  }

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      voiceStatus.textContent = "Speech recognition isn’t available in this browser. Type or paste your phrase below instead.";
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
        if (voiceTranscript.value.trim()) voiceStatus.textContent = "Check the items below, then tap Add selected.";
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
      btn("Parse text", renderVoiceReview, "accent"),
      btn("Clear", () => { voiceTranscript.value = ""; renderVoiceReview(); }, "list-btn")
    ),
    voiceReviewBox,
    make("div", { className: "am-actions" },
      btn("Cancel", () => { try { speechRec?.stop(); } catch {} voiceDialog.close(); }, "list-btn"),
      btn("Add selected", () => {
        const chosen = parsedVoiceDraft.filter((i) => !i._skip && i.name);
        if (!chosen.length) return;
        addSmartItems(chosen.map((i) => ({
          name: i.name, qty: i.qty, unit: i.unit, aisleId: i.aisleId, verified: isAisleVerified(i.name),
          source: { type: "voice", label: "Voice entry", qty: i.qty, unit: i.unit },
        })));
        toast(`Added ${chosen.length} voice item${chosen.length === 1 ? "" : "s"}`);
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
  const photoText = $("#photoText");
  const photoReviewBox = make("div", { className: "am-review-list", id: "photoReviewChecklist" });
  const photoProgress = $("#photoProgress");
  let ocrReviewItems = [];
  if (photoText) {
    const syncPhotoReview = () => {
      const parsed = ShoppingCore.parseHandwritingLines(photoText.value);
      ocrReviewItems = parsed.map((p) => {
        const res = resolveAisle(p.name, [], activeStoreId());
        return { ...p, aisleId: res.aisleId, verified: res.verified, include: !p.uncertain };
      });
      if (!ocrReviewItems.length) {
        photoReviewBox.replaceChildren();
        return;
      }
      photoReviewBox.replaceChildren(
        make("p", { className: "catalog-status", textContent: "Review before adding. Uncertain lines are unticked automatically:" }),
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
            it.uncertain ? make("span", { className: "am-badge warn", textContent: "Check" }) : make("span", { className: "am-badge est", textContent: aisleTitle(it.aisleId) }),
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
    const addReviewedBtn = btn("Add ticked items", () => {
      const selected = ocrReviewItems.filter((i) => i.include && i.name);
      if (!selected.length) { toast("Tick at least one verified item to add."); return; }
      addSmartItems(selected.map((i) => ({
        name: i.name, qty: i.qty, unit: i.unit,
        source: { type: "ocr", label: "Handwriting scan", qty: i.qty, unit: i.unit },
      })));
      $("#photoCancel")?.click();
      showView("list");
      toast(`Added ${selected.length} checked item${selected.length === 1 ? "" : "s"}`);
    }, "add-btn");
    $("#photoCreate")?.after(addReviewedBtn);
  }

  // ---------- 4. LIST TOOLBAR, SEARCH, COMPACT MODE, FAVOURITES & BUDGET ----------
  const quickToolbar = make("div", { className: "am-toolbar" },
    btn("Scan barcode", openBarcodeScanner, "primary"),
    btn("Voice add", openVoiceEntry, "accent"),
    btn("Handwriting", () => $("#btnHandwriting")?.click(), "list-btn")
  );
  const searchInput = make("input", { type: "search", placeholder: "Filter items on this list…", ariaLabel: "Filter list items" });
  const compactToggle = btn(compactMode ? "Comfortable" : "Compact", () => {
    compactMode = !compactMode;
    document.body.classList.toggle("am-compact", compactMode);
    localStorage.setItem("aislemate-compact", compactMode ? "1" : "0");
    compactToggle.textContent = compactMode ? "Comfortable" : "Compact";
  }, "list-btn");
  const searchBar = make("div", { className: "am-search-row" }, searchInput, compactToggle);
  searchInput.addEventListener("input", () => {
    listFilterQuery = searchInput.value.trim().toLowerCase();
    renderFullList();
  });

  const budgetBox = make("div", { className: "am-budget", id: "amBudgetBox" });
  function renderBudgetBar() {
    const list = activeList();
    const allItems = sections().flatMap((s) => s.items.map((it) => ({ ...it, aisleId: s.id })));
    const total = allItems.reduce((sum, it) => sum + itemTotalCost(it).total, 0);
    const customCount = allItems.filter((it) => typeof it.price === "number").length;
    const budget = Number(store.budgets?.[list.id]) || 0;
    const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 0;
    const over = budget > 0 && total > budget;
    const budgetInput = make("input", { type: "number", min: 0, step: "0.5", value: budget || "", placeholder: "£ budget", ariaLabel: "List budget in GBP" });
    budgetBox.replaceChildren(
      make("div", { className: "am-budget-top" },
        make("strong", { textContent: `Est. basket: £${total.toFixed(2)}${budget > 0 ? ` / £${budget.toFixed(2)}` : ""}` }),
        make("small", { textContent: budget > 0 ? (over ? `£${(total - budget).toFixed(2)} over budget` : `£${(budget - total).toFixed(2)} remaining`) : `${customCount} custom · est. UK prices, not live` })
      ),
      ...(budget > 0 ? [make("div", { className: `am-budget-bar${over ? " over" : ""}` }, make("i", { style: `width:${pct}%` }))] : []),
      make("div", { className: "am-budget-edit" },
        make("small", { textContent: "Budget (£):" }),
        budgetInput,
        btn("Set", () => {
          const val = Number(budgetInput.value);
          if (val > 0) store.budgets[list.id] = val;
          else delete store.budgets[list.id];
          saveStore();
          renderBudgetBar();
        }, ""),
        make("small", { style: "margin-left:auto", textContent: `Store: ${activeStoreName()}` })
      )
    );
  }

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

  viewList.prepend(budgetBox, quickToolbar, searchBar, favBox);

  // Override renderItemRow to show Verified vs Estimated aisle badge & custom/est GBP price
  const baseRenderItemRow = renderItemRow;
  renderItemRow = (sec, it, opts) => {
    const row = baseRenderItemRow(sec, it, opts);
    const nameEl = row.querySelector(".item-name");
    if (nameEl) {
      const verified = Boolean(it.aisleVerified || isAisleVerified(it.name));
      nameEl.append(make("span", {
        className: `am-badge ${verified ? "verified" : "est"}`,
        textContent: verified ? "Verified" : "Est.",
        title: verified ? `Saved for ${activeStoreName()}` : "Estimated aisle — edit to verify",
      }));
      const existingPrice = nameEl.querySelector(".price");
      const cost = itemTotalCost({ ...it, aisleId: sec.id });
      const label = `${cost.source === "estimate" ? "~" : ""}£${cost.total.toFixed(2)}`;
      if (existingPrice) existingPrice.textContent = label;
      else nameEl.append(make("small", { className: "price", style: "margin-left:.45rem;opacity:.7;font-weight:600", textContent: label }));
    }
    const editBtn = row.querySelector(".item-actions .qty-btn");
    if (editBtn && editBtn.textContent === "✎") {
      editBtn.onclick = (e) => {
        e.preventDefault();
        openEnhancedEdit(sec, it);
      };
    }
    return row;
  };

  // Override renderFullList for live search filtering + collapsible aisle sections
  const baseRenderFullList = renderFullList;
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
        },
      },
        make("h2", { textContent: sec.title }),
        make("span", { textContent: `${remaining}/${items.length} left ${isClosed ? "▸" : "▾"}` })
      );
      card.append(head);
      if (!isClosed) {
        const meta = make("div", { className: "aisle-meta", textContent: sec.tip || "" });
        card.append(meta);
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
            : "Your list is empty. Use Voice add, Scan barcode, Handwriting, or Add your own item below.",
        })
      ));
    }
    renderBudgetBar();
    renderFavouritesBar();
  };

  // Enhanced Edit Dialog (name, qty, unit, aisle + remember for store, note, price £, favourite, move to pantry, delete+undo)
  const editDialog = make("dialog", { id: "amEditDialog", className: "am-dialog" });
  editDialog.setAttribute("aria-labelledby", "amEditTitle");
  document.body.append(editDialog);

  function openEnhancedEdit(sec, it) {
    const sid = activeStoreId();
    const sName = activeStoreName(sid);
    const nameIn = make("input", { type: "text", value: it.name });
    const qtyIn = make("input", { type: "number", min: 0.1, step: "any", value: it.qty || 1 });
    const unitIn = make("select", {}, ...UNITS.map((u) => new Option(u, u)));
    if (it.unit && !UNITS.includes(it.unit)) unitIn.add(new Option(it.unit, it.unit));
    unitIn.value = it.unit || "each";
    const aisleIn = make("select", {}, ...AISLE_TEMPLATE.map((a) => new Option(a.title, a.id)));
    aisleIn.value = sec.id;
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
        make("label", { className: "am-checkline" }, rememberCb, `Remember aisle for ${sName} (Verified)`),
        make("label", { className: "am-checkline" }, favCb, "Save to Favourites")
      ),
      make("div", { className: "am-actions" },
        btn("Move to pantry", () => {
          upsertPantry({ name: nameIn.value.trim() || it.name, qty: Number(qtyIn.value) || 1, unit: unitIn.value, status: "in_stock" });
          take();
          persistDone();
          redrawAll();
          editDialog.close();
          toast(`Moved ${it.name} to Pantry`);
        }, "list-btn"),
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
        btn("Cancel", () => editDialog.close(), "list-btn"),
        btn("Save", () => {
          const nextName = nameIn.value.trim() || it.name;
          const nextQty = Number(qtyIn.value) || it.qty || 1;
          const nextUnit = unitIn.value || "each";
          const nextPrice = priceIn.value === "" ? undefined : Number(priceIn.value);
          const to = activeList().sections.find((s) => s.id === aisleIn.value) || sec;
          const ticked = take();
          const verified = rememberCb.checked || (aisleIn.value !== sec.id);
          if (rememberCb.checked || aisleIn.value !== sec.id) {
            store.aisleOverrides[sid] = store.aisleOverrides[sid] || {};
            store.aisleOverrides[sid][ShoppingCore.normalizeName(nextName)] = to.id;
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
          // Sync favourites
          const norm = ShoppingCore.normalizeName(nextName);
          store.favourites = store.favourites.filter((f) => ShoppingCore.normalizeName(f.name) !== norm);
          if (favCb.checked) store.favourites.push({ name: nextName, qty: nextQty, unit: nextUnit, ...(next.price !== undefined ? { price: next.price } : {}) });
          persistDone();
          redrawAll();
          editDialog.close();
        }, "add-btn")
      )
    );
    editDialog.showModal();
  }

  // ---------- 5. STORE PROFILES & SEPARATE AISLE LAYOUTS ----------
  const storePanel = make("div", { className: "add-panel", id: "amStorePanel" });
  function renderStorePanel() {
    const sid = activeStoreId();
    const list = activeList();
    const sel = make("select", { ariaLabel: "Active store profile" }, ...allStores().map((s) => new Option(s.name, s.id)));
    sel.value = sid;
    sel.onchange = () => {
      const nextId = sel.value;
      list.storeId = nextId;
      selectedSupermarket = nextId;
      localStorage.setItem("tesco-supermarket", nextId);
      // Re-apply stored overrides & aisle order for THIS store
      const allItems = list.sections.flatMap((s) => s.items.map((it) => ({ ...it, _prevAisle: s.id })));
      const done = doneSet();
      const newDone = new Set();
      for (const s of list.sections) s.items = [];
      for (const it of allItems) {
        const res = resolveAisle(it.name, [], nextId);
        const destId = res.verified ? res.aisleId : it._prevAisle;
        const sec = list.sections.find((s) => s.id === destId) || list.sections[0];
        if (done.has(itemKey(it._prevAisle, it.name))) newDone.add(itemKey(sec.id, it.name));
        const clean = { ...it, aisleId: sec.id, aisleVerified: res.verified };
        delete clean._prevAisle;
        sec.items.push(clean);
      }
      list.done = [...newDone];
      list._done = newDone;
      applyStoreLayoutToList(list, nextId);
      syncStoreSelects();
      redrawAll();
      renderStorePanel();
      toast(`Switched to ${activeStoreName(nextId)} layout`);
    };

    const customName = make("input", { type: "text", placeholder: "New custom store name", ariaLabel: "Custom store name" });
    const addStoreRow = make("div", { className: "am-search-row", style: "margin-top:.55rem" },
      customName,
      btn("Add store", () => {
        const nm = customName.value.trim();
        if (!nm) return;
        const id = `custom-${nm.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36).slice(-3)}`;
        store.customStores.push({ id, name: nm, tags: [] });
        RETAILERS[id] = { name: nm, tags: [] };
        saveStore();
        syncStoreSelects();
        renderStorePanel();
        toast(`Created store profile: ${nm}`);
      }, "add-btn")
    );

    const layoutDetails = make("details", { style: "margin-top:.6rem" },
      make("summary", { style: "font-weight:700;cursor:pointer", textContent: `Customise ${activeStoreName(sid)} aisle order` })
    );
    const currentOrder = Array.isArray(store.storeLayouts[sid]) && store.storeLayouts[sid].length
      ? [...store.storeLayouts[sid]]
      : list.sections.map((s) => s.id);
    for (const a of AISLE_TEMPLATE) if (!currentOrder.includes(a.id)) currentOrder.push(a.id);

    const layoutList = make("div", {});
    const moveAisle = (idx, delta) => {
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= currentOrder.length) return;
      [currentOrder[idx], currentOrder[nextIdx]] = [currentOrder[nextIdx], currentOrder[idx]];
      store.storeLayouts[sid] = [...currentOrder];
      applyStoreLayoutToList(list, sid);
      saveStore();
      redrawAll();
      renderStorePanel();
    };
    currentOrder.forEach((id, idx) => {
      const title = AISLE_TEMPLATE.find((a) => a.id === id)?.title || id;
      layoutList.append(make("div", { className: "am-store-layout-row" },
        make("span", { textContent: `${idx + 1}. ${title}` }),
        make("div", { style: "display:flex;gap:.25rem" },
          btn("↑", () => moveAisle(idx, -1), ""),
          btn("↓", () => moveAisle(idx, 1), "")
        )
      ));
    });
    layoutDetails.append(layoutList);

    const overrideCount = Object.keys(store.aisleOverrides[sid] || {}).length;
    storePanel.replaceChildren(
      make("h3", { textContent: "Store profile & aisle layout" }),
      make("p", { className: "catalog-status", textContent: `Each store keeps its own aisle order and learned item positions. ${overrideCount} verified item${overrideCount === 1 ? "" : "s"} saved for ${activeStoreName(sid)}.` }),
      sel,
      addStoreRow,
      layoutDetails
    );
  }

  // ---------- 6. PANTRY & STOCK TRACKING ----------
  const pantryPanel = make("div", { className: "add-panel", id: "amPantryPanel" });
  let pantryFilter = "all";

  function upsertPantry({ name, qty = 1, unit = "each", status = "in_stock", expiry = "" }) {
    const norm = ShoppingCore.normalizeName(name);
    const existing = store.pantry.find((p) => ShoppingCore.normalizeName(p.name) === norm);
    if (existing) {
      existing.name = name.trim();
      existing.qty = qty;
      existing.unit = unit;
      existing.status = status;
      existing.expiry = expiry;
    } else {
      store.pantry.push({ id: `pantry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: name.trim(), qty, unit, status, expiry });
    }
    saveStore();
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const ms = new Date(dateStr + "T00:00:00").getTime() - new Date(new Date().toISOString().slice(0, 10) + "T00:00:00").getTime();
    return Math.round(ms / 86400000);
  }

  function renderPantryPanel() {
    const nameIn = make("input", { type: "text", placeholder: "Add pantry item (e.g. Pasta)", ariaLabel: "Pantry item name" });
    const qtyIn = make("input", { type: "number", min: 0, step: "any", value: 1, style: "width:4.5rem", ariaLabel: "Pantry quantity" });
    const unitIn = make("select", { ariaLabel: "Pantry unit" }, ...UNITS.map((u) => new Option(u, u)));
    const expIn = make("input", { type: "date", ariaLabel: "Expiry date (optional)" });
    const statusIn = make("select", { ariaLabel: "Stock status" },
      new Option("In stock", "in_stock"),
      new Option("Low stock", "low"),
      new Option("Out of stock", "out")
    );

    const rows = store.pantry.filter((p) => {
      if (pantryFilter === "low") return p.status === "low" || p.status === "out";
      if (pantryFilter === "expiring") {
        const d = daysUntil(p.expiry);
        return d !== null && d <= 5;
      }
      return true;
    });

    pantryPanel.replaceChildren(
      make("h3", { textContent: "Pantry & stock" }),
      make("p", { className: "catalog-status", textContent: "Track what’s at home, flag expiry dates, and move low stock straight to your list." }),
      make("div", { className: "chips", style: "margin-bottom:.6rem" },
        ...[["all", "All"], ["low", "Low / Out"], ["expiring", "Expiring soon"]].map(([id, label]) =>
          btn(label, () => { pantryFilter = id; renderPantryPanel(); }, pantryFilter === id ? "add-btn" : "list-btn")
        )
      ),
      make("div", { className: "am-edit-grid" },
        nameIn,
        make("div", { className: "am-edit-row" }, qtyIn, unitIn),
        make("div", { className: "am-edit-row" }, statusIn, expIn),
        btn("Save pantry item", () => {
          const nm = nameIn.value.trim();
          if (!nm) return;
          upsertPantry({ name: nm, qty: Number(qtyIn.value) || 1, unit: unitIn.value, status: statusIn.value, expiry: expIn.value });
          renderPantryPanel();
          toast(`Saved ${nm} to Pantry`);
        }, "add-btn")
      ),
      ...(rows.length ? rows.map((p) => {
        const d = daysUntil(p.expiry);
        const expBadge = d === null ? null : d < 0 ? make("span", { className: "am-badge bad", textContent: "Expired" })
          : d <= 5 ? make("span", { className: "am-badge warn", textContent: `${d}d left` }) : null;
        const stBadge = p.status === "out" ? make("span", { className: "am-badge bad", textContent: "Out" })
          : p.status === "low" ? make("span", { className: "am-badge warn", textContent: "Low" })
          : make("span", { className: "am-badge verified", textContent: "In stock" });
        const stSel = make("select", { ariaLabel: `Status for ${p.name}` },
          new Option("In stock", "in_stock"),
          new Option("Low", "low"),
          new Option("Out", "out")
        );
        stSel.value = p.status;
        stSel.onchange = () => { p.status = stSel.value; saveStore(); renderPantryPanel(); };
        return make("div", { className: "am-pantry-row" },
          make("div", {},
            make("strong", { textContent: p.name }), stBadge, expBadge,
            make("div", { className: "am-pantry-meta", textContent: `${p.qty} ${p.unit}${p.expiry ? ` · Best before ${p.expiry}` : ""}` })
          ),
          make("div", { style: "display:flex;gap:.35rem;flex-wrap:wrap" },
            stSel,
            btn("+ List", () => {
              addSmartItems([{ name: p.name, qty: 1, unit: p.unit || "each", source: { type: "pantry", label: "Pantry restock", qty: 1, unit: p.unit || "each" } }]);
              toast(`Added ${p.name} to list`);
            }, "list-btn"),
            btn("×", () => {
              store.pantry = store.pantry.filter((x) => x.id !== p.id);
              saveStore();
              renderPantryPanel();
            }, "list-btn danger")
          )
        );
      }) : [make("p", { className: "catalog-status", textContent: "No pantry items in this view yet." })])
    );
  }

  viewLists.prepend(storePanel, pantryPanel);
  syncStoreSelects();
  renderStorePanel();
  renderPantryPanel();

  // ---------- 7. RECIPE SERVING SCALER & PANTRY/LIST CHECK ----------
  const recipeDialog = $("#recipeDialog");
  const recipeAddBtn = $("#recipeAdd");
  const baseShowRecipe = showRecipe;
  showRecipe = (meal) => {
    baseShowRecipe(meal);
    recipeDialog.querySelector("#amRecipeControls")?.remove();
    const baseServings = Number(meal.servings) || 4;
    let multiplier = 1;
    const onListSet = new Set(sections().flatMap((s) => s.items.map((i) => ShoppingCore.normalizeName(i.name))));
    const inPantrySet = new Set(store.pantry.filter((p) => p.status === "in_stock").map((p) => ShoppingCore.normalizeName(p.name)));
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
      const inPantry = inPantrySet.has(norm);
      return { ...parsed, onList, inPantry, include: !onList && !inPantry };
    });
    const drawChecks = () => {
      checksBox.replaceChildren(
        ...draft.map((d) => {
          const scaled = Math.round(d.qty * multiplier * 100) / 100;
          const cb = make("input", { type: "checkbox", checked: d.include, ariaLabel: `Add ${d.name}` });
          cb.onchange = () => { d.include = cb.checked; };
          const status = d.inPantry ? make("span", { className: "am-badge verified", textContent: "In pantry" })
            : d.onList ? make("span", { className: "am-badge est", textContent: "On list" }) : null;
          return make("label", { className: "am-checkline" }, cb, `${scaled} ${d.unit} ${d.name}`, status);
        })
      );
    };
    scaleSel.onchange = () => { multiplier = Number(scaleSel.value) || 1; drawChecks(); };
    drawChecks();
    const controls = make("div", { id: "amRecipeControls", className: "add-panel", style: "margin:.75rem 0" },
      make("strong", { textContent: "Check pantry & scale servings" }),
      make("div", { style: "margin:.4rem 0" }, scaleSel),
      checksBox
    );
    recipeAddBtn.before(controls);
    recipeAddBtn.onclick = () => {
      const chosen = draft.filter((d) => d.include);
      if (!chosen.length) { toast("Everything is already on your list or in your pantry."); recipeDialog.close(); return; }
      addSmartItems(chosen.map((d) => ({
        name: d.name,
        qty: Math.round(d.qty * multiplier * 100) / 100,
        unit: d.unit,
        source: { type: "recipe", label: meal.name, qty: Math.round(d.qty * multiplier * 100) / 100, unit: d.unit },
      })));
      toast(`Added ${chosen.length} ingredients from ${meal.name}`);
      recipeDialog.close();
    };
  };

  // ---------- 8. ANDROID BACK & EXIT CONFIRMATION DIALOG ----------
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
    if (barcodeDialog.open) { closeBarcodeScanner(); return true; }
    if (voiceDialog.open) { try { speechRec?.stop(); } catch {} voiceDialog.close(); return true; }
    if (editDialog.open) { editDialog.close(); return true; }
    if (exitDialog.open) { exitDialog.close(); return true; }
    if ($("#photoDialog") && !$("#photoDialog").hidden) { $("#photoCancel")?.click(); return true; }
    if (typeof prevAppBack === "function") {
      // Let inner dialogs close first
      if (document.querySelector("dialog[open]")) return prevAppBack();
      // If inside an aisle tour detail view, return to All aisles overview first
      if (document.body.classList.contains("in-aisle") && !viewTour.hidden) {
        aisleIndex = -1;
        refreshCurrent();
        return true;
      }
      // If on another tab, return to Shop landing tab
      if (prevAppBack()) return true;
    }
    // On the main Shop landing screen -> show exact exit confirmation!
    exitDialog.showModal();
    return true;
  };

  // Refresh enhanced panels on view switch
  const prevShow = showView;
  showView = (which) => {
    prevShow(which);
    if (which === "list") { renderBudgetBar(); renderFavouritesBar(); renderFullList(); }
    if (which === "lists") { renderStorePanel(); renderPantryPanel(); }
  };

  // Initial render
  renderBudgetBar();
  renderFavouritesBar();
  renderFullList();
})();
