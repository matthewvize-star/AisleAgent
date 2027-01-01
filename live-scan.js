/* AisleAgent Barcode-Only Camera Scanner
 * Removes continuous shelf/label analysis (no COCO-SSD, no TensorFlow, no Tesseract OCR).
 * Scans barcodes ONLY when the user explicitly opens the camera.
 * - Deduplicates consecutive frames via ShoppingCore.createBarcodeFrameGate
 * - Fuzzy-matches products against the current list via ShoppingCore.matchBarcodeToList
 * - Remembers confirmed barcode -> item links offline
 * - Confident single match: ticks off with Undo (keeps "Have you got all X?" confirm when qty > 1)
 * - Ambiguous / multiple matches: asks the user to choose
 * - No match: asks before adding a new item
 */
(function () {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const scriptPromises = new Map();

  function loadScriptOnce(src) {
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    const existing = [...document.querySelectorAll("script")].find((s) => s.src === src);
    if (existing && (existing.dataset.loaded === "1" || existing.readyState === "complete")) {
      return Promise.resolve();
    }
    const p = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = () => { el.dataset.loaded = "1"; resolve(); };
      el.onerror = () => { scriptPromises.delete(src); reject(new Error(`Failed to load ${src}`)); };
      document.head.append(el);
    });
    scriptPromises.set(src, p);
    return p;
  }

  const BARCODE_ALIASES = {
    "ham or beef": ["unsmoked gammon", "gammon", "roast beef", "beef joint"],
    "stuffing, big": ["stuffing", "sage & onion stuffing"],
    sprouts: ["brussels sprouts"],
    "pineapple juice (cartons)": ["pineapple juice"],
    "tin foil": ["aluminium foil", "kitchen foil", "foil", "bacofoil"],
    "roasters (goose fat)": ["goose fat", "roast potatoes"],
    "yorkshire puds": ["yorkshire pudding", "yorkshire puddings"],
    "spiced rum": ["spiced rum", "captain morgan", "kraken"],
    "quality street": ["quality street", "quality st"],
    celebrations: ["mars celebrations", "celebrations"],
    milk: ["semi skimmed milk", "whole milk", "skimmed milk", "british milk", "cravendale"],
    eggs: ["free range eggs", "large eggs", "medium eggs"],
    butter: ["lurpak", "kerrygold", "salted butter", "unsalted butter", "anchor"],
    bread: ["warburtons", "hovis", "kingsmill", "sliced bread", "sourdough"],
    pasta: ["spaghetti", "penne", "fusilli", "tagliatelle", "barilla", "de cecco"],
    rice: ["basmati rice", "jasmine rice", "tilda", "long grain rice"],
    cereal: ["cornflakes", "weetabix", "bran flakes", "cheerios", "porridge oats"],
    coffee: ["nescafe", "kenco", "douwe egberts", "espresso", "instant coffee"],
    tea: ["pg tips", "tetley", "yorkshire tea", "twinings"],
    baked_beans: ["heinz beanz", "baked beans", "beans"],
    "toilet roll": ["andrex", "cushelle", "toilet tissue", "toilet paper"],
    "washing up liquid": ["fairy", "washing up"],
  };

  const pip = $("#pip");
  const camVideo = $("#camVideo");
  const hostTip = $("#hostTip");
  const scanPanel = $("#scanPanel");
  const scanMatches = $("#scanMatches");
  const scanStatus = $("#scanStatus");
  const scanCaption = $("#scanCaption");
  const scanConfidence = $("#scanConfidence");
  const btnCam = $("#btnCam");
  const pipClose = $("#pipClose");

  if (!pip || !camVideo || !scanPanel || !scanMatches) return;

  const styleEl = document.createElement("style");
  styleEl.textContent = `
    #app .camera-btn.active{background:var(--primary-btn)!important;color:var(--primary-btn-fg)!important;border-color:var(--primary-btn)!important}
    #amPipCanvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;display:block}
    #pip .pip-analysis{z-index:3;color:#fff}
    #pip .pip-torch{pointer-events:auto;padding:0 7px;height:22px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.5);color:#fff;font-size:.64rem;font-weight:750;cursor:pointer}
    #pip .pip-torch.on{background:#146B46;border-color:#7BD8AB}
    #pip .pip-err{position:absolute;inset:38px 8px 74px;z-index:4;display:grid;place-content:center;gap:6px;padding:8px;border-radius:12px;background:rgba(10,18,14,.94);color:#eef6f1;text-align:center;font-size:.7rem;line-height:1.3}
    #pip .pip-err[hidden]{display:none!important}
    #pip .pip-err button{min-height:1.85rem;padding:0 .65rem;border-radius:999px;border:1px solid rgba(123,216,171,.45);background:#146B46;color:#fff;font-size:.68rem;font-weight:750;cursor:pointer}
    #scanPanel{position:fixed!important;z-index:45!important;bottom:calc(4.85rem + env(safe-area-inset-bottom,0px))!important;left:12px!important;right:12px!important;width:min(34rem,calc(100% - 24px))!important;margin:0 auto!important;padding:.68rem .78rem!important;border:1px solid var(--line)!important;border-radius:18px!important;background:var(--card)!important;box-shadow:0 14px 36px rgba(0,0,0,.22)!important;max-height:42vh;overflow-y:auto}
    .am-scan-head-row{display:flex;align-items:center;justify-content:space-between;gap:.45rem;margin-bottom:.38rem;flex-wrap:wrap}
    .am-scan-title{font-size:.78rem;font-weight:750;color:var(--ink)}
    .am-scan-choice-btns{display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.45rem;justify-content:flex-end}
    .am-scan-manual-row{display:flex;gap:.4rem;margin-top:.45rem}
    .am-scan-manual-row input{flex:1;min-width:0;padding:.45rem .65rem;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);font-size:.86rem}
    .scan-match.nearby{border-color:color-mix(in srgb,var(--primary) 45%,var(--line))}
  `;
  document.head.append(styleEl);

  function positionPipAboveNav() {
    const pad = 12;
    const tabsEl = $("#tabs");
    const tabsH = tabsEl ? tabsEl.getBoundingClientRect().height : 68;
    const panelH = !scanPanel.hidden ? scanPanel.getBoundingClientRect().height + 10 : 0;
    const maxBottom = tabsH + pad + panelH;
    const left = Math.max(pad, window.innerWidth - pip.offsetWidth - pad);
    const top = Math.max(pad, window.innerHeight - pip.offsetHeight - maxBottom);
    pip.style.left = left + "px";
    pip.style.top = top + "px";
  }
  window.placePipDefault = positionPipAboveNav;

  const pipCanvas = document.createElement("canvas");
  pipCanvas.id = "amPipCanvas";
  camVideo.after(pipCanvas);
  const pipCtx = pipCanvas.getContext("2d");

  const pipErrBox = document.createElement("div");
  pipErrBox.className = "pip-err";
  pipErrBox.hidden = true;
  pipErrBox.innerHTML = `<span id="amPipErrText">Camera access needed</span><button type="button" id="amPipRetry">Restart camera</button>`;
  pip.append(pipErrBox);
  const pipErrText = $("#amPipErrText", pipErrBox);
  const pipRetryBtn = $("#amPipRetry", pipErrBox);

  const pipBar = $(".pip-bar", pip);
  const torchBtn = document.createElement("button");
  torchBtn.type = "button";
  torchBtn.className = "pip-torch";
  torchBtn.textContent = "Torch";
  torchBtn.hidden = true;
  if (pipBar && pipClose) pipBar.insertBefore(torchBtn, pipClose);

  // Clean scanPanel header for barcode prompts (no auto-tick checkbox needed — confident matches tick with Undo automatically)
  const panelHead = document.createElement("div");
  panelHead.className = "am-scan-head-row";
  const panelTitle = document.createElement("span");
  panelTitle.className = "am-scan-title";
  panelTitle.textContent = "Barcode scanner";
  const panelRestartBtn = document.createElement("button");
  panelRestartBtn.type = "button";
  panelRestartBtn.className = "list-btn";
  panelRestartBtn.textContent = "Restart camera";
  panelRestartBtn.style.cssText = "min-height:1.85rem;padding:.15rem .6rem;font-size:.74rem";
  panelRestartBtn.addEventListener("click", () => {
    if (active) restartCamera(true);
  });
  const panelDismissBtn = document.createElement("button");
  panelDismissBtn.type = "button";
  panelDismissBtn.className = "list-btn";
  panelDismissBtn.textContent = "Dismiss";
  panelDismissBtn.style.cssText = "min-height:1.85rem;padding:.15rem .6rem;font-size:.74rem";
  panelDismissBtn.addEventListener("click", () => {
    clearPrompt();
  });
  const panelHeadBtns = document.createElement("div");
  panelHeadBtns.style.cssText = "display:flex;gap:.35rem;align-items:center";
  panelHeadBtns.append(panelRestartBtn, panelDismissBtn);
  panelHead.append(panelTitle, panelHeadBtns);
  scanPanel.insertBefore(panelHead, scanMatches);

  let active = false;
  let runSeq = 0;
  let stream = null;
  let torchOn = false;
  let nativeDetector = null;
  let zxingReader = null;
  let promptOpen = false;
  let lastBox = null;
  let lastBoxAt = 0;
  let recoveryAttempts = 0;
  let recoverTimer = null;
  let recovering = false;
  let lastVideoTime = -1;
  let lastVideoProgressAt = 0;
  const barcodeCache = new Map();

  const frameGate = window.ShoppingCore?.createBarcodeFrameGate
    ? window.ShoppingCore.createBarcodeFrameGate({ rearmGapMs: 1600, cooldownMs: 4000 })
    : {
        shouldProcess: () => true,
        onNoBarcode: () => {},
        setBusy: () => {},
        release: () => {},
        reset: () => {},
      };

  function activeStoreSafe() {
    if (typeof store === "undefined" || typeof activeList !== "function") return null;
    const list = activeList();
    return { list, storeId: list?.storeId || "tesco" };
  }

  function listItemsSnapshot() {
    if (typeof sections !== "function" || typeof itemKey !== "function" || typeof doneSet !== "function") return [];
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
          price: it.price,
          done: done.has(key),
        });
      }
    }
    return out;
  }

  function syncButtonLabel() {
    if (!btnCam) return;
    btnCam.classList.toggle("active", active);
    btnCam.innerHTML = active
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M11 8v8M14 8v8M17 8v8"/></svg><span>Scanner on</span>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M11 8v8M14 8v8M17 8v8"/></svg><span>Scan barcode</span>';
  }

  function setPipBadge(state, caption, status) {
    if (scanCaption) scanCaption.textContent = caption;
    if (scanConfidence) {
      scanConfidence.textContent = state === "hit" ? "MATCH" : state === "err" ? "CHECK" : state === "idle" ? "OFF" : "SCAN";
    }
    if (scanStatus && status) scanStatus.textContent = status;
    pip.classList.toggle("hit", state === "hit");
    pip.classList.toggle("miss", state === "miss");
    pip.classList.toggle("scanning", active);
  }

  function clearPrompt() {
    promptOpen = false;
    frameGate.setBusy(false);
    scanMatches.replaceChildren();
    scanPanel.hidden = true;
    if (active) {
      setPipBadge("scan", "Point at a barcode", "Hold steady inside frame");
      if (pip.dataset.dragged !== "true" && pip.classList.contains("active")) {
        requestAnimationFrame(positionPipAboveNav);
      }
    }
  }

  function showPrompt(titleText, contentNodes) {
    promptOpen = true;
    frameGate.setBusy(true);
    panelTitle.textContent = titleText;
    scanMatches.replaceChildren(...contentNodes);
    scanPanel.hidden = false;
    if (pip.dataset.dragged !== "true" && pip.classList.contains("active")) {
      requestAnimationFrame(positionPipAboveNav);
    }
  }

  function drawBarcodeBox(bbox, color = "#38e59b") {
    const rect = pip.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const tw = Math.round(rect.width);
      const th = Math.round(rect.height);
      if (pipCanvas.width !== tw || pipCanvas.height !== th) {
        pipCanvas.width = tw;
        pipCanvas.height = th;
      }
    }
    pipCtx.clearRect(0, 0, pipCanvas.width, pipCanvas.height);
    if (!bbox || bbox.length < 4 || !camVideo.videoWidth || !camVideo.videoHeight) return;
    if (Date.now() - lastBoxAt > 900) return;

    const cw = pipCanvas.width;
    const ch = pipCanvas.height;
    const vw = camVideo.videoWidth;
    const vh = camVideo.videoHeight;
    const scale = Math.max(cw / vw, ch / vh);
    const offsetX = (cw - vw * scale) / 2;
    const offsetY = (ch - vh * scale) / 2;
    pipCtx.strokeStyle = color;
    pipCtx.lineWidth = 2.5;
    pipCtx.strokeRect(
      bbox[0] * scale + offsetX,
      bbox[1] * scale + offsetY,
      bbox[2] * scale,
      bbox[3] * scale
    );
  }

  function rememberLink(code, itemName) {
    if (typeof window._amRememberBarcodeLink === "function") {
      window._amRememberBarcodeLink(code, itemName);
      return;
    }
    if (typeof store === "undefined") return;
    const clean = String(code || "").replace(/\s+/g, "");
    const nm = String(itemName || "").trim();
    if (!clean || !nm) return;
    store.barcodeItemLinks = store.barcodeItemLinks && typeof store.barcodeItemLinks === "object" ? store.barcodeItemLinks : {};
    store.barcodeItemLinks[clean] = window.ShoppingCore?.normalizeForBarcodeMatch
      ? window.ShoppingCore.normalizeForBarcodeMatch(nm).clean || nm.toLowerCase()
      : nm.toLowerCase();
    if (typeof saveStore === "function") saveStore();
  }

  function tickItemWithUndo(entry, code, onAfter) {
    if (typeof window._amTickMatchedItemWithUndo === "function") {
      window._amTickMatchedItemWithUndo(entry, code, {
        fromScan: true,
        onAfter: (ticked) => {
          if (ticked) setPipBadge("hit", entry.name, "Ticked off");
          onAfter?.(ticked);
        },
      });
      return;
    }
    if (!entry?.sec || !entry?.it || typeof itemKey !== "function" || typeof doneSet !== "function") return;
    const key = itemKey(entry.sec.id, entry.it.name);
    if (doneSet().has(key)) {
      onAfter?.(false);
      return;
    }
    const run = () => {
      if (code) {
        entry.it.productCode = code;
        rememberLink(code, entry.it.name);
      }
      doneSet().add(key);
      if (typeof persistDone === "function") persistDone();
      if (typeof updateHeader === "function") updateHeader();
      if (typeof refreshCurrent === "function") refreshCurrent();
      if (typeof renderFullList === "function") renderFullList();
      if (typeof window._amShowToast === "function") {
        window._amShowToast(`Ticked off ${entry.name}`, () => {
          doneSet().delete(key);
          if (typeof persistDone === "function") persistDone();
          if (typeof updateHeader === "function") updateHeader();
          if (typeof refreshCurrent === "function") refreshCurrent();
          if (typeof renderFullList === "function") renderFullList();
        });
      }
      onAfter?.(true);
    };
    if ((entry.it.qty || 1) > 1 && typeof window._amConfirm === "function") {
      window._amConfirm(
        `Have you got all ${entry.it.qty}?`,
        `Mark “${entry.it.name}” (×${entry.it.qty}) as in the trolley?`,
        `Yes, got all ${entry.it.qty}`,
        run,
        false,
        "Cancel",
        () => onAfter?.(false)
      );
      return;
    }
    run();
  }

  function finishLiveScanTick(entry, code, prod, wasCode) {
    const tickName = entry.it?.name || entry.name;
    playLiveSound("success");
    enqueueLiveScan(code, prod, tickName, entry.sec?.id || entry.aisleId || "");
    liveToast(`✓ In the trolley — ${tickName}`, () => {
      if (!entry?.it || !entry?.sec) return;
      doneSet().delete(itemKey(entry.sec.id, entry.it.name));
      entry.it.productCode = wasCode;
      if (typeof persistDone === "function") persistDone();
      if (typeof refreshCurrent === "function") refreshCurrent();
    });
  }

  const _amLastLiveScan = { code: "", at: 0 };
  function playLiveSound(kind) {
    if (typeof window._amPlayScanSound === "function") window._amPlayScanSound(kind);
  }
  function enqueueLiveScan(code, prod, name, aisleId) {
    window.AisleScanLog?.enqueue({
      barcode: code,
      productName: name || prod?.name || "",
      brand: prod?.brand || "",
      category: prod?.categories?.[0] || "",
      aisle: aisleId || prod?.aisleId || "",
      store: activeStoreSafe()?.storeId || "",
    });
  }
  function liveToast(text, undo) {
    if (typeof window._amShowToast === "function") window._amShowToast(text, undo);
  }

  async function lookupBarcodeProduct(rawCode) {
    const clean = String(rawCode || "").replace(/\s+/g, "");
    if (!clean) return { code: clean, name: "", brand: "", quantity: "", price: null, categories: [] };
    if (barcodeCache.has(clean)) return barcodeCache.get(clean);

    let name = "";
    let brand = "";
    let quantity = "";
    let categories = [];
    let price = null;
    let aisleId = "";

    if (typeof store !== "undefined" && store.barcodes?.[clean]) {
      const saved = store.barcodes[clean];
      if (typeof saved === "object" && saved) {
        name = String(saved.name || "");
        brand = String(saved.brand || "");
        quantity = String(saved.quantity || "");
        aisleId = String(saved.aisleId || "");
        categories = Array.isArray(saved.categories) ? saved.categories : [];
      } else {
        name = String(saved || "");
      }
    }
    if (!name && window.ProductCatalog?.findByCode) {
      const localProd = window.ProductCatalog.findByCode(clean);
      if (localProd?.product_name) {
        brand = String(localProd.brands || "").split(",")[0].trim();
        name = localProd.product_name.toLowerCase().startsWith(brand.toLowerCase()) ? localProd.product_name : [brand, localProd.product_name].filter(Boolean).join(" ").trim();
        quantity = String(localProd.quantity || "");
        aisleId = String(localProd.aisleId || "");
        categories = Array.isArray(localProd.categories_tags) ? localProd.categories_tags : [];
      }
    }

    if (!name && navigator.onLine) {
      for (const endpoint of [
        `/off-product/${encodeURIComponent(clean)}`,
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=code,product_name,brands,quantity,categories_tags`,
      ]) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5000);
          const res = await fetch(endpoint, { signal: ctrl.signal });
          clearTimeout(t);
          if (!res.ok) continue;
          const body = await res.json();
          const p = body?.product;
          if (p?.product_name) {
            brand = String(p.brands || "").split(",")[0].trim();
            name = [brand, p.product_name].filter(Boolean).join(" ").trim();
            quantity = String(p.quantity || "");
            categories = Array.isArray(p.categories_tags) ? p.categories_tags : [];
            break;
          }
        } catch {}
      }
    }

    if (navigator.onLine) {
      const sid = activeStoreSafe()?.storeId || "tesco";
      for (const endpoint of [
        `/off-price/${encodeURIComponent(clean)}?store=${encodeURIComponent(sid)}`,
        `https://prices.openfoodfacts.org/api/v1/prices?currency=GBP&product_code=${encodeURIComponent(clean)}&size=5&order_by=-date`,
      ]) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 4000);
          const res = await fetch(endpoint, { signal: ctrl.signal });
          clearTimeout(t);
          if (!res.ok) continue;
          const data = await res.json();
          if (typeof data?.latestPrice === "number") { price = data.latestPrice; break; }
          const first = data?.items?.find((r) => Number(r.price) > 0);
          if (first) { price = Math.round(Number(first.price) * 100) / 100; break; }
        } catch {}
      }
    }

    if (name && typeof store !== "undefined") {
      store.barcodes = store.barcodes || {};
      store.barcodes[clean] = { code: clean, name, brand, quantity, categories, ...(aisleId ? { aisleId } : {}), source: store.barcodes[clean]?.source || "openfoodfacts" };
      if (typeof saveStore === "function") saveStore();
    }

    const record = { code: clean, name, brand, quantity, aisleId, price, categories };
    barcodeCache.set(clean, record);
    return record;
  }

  function showAddNewPrompt(prod) {
    const code = prod.code;
    const desc = document.createElement("div");
    desc.className = "scan-match nearby";
    const copy = document.createElement("div");
    copy.className = "scan-match-copy";
    const nm = document.createElement("div");
    nm.className = "scan-match-name";
    nm.textContent = prod.name ? `Add ${prod.name} to your list?` : `Unknown barcode (${code})`;
    const reason = document.createElement("div");
    reason.className = "scan-match-reason";
    reason.textContent = prod.name
      ? `${prod.quantity ? prod.quantity + " · " : ""}${typeof prod.price === "number" ? `£${prod.price.toFixed(2)} · ` : ""}Add ${prod.name} to your list?`
      : "Tell us what this is";
    copy.append(nm, reason);
    desc.append(copy);

    const nodes = [desc];
    let nameInput = null;
    if (!prod.name) {
      const manualRow = document.createElement("div");
      manualRow.className = "am-scan-manual-row";
      nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.placeholder = "Product name (e.g. Baked beans)";
      nameInput.setAttribute("aria-label", "Product name");
      manualRow.append(nameInput);
      nodes.push(manualRow);
    }

    const btns = document.createElement("div");
    btns.className = "am-scan-choice-btns";
    const skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "list-btn";
    skipBtn.textContent = "No thanks";
    skipBtn.onclick = () => {
      clearPrompt();
    };
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "add-btn";
    addBtn.textContent = prod.name ? "Add & tick off" : "Save & add";
    addBtn.onclick = () => {
      const finalName = (prod.name || nameInput?.value || "").trim();
      if (!finalName) { nameInput?.focus(); return; }
      const aisleId = prod.aisleId || window.ShoppingCore?.assignAisle?.(finalName, prod.categories || []) || "other";
      const canonScan = window.ShoppingCore?.canonicalizeIngredient?.({ name: finalName, qty: 1, unit: "each" });
      const payload = [{
        name: finalName,
        qty: 1,
        unit: "each",
        aisleId,
        productCode: code,
        ...(canonScan?.canonicalId ? { canonicalId: canonScan.canonicalId } : {}),
        note: prod.quantity || "",
        ...(typeof prod.price === "number" ? { price: prod.price } : {}),
      }];
      if (typeof store !== "undefined" && !prod.name) {
        store.barcodes = store.barcodes || {};
        store.barcodes[code] = { code, name: finalName, aisleId, source: "manual" };
      }
      rememberLink(code, finalName);
      if (typeof window._amAddSmartItems === "function") {
        window._amAddSmartItems(payload);
      } else if (typeof mergeIntoList === "function") {
        mergeIntoList(activeList(), payload);
        if (typeof persistDone === "function") persistDone();
        if (typeof updateHeader === "function") updateHeader();
        if (typeof refreshCurrent === "function") refreshCurrent();
        if (typeof renderFullList === "function") renderFullList();
      }
      const list = typeof activeList === "function" ? activeList() : null;
      const norm = window.ShoppingCore?.normalizeName?.(finalName);
      let added = null, addedSec = null;
      if (list && norm) {
        for (const sec of list.sections || []) {
          const hit = (sec.items || []).find((it) => window.ShoppingCore.normalizeName(it.name) === norm);
          if (hit) { added = hit; addedSec = sec; break; }
        }
      }
      if (added && addedSec && typeof doneSet === "function" && typeof itemKey === "function") {
        doneSet().add(itemKey(addedSec.id, added.name));
        if (typeof persistDone === "function") persistDone();
        if (typeof refreshCurrent === "function") refreshCurrent();
      }
      playLiveSound("new");
      enqueueLiveScan(code, prod, finalName, addedSec?.id || aisleId);
      liveToast(`✨ New one! Added & ticked — ${finalName}`, () => {
        if (!added || !addedSec) return;
        addedSec.items = (addedSec.items || []).filter((it) => it !== added);
        doneSet().delete(itemKey(addedSec.id, added.name));
        if (typeof persistDone === "function") persistDone();
        if (typeof refreshCurrent === "function") refreshCurrent();
      });
      clearPrompt();
    };
    btns.append(skipBtn, addBtn);
    nodes.push(btns);

    setPipBadge("miss", prod.name || `Barcode ${code}`, prod.name ? `Add ${prod.name} to your list?` : "Tell us what this is");
    showPrompt(prod.name ? `Add ${prod.name} to your list?` : "Tell us what this is", nodes);
    if (!prod.name) playLiveSound("alert");
    if (nameInput) setTimeout(() => nameInput.focus(), 20);
  }

  function showChoicePrompt(prod, candidates) {
    const nodes = [];
    const intro = document.createElement("div");
    intro.className = "scan-match-reason";
    intro.style.marginBottom = ".35rem";
    intro.textContent = prod.name
      ? `“${prod.name}” could match:`
      : `Which item is barcode ${prod.code}?`;
    nodes.push(intro);

    for (const cand of candidates) {
      const row = document.createElement("div");
      row.className = "scan-match";
      const copy = document.createElement("div");
      copy.className = "scan-match-copy";
      const nameEl = document.createElement("div");
      nameEl.className = "scan-match-name";
      nameEl.textContent = cand.name + (cand.qty > 1 ? ` ×${cand.qty}` : "");
      const metaEl = document.createElement("div");
      metaEl.className = "scan-match-reason";
      metaEl.textContent = cand.aisleTitle || "";
      copy.append(nameEl, metaEl);
      const pickBtn = document.createElement("button");
      pickBtn.type = "button";
      pickBtn.className = "add-btn";
      pickBtn.textContent = "This one";
      pickBtn.onclick = () => {
        rememberLink(prod.code, cand.name);
        clearPrompt();
        const wasCode = cand.it?.productCode || "";
        tickItemWithUndo(cand, prod.code, (ticked) => {
          if (!ticked) return;
          finishLiveScanTick(cand, prod.code, prod, wasCode);
        });
      };
      row.append(copy, pickBtn);
      nodes.push(row);
    }

    const actions = document.createElement("div");
    actions.className = "am-scan-choice-btns";
    const addNewBtn = document.createElement("button");
    addNewBtn.type = "button";
    addNewBtn.className = "list-btn";
    addNewBtn.textContent = "Add as new item";
    addNewBtn.onclick = () => showAddNewPrompt(prod);
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "list-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.onclick = () => clearPrompt();
    actions.append(cancelBtn, addNewBtn);
    nodes.push(actions);

    setPipBadge("hit", "Choose a match", "Tap the right item below");
    showPrompt("Which item is this?", nodes);
  }

  async function processScannedBarcode(rawCode, bbox = null) {
    const code = String(rawCode || "").replace(/\s+/g, "");
    if (!code || code.length < 6) return;
    const now = Date.now();
    if (code === _amLastLiveScan.code && now - _amLastLiveScan.at < 2000) return;
    _amLastLiveScan.code = code;
    _amLastLiveScan.at = now;
    if (!frameGate.shouldProcess(code)) return;

    lastBox = bbox;
    lastBoxAt = Date.now();
    drawBarcodeBox(bbox, "#38e59b");
    frameGate.setBusy(true);
    try { navigator.vibrate?.(15); } catch {}
    window.AisleAnalytics?.track?.("first_barcode_scan");
    setPipBadge("scan", `Barcode ${code}`, "Checking your list…");

    const prod = await lookupBarcodeProduct(code);
    if (!active) {
      frameGate.setBusy(false);
      return;
    }

    const matchRes = window.ShoppingCore?.matchBarcodeToList
      ? window.ShoppingCore.matchBarcodeToList({
          code: prod.code,
          name: prod.name,
          brand: prod.brand,
          quantity: prod.quantity,
          categories: prod.categories,
          items: listItemsSnapshot(),
          barcodeLinks: typeof store !== "undefined" ? store.barcodeItemLinks : {},
          aliases: BARCODE_ALIASES,
        })
      : { status: "none", match: null, candidates: [], alreadyDone: false };

    if (matchRes.status === "confident" && matchRes.match) {
      if (matchRes.alreadyDone) {
        setPipBadge("hit", matchRes.match.name, "Already ticked off");
        const it = matchRes.match.it;
        const prevQty = it.qty || 1;
        const applyAnother = () => {
          it.qty = prevQty + 1;
          if (typeof persistDone === "function") persistDone();
          if (typeof refreshCurrent === "function") refreshCurrent();
          playLiveSound("alert");
          enqueueLiveScan(code, prod, it.name, matchRes.match.sec?.id || matchRes.match.aisleId || "");
          liveToast(`Added another ${it.name}. Now ×${it.qty}.`, () => {
            it.qty = prevQty;
            if (typeof persistDone === "function") persistDone();
            if (typeof refreshCurrent === "function") refreshCurrent();
          });
        };
        if (typeof window._amConfirm === "function") {
          window._amConfirm(
            `Add another ${it.name}?`,
            `“${it.name}” is already ticked. Add another, or just confirming this scan?`,
            "Add another",
            applyAnother,
            false,
            "Just confirming"
          );
        } else {
          applyAnother();
        }
        frameGate.release(code);
        frameGate.setBusy(false);
        return;
      }
      frameGate.release(code);
      frameGate.setBusy(false);
      const wasCode = matchRes.match.it?.productCode || "";
      tickItemWithUndo(matchRes.match, code, (ticked) => {
        if (!ticked) return;
        finishLiveScanTick(matchRes.match, code, prod, wasCode);
      });
      return;
    }

    if (matchRes.status === "ambiguous" && matchRes.candidates.length) {
      const unticked = matchRes.candidates.filter((c) => !c.done);
      const top = unticked[0];
      const second = unticked[1];
      const close = top ? unticked.filter((c) => (top.score - (c.score || 0)) < 0.10) : [];
      const sameName = Boolean(prod?.name && top && (
        window.ShoppingCore?.barcodeNamesEqual
          ? window.ShoppingCore.barcodeNamesEqual(prod.name, top.it?.name || top.name, prod.brand || "")
          : String(prod.name).trim().toLowerCase() === String(top.it?.name || top.name || "").trim().toLowerCase()
      ));
      const stapleTick = Boolean(prod?.name && top && window.ShoppingCore?.isGenericStapleBarcodeMatch?.(prod.name, top.it?.name || top.name, prod.brand || ""));
      const canSwap = prod?.name && top && !sameName && !stapleTick && top.score >= 0.62 && close.length === 1 && (!second || (top.score - second.score) >= 0.10);
      if (canSwap && typeof window._amConfirm === "function") {
        const listItem = top.it?.name || top.name;
        const scannedItem = prod.name;
        window._amConfirm(
          `Swap ${listItem} for ${scannedItem}?`,
          `Swap ${listItem} for ${scannedItem}?`,
          "Swap",
          () => {
            window._amConfirm(
              "Are you sure?",
              `${listItem} will be replaced by ${scannedItem}.`,
              "Yes, replace it",
              () => {
                const it = top.it;
                const original = JSON.parse(JSON.stringify(it));
                const oldKey = itemKey(top.sec.id, it.name);
                it.name = scannedItem;
                it.productCode = code;
                if (typeof prod.price === "number") it.price = prod.price;
                else delete it.price;
                const subNote = `Substituted for ${listItem}`;
                it.note = original.note && !String(original.note).includes(subNote) ? `${subNote} · ${original.note}` : subNote;
                doneSet().delete(oldKey);
                doneSet().add(itemKey(top.sec.id, it.name));
                rememberLink(code, scannedItem);
                if (typeof persistDone === "function") persistDone();
                if (typeof refreshCurrent === "function") refreshCurrent();
                playLiveSound("new");
                enqueueLiveScan(code, prod, scannedItem, top.sec?.id || "");
                liveToast(`🔁 Swapped — ${scannedItem} (was ${listItem})`, () => {
                  Object.keys(it).forEach((k) => { if (!(k in original)) delete it[k]; });
                  Object.assign(it, original);
                  doneSet().delete(itemKey(top.sec.id, scannedItem));
                  if (typeof persistDone === "function") persistDone();
                  if (typeof refreshCurrent === "function") refreshCurrent();
                });
              },
              false,
              "Cancel",
              () => showAddNewPrompt(prod)
            );
          },
          false,
          "No thanks",
          () => showAddNewPrompt(prod)
        );
        frameGate.release(code);
        frameGate.setBusy(false);
        return;
      }
      showChoicePrompt(prod, matchRes.candidates);
      return;
    }

    showAddNewPrompt(prod);
  }

  async function ensureBarcodeEngine() {
    if ("BarcodeDetector" in window) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        if (Array.isArray(formats) && formats.length) {
          const wanted = formats.filter((f) => ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39"].includes(f));
          if (wanted.length) {
            nativeDetector = new window.BarcodeDetector({ formats: wanted });
            return;
          }
        }
      } catch {}
    }
    try {
      await loadScriptOnce("https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js");
      if (window.ZXing?.BrowserMultiFormatReader) {
        zxingReader = new window.ZXing.BrowserMultiFormatReader();
      }
    } catch {}
  }

  async function runBarcodeLoop(seq) {
    const tmpCanvas = document.createElement("canvas");
    const tmpCtx = tmpCanvas.getContext("2d");
    lastVideoTime = camVideo.currentTime || 0;
    lastVideoProgressAt = Date.now();
    while (active && seq === runSeq) {
      try {
        if (!promptOpen && !document.hidden && !document.querySelector("dialog[open]") && camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
          const curTime = camVideo.currentTime || 0;
          const nowTs = Date.now();
          if (curTime > lastVideoTime + 0.001) {
            lastVideoTime = curTime;
            lastVideoProgressAt = nowTs;
            recoveryAttempts = 0;
          } else if (lastVideoProgressAt > 0 && nowTs - lastVideoProgressAt > 3500) {
            lastVideoProgressAt = nowTs;
            scheduleCameraRecovery("video_frozen", seq);
            await sleep(220);
            continue;
          }
          let found = [];
          if (nativeDetector) {
            const detected = await nativeDetector.detect(camVideo);
            found = (detected || []).map((d) => ({
              code: String(d.rawValue || "").trim(),
              bbox: d.boundingBox
                ? [d.boundingBox.x, d.boundingBox.y, d.boundingBox.width, d.boundingBox.height]
                : null,
            })).filter((x) => x.code.length >= 6);
          } else if (zxingReader) {
            const scale = Math.min(1, 720 / Math.max(camVideo.videoWidth, camVideo.videoHeight));
            tmpCanvas.width = Math.max(1, Math.round(camVideo.videoWidth * scale));
            tmpCanvas.height = Math.max(1, Math.round(camVideo.videoHeight * scale));
            tmpCtx.drawImage(camVideo, 0, 0, tmpCanvas.width, tmpCanvas.height);
            try {
              const res = zxingReader.decodeFromCanvas
                ? await zxingReader.decodeFromCanvas(tmpCanvas)
                : await zxingReader.decodeFromImageUrl(tmpCanvas.toDataURL("image/jpeg", 0.75));
              if (res?.getText) found = [{ code: String(res.getText()).trim(), bbox: null }];
            } catch {}
          }

          if (found.length) {
            const first = found[0];
            lastBox = first.bbox;
            lastBoxAt = Date.now();
            drawBarcodeBox(first.bbox, "#38e59b");
            await processScannedBarcode(first.code, first.bbox);
          } else {
            frameGate.onNoBarcode(Date.now());
            drawBarcodeBox(null);
          }
        }
      } catch (err) {
        window.AisleAnalytics?.track?.("scanner_error", { reason: "decoder_error" });
      }
      await sleep(220);
    }
  }

  function scheduleCameraRecovery(reason, seq) {
    if (!active || seq !== runSeq || recovering) return;
    window.AisleAnalytics?.track?.("scanner_error", { reason: reason || "camera_stopped" });
    if (recoveryAttempts >= 1) {
      pipErrBox.hidden = false;
      pipErrText.textContent = "Camera paused — tap Restart camera";
      setPipBadge("err", "Camera paused", "Tap Restart camera");
      return;
    }
    recoveryAttempts += 1;
    setPipBadge("scan", "Restarting camera…", "Hold on a moment");
    clearTimeout(recoverTimer);
    recoverTimer = setTimeout(() => {
      if (active && seq === runSeq) restartCamera(false);
    }, 700);
  }

  async function restartCamera(isManual) {
    if (!active || recovering) return;
    if (isManual) recoveryAttempts = 0;
    recovering = true;
    clearTimeout(recoverTimer);
    recoverTimer = null;
    if (stream) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch {}
      stream = null;
    }
    camVideo.srcObject = null;
    const seq = runSeq;
    try {
      const ok = await startCameraOverlay(seq);
      if (ok && active && seq === runSeq) {
        lastVideoTime = camVideo.currentTime || 0;
        lastVideoProgressAt = Date.now();
      }
    } finally {
      recovering = false;
    }
  }

  async function startCameraOverlay(seq) {
    pipErrBox.hidden = true;
    if (hostTip) hostTip.hidden = true;
    if (location.protocol === "file:" || !navigator.mediaDevices?.getUserMedia) {
      window.AisleAnalytics?.track?.("scanner_error", { reason: "unavailable" });
      pipErrBox.hidden = false;
      pipErrText.textContent = "Camera requires HTTPS or permission";
      setPipBadge("err", "Camera unavailable", "Allow permission to scan");
      return false;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (seq !== runSeq || !active) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
        return false;
      }
      camVideo.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => scheduleCameraRecovery("track_ended", seq));
        track.addEventListener("mute", () => scheduleCameraRecovery("track_muted", seq));
        const caps = track.getCapabilities?.();
        torchBtn.hidden = !caps?.torch;
      }
      await camVideo.play().catch(() => {});
      setPipBadge("scan", "Point at a barcode", "Hold steady inside frame");
      return true;
    } catch (err) {
      const denied = err?.name === "NotAllowedError";
      window.AisleAnalytics?.track?.("scanner_error", { reason: denied ? "permission_denied" : "unavailable" });
      pipErrBox.hidden = false;
      pipErrText.textContent = denied ? "Allow camera permission to scan" : "Camera unavailable — tap Restart camera";
      setPipBadge("err", "Camera blocked", "Allow camera permission");
      return false;
    }
  }

  async function open() {
    if (active) return;
    active = true;
    recoveryAttempts = 0;
    const seq = ++runSeq;
    promptOpen = false;
    lastBox = null;
    lastBoxAt = 0;
    frameGate.reset();

    pip.classList.add("active", "scanning");
    scanPanel.hidden = true;
    syncButtonLabel();
    setPipBadge("scan", "Starting camera…", "Barcode scanner ready soon");
    if (pip.dataset.dragged !== "true") {
      requestAnimationFrame(positionPipAboveNav);
    }

    const camOk = await startCameraOverlay(seq);
    if (seq !== runSeq || !active) return;
    if (camOk) {
      await ensureBarcodeEngine();
      if (seq !== runSeq || !active) return;
      if (!nativeDetector && !zxingReader) {
        window.AisleAnalytics?.track?.("scanner_error", { reason: "decoder_unavailable" });
        setPipBadge("err", "No decoder", "Tap Barcode on List tab to type it");
        return;
      }
      runBarcodeLoop(seq);
    }
  }

  function stop() {
    if (!active && !pip.classList.contains("active")) return;
    active = false;
    promptOpen = false;
    runSeq++;
    frameGate.reset();
    if (stream) {
      for (const t of stream.getTracks()) t.stop();
      stream = null;
    }
    torchOn = false;
    torchBtn.textContent = "Torch";
    torchBtn.classList.remove("on");
    torchBtn.hidden = true;
    pipErrBox.hidden = true;
    camVideo.srcObject = null;
    pipCtx.clearRect(0, 0, pipCanvas.width, pipCanvas.height);
    pip.classList.remove("active", "scanning", "hit", "miss");
    scanPanel.hidden = true;
    scanMatches.replaceChildren();
    setPipBadge("idle", "Ready to scan", "Barcode scanner off");
    syncButtonLabel();
  }

  torchBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const track = stream?.getVideoTracks?.()[0];
    if (!track?.applyConstraints) return;
    try {
      torchOn = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: torchOn }] });
      torchBtn.textContent = torchOn ? "Torch on" : "Torch";
      torchBtn.classList.toggle("on", torchOn);
    } catch {
      torchOn = false;
      torchBtn.textContent = "Torch";
      torchBtn.classList.remove("on");
    }
  });

  pipRetryBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (active) restartCamera(true);
  });

  if (btnCam) {
    btnCam.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (active) stop();
      else open();
    }, { capture: true });
  }

  if (pipClose) {
    pipClose.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
    }, { capture: true });
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && active && !recovering) {
      const track = stream?.getVideoTracks?.()[0];
      if (!track || track.readyState !== "live") {
        scheduleCameraRecovery("track_ended", runSeq);
      }
    }
  });
  window.addEventListener("resize", () => {
    if (active && pip.dataset.dragged !== "true") positionPipAboveNav();
  });
  window.addEventListener("pagehide", stop);

  window.AisleMateLiveScan = {
    open,
    stop,
    restart: () => restartCamera(true),
    toggle: () => (active ? stop() : open()),
    isActive: () => active,
    processBarcode: (code) => processScannedBarcode(code, null),
    getState: () => ({ active, promptOpen, recoveryAttempts }),
  };
})();
