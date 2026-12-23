/* AisleMate Upgraded Continuous Floating Overlay Scanner (100% Free Services)
 * Enhances the native #pip corner camera overlay + #scanPanel match bar with:
 * 1. Continuous BarcodeDetector / ZXing + Open Food Facts + Open Prices
 * 2. Expanded 20-class COCO-SSD visual product recognition (lite_mobilenet_v2)
 * 3. Contrast-enhanced Tesseract OCR (shelf labels, UK prices & overhead aisle signs)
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

  const LABEL_ALIASES = {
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
    pasta: ["spaghetti", "penne", "fusilli", "tagliatelle", "napoli", "barilla", "de cecco"],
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

  // Lightweight styling for AR box canvas inside #pip, torch button, active #btnCam, and #scanPanel card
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
    #scanPanel{position:fixed!important;z-index:45!important;bottom:calc(4.85rem + env(safe-area-inset-bottom,0px))!important;left:12px!important;right:12px!important;width:min(34rem,calc(100% - 24px))!important;margin:0 auto!important;padding:.65rem .75rem!important;border:1px solid var(--line)!important;border-radius:18px!important;background:var(--card)!important;box-shadow:0 14px 36px rgba(0,0,0,.22)!important;max-height:36vh;overflow-y:auto}
    .am-scan-head-row{display:flex;align-items:center;justify-content:space-between;gap:.45rem;margin-bottom:.4rem;flex-wrap:wrap}
    .am-scan-auto{display:inline-flex;align-items:center;gap:.32rem;font-size:.74rem;font-weight:650;color:var(--muted);cursor:pointer}
    .am-scan-auto input{width:.95rem;height:.95rem;accent-color:var(--primary);margin:0}
    .am-scan-aisle-jump{min-height:1.75rem;padding:.15rem .58rem;border-radius:999px;border:1px solid var(--line);background:var(--mint);color:var(--on-mint);font-size:.72rem;font-weight:750;cursor:pointer}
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

  // Add AR bounding-box canvas inside #pip
  const pipCanvas = document.createElement("canvas");
  pipCanvas.id = "amPipCanvas";
  camVideo.after(pipCanvas);
  const pipCtx = pipCanvas.getContext("2d");

  // Add compact camera-error overlay inside #pip (instead of fullscreen takeover)
  const pipErrBox = document.createElement("div");
  pipErrBox.className = "pip-err";
  pipErrBox.hidden = true;
  pipErrBox.innerHTML = `<span id="amPipErrText">Camera access needed</span><button type="button" id="amPipRetry">Retry</button>`;
  pip.append(pipErrBox);
  const pipErrText = $("#amPipErrText", pipErrBox);
  const pipRetryBtn = $("#amPipRetry", pipErrBox);

  // Add subtle torch button in .pip-bar next to close
  const pipBar = $(".pip-bar", pip);
  const torchBtn = document.createElement("button");
  torchBtn.type = "button";
  torchBtn.className = "pip-torch";
  torchBtn.textContent = "Torch";
  torchBtn.hidden = true;
  if (pipBar && pipClose) pipBar.insertBefore(torchBtn, pipClose);

  // Add quiet Auto-tick + detected-aisle helper row inside #scanPanel
  let autoTickCb = $("#amScanAutoTick");
  let aisleJumpBtn = $("#amScanAisleJump");
  if (!autoTickCb) {
    const headRow = document.createElement("div");
    headRow.className = "am-scan-head-row";
    const autoLabel = document.createElement("label");
    autoLabel.className = "am-scan-auto";
    autoTickCb = document.createElement("input");
    autoTickCb.type = "checkbox";
    autoTickCb.id = "amScanAutoTick";
    try { autoTickCb.checked = localStorage.getItem("aislemate-live-autotick") === "1"; } catch {}
    autoTickCb.addEventListener("change", () => {
      try { localStorage.setItem("aislemate-live-autotick", autoTickCb.checked ? "1" : "0"); } catch {}
    });
    autoLabel.append(autoTickCb, document.createTextNode("Auto-tick scanned barcodes"));

    aisleJumpBtn = document.createElement("button");
    aisleJumpBtn.type = "button";
    aisleJumpBtn.id = "amScanAisleJump";
    aisleJumpBtn.className = "am-scan-aisle-jump";
    aisleJumpBtn.hidden = true;

    headRow.append(autoLabel, aisleJumpBtn);
    scanPanel.insertBefore(headRow, scanMatches);
  }

  let active = false;
  let runSeq = 0;
  let stream = null;
  let torchOn = false;
  let rafId = 0;
  let cocoModel = null;
  let ocrWorker = null;
  let nativeDetector = null;
  let zxingReader = null;
  let lastPanelSig = "";
  let detectedAisleSnap = null;

  const TTL_MS = 8000;
  const barcodeCache = new Map();
  const barcodeCooldown = new Map();
  const matchedMemory = new Map();
  const offListMemory = new Map();
  let latestAmbientBoxes = [];
  let latestAmbientAt = 0;
  let priorityOcrBox = null;

  function activeStoreSafe() {
    if (typeof store === "undefined" || typeof activeList !== "function") return null;
    const list = activeList();
    return { list, storeId: list?.storeId || "tesco" };
  }

  function untickedItemsSnapshot() {
    if (typeof sections !== "function" || typeof itemKey !== "function" || typeof doneSet !== "function") return [];
    const done = doneSet();
    const out = [];
    for (const sec of sections()) {
      for (const it of sec.items || []) {
        const key = itemKey(sec.id, it.name);
        if (!done.has(key)) {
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
          });
        }
      }
    }
    return out;
  }

  function syncButtonLabel() {
    if (!btnCam) return;
    btnCam.classList.toggle("active", active);
    btnCam.innerHTML = active
      ? '<span aria-hidden="true">◉</span> Live scan on'
      : '<span aria-hidden="true">◉</span> Live scan';
  }

  function setPipBadge(state, caption, status) {
    if (scanCaption) scanCaption.textContent = caption;
    if (scanConfidence) {
      scanConfidence.textContent = state === "hit" ? "MATCH" : state === "err" ? "CHECK" : state === "idle" ? "OFF" : "LIVE";
    }
    if (scanStatus && status) scanStatus.textContent = status;
    pip.classList.toggle("hit", state === "hit");
    pip.classList.toggle("miss", state === "miss");
    pip.classList.toggle("scanning", active);
  }

  function markItemDone(match) {
    const info = activeStoreSafe();
    if (!info || !match?.sec || !match?.it) return false;
    const key = itemKey(match.sec.id, match.it.name);
    if (doneSet().has(key)) return false;

    const doMark = () => {
      doneSet().add(key);
      matchedMemory.delete(key);
      if (typeof store !== "undefined") {
        store.usage ||= {};
        const norm = ShoppingCore.normalizeName(match.it.name);
        const u = store.usage[norm] || { count: 0 };
        store.usage[norm] = { name: match.it.name, aisleId: match.sec.id, count: u.count + 1 };
      }
      if (typeof persistDone === "function") persistDone();
      if (typeof updateHeader === "function") updateHeader();
      if (typeof refreshCurrent === "function") refreshCurrent();
      if (typeof renderFullList === "function") renderFullList();
      try { navigator.vibrate?.([18, 25, 22]); } catch {}
      lastPanelSig = "";
      renderMatchPanel(true);
    };

    if ((match.it.qty || 1) > 1 && typeof window._amConfirm === "function" && !autoTickCb?.checked) {
      window._amConfirm(
        `Picked up all ${match.it.qty}?`,
        `Mark “${match.it.name}” (×${match.it.qty}) as in the trolley?`,
        "Mark done",
        doMark
      );
      return true;
    }
    doMark();
    return true;
  }

  function addOffListProduct(prod) {
    if (!prod || !prod.name) return;
    const payload = [{
      name: prod.name,
      qty: 1,
      unit: "each",
      aisleId: prod.aisleId || ShoppingCore.assignAisle(prod.name),
      productCode: prod.code || "",
      ...(typeof prod.price === "number" ? { price: prod.price } : {}),
    }];
    if (typeof window._amAddSmartItems === "function") {
      window._amAddSmartItems(payload);
    } else if (typeof mergeIntoList === "function") {
      mergeIntoList(activeList(), payload);
      if (typeof persistDone === "function") persistDone();
      if (typeof updateHeader === "function") updateHeader();
      if (typeof refreshCurrent === "function") refreshCurrent();
      if (typeof renderFullList === "function") renderFullList();
    }
    offListMemory.delete(prod.code);
    lastPanelSig = "";
    renderMatchPanel(true);
  }

  function pruneExpired() {
    const now = Date.now();
    const done = typeof doneSet === "function" ? doneSet() : new Set();
    for (const [k, v] of matchedMemory) {
      if (now - v.seenAt > TTL_MS || done.has(k)) matchedMemory.delete(k);
    }
    for (const [k, v] of offListMemory) {
      if (now - v.seenAt > TTL_MS) offListMemory.delete(k);
    }
    if (now - latestAmbientAt > 2000) latestAmbientBoxes = [];
  }

  function renderMatchPanel(force = false) {
    pruneExpired();
    const matches = [...matchedMemory.values()].sort((a, b) => b.confidence - a.confidence);
    const nearby = [...offListMemory.values()].sort((a, b) => b.seenAt - a.seenAt);
    const hasResults = matches.length > 0 || nearby.length > 0;

    if (aisleJumpBtn) {
      if (detectedAisleSnap && typeof sections === "function") {
        const curSec = typeof aisleIndex === "number" && aisleIndex >= 0 ? sections()[aisleIndex] : null;
        if (!curSec || curSec.id !== detectedAisleSnap.aisleId) {
          aisleJumpBtn.hidden = false;
          aisleJumpBtn.textContent = `Jump to ${detectedAisleSnap.title} →`;
          aisleJumpBtn.onclick = () => {
            const idx = sections().findIndex((s) => s.id === detectedAisleSnap.aisleId);
            if (idx >= 0 && typeof refreshCurrent === "function") {
              window.aisleIndex = idx;
              refreshCurrent();
              scrollTo(0, 0);
            }
          };
        } else {
          aisleJumpBtn.hidden = true;
        }
      } else {
        aisleJumpBtn.hidden = true;
      }
    }

    const sig = [
      matches.map((m) => `${m.key}:${m.via}:${m.detectedPrice || ""}`).join(","),
      nearby.map((n) => `${n.code}:${n.price || ""}`).join(","),
      detectedAisleSnap?.aisleId || "",
    ].join("|");
    if (!force && sig === lastPanelSig) return;
    lastPanelSig = sig;

    scanMatches.replaceChildren();
    for (const m of matches.slice(0, 4)) {
      const row = document.createElement("div");
      row.className = "scan-match";
      const copy = document.createElement("div");
      copy.className = "scan-match-copy";
      const name = document.createElement("div");
      name.className = "scan-match-name";
      name.textContent = m.name + (m.qty > 1 ? ` ×${m.qty}` : "");
      const reason = document.createElement("div");
      reason.className = "scan-match-reason";
      const priceText = typeof m.detectedPrice === "number" ? ` · £${m.detectedPrice.toFixed(2)}` : "";
      reason.textContent = `${m.via}${priceText}`;
      copy.append(name, reason);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "list-btn";
      b.textContent = "Got it";
      b.onclick = () => markItemDone(m);
      row.append(copy, b);
      scanMatches.append(row);
    }

    for (const prod of nearby.slice(0, 2)) {
      const row = document.createElement("div");
      row.className = "scan-match nearby";
      const copy = document.createElement("div");
      copy.className = "scan-match-copy";
      const name = document.createElement("div");
      name.className = "scan-match-name";
      name.textContent = prod.name;
      const reason = document.createElement("div");
      reason.className = "scan-match-reason";
      reason.textContent = typeof prod.price === "number"
        ? `Scanned barcode · £${prod.price.toFixed(2)}`
        : "Scanned barcode (not on list)";
      copy.append(name, reason);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "add-btn";
      b.textContent = "+ Add";
      b.onclick = () => addOffListProduct(prod);
      row.append(copy, b);
      scanMatches.append(row);
    }

    scanPanel.hidden = !active || !hasResults;
    if (hasResults) {
      setPipBadge("hit", matches.length ? matches[0].name : nearby[0].name, "Tap Got it to tick off");
      if (pip.dataset.dragged !== "true" && pip.classList.contains("active")) {
        requestAnimationFrame(positionPipAboveNav);
      }
    } else if (active) {
      setPipBadge("scan", detectedAisleSnap ? detectedAisleSnap.title : "Scanning shelves", "Looking for labels & barcodes");
      if (pip.dataset.dragged !== "true" && pip.classList.contains("active")) {
        requestAnimationFrame(positionPipAboveNav);
      }
    }
  }

  function videoToCanvasRect(bbox) {
    if (!bbox || bbox.length < 4 || !camVideo.videoWidth || !camVideo.videoHeight) return null;
    const cw = pipCanvas.width;
    const ch = pipCanvas.height;
    const vw = camVideo.videoWidth;
    const vh = camVideo.videoHeight;
    const scale = Math.max(cw / vw, ch / vh);
    const offsetX = (cw - vw * scale) / 2;
    const offsetY = (ch - vh * scale) / 2;
    return [
      bbox[0] * scale + offsetX,
      bbox[1] * scale + offsetY,
      bbox[2] * scale,
      bbox[3] * scale,
    ];
  }

  function drawPipOverlay() {
    if (!active) return;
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
    pruneExpired();

    for (const box of latestAmbientBoxes) {
      const mapped = videoToCanvasRect(box.bbox);
      if (!mapped) continue;
      const [x, y, w, h] = mapped;
      pipCtx.strokeStyle = "rgba(255,255,255,0.5)";
      pipCtx.lineWidth = 1.5;
      pipCtx.strokeRect(x, y, w, h);
    }

    for (const m of matchedMemory.values()) {
      if (!m.bbox) continue;
      const mapped = videoToCanvasRect(m.bbox);
      if (!mapped) continue;
      const [x, y, w, h] = mapped;
      pipCtx.strokeStyle = "#38e59b";
      pipCtx.lineWidth = 2.5;
      pipCtx.strokeRect(x, y, w, h);
    }

    for (const p of offListMemory.values()) {
      if (!p.bbox) continue;
      const mapped = videoToCanvasRect(p.bbox);
      if (!mapped) continue;
      const [x, y, w, h] = mapped;
      pipCtx.strokeStyle = "#60d5ff";
      pipCtx.lineWidth = 2.2;
      pipCtx.strokeRect(x, y, w, h);
    }

    rafId = requestAnimationFrame(drawPipOverlay);
  }

  async function lookupFreeProductAndPrice(code) {
    const clean = String(code || "").replace(/\D/g, "");
    if (!clean) return { code: clean, name: "", price: null, categories: [] };
    if (barcodeCache.has(clean)) return barcodeCache.get(clean);

    let name = "";
    let categories = [];
    let price = null;

    if (typeof store !== "undefined" && store.barcodes?.[clean]) {
      const saved = store.barcodes[clean];
      name = typeof saved === "object" ? String(saved.name || "") : String(saved || "");
    }
    if (!name && window.ProductCatalog?.findByCode) {
      const localProd = window.ProductCatalog.findByCode(clean);
      if (localProd?.product_name) {
        name = [localProd.brands, localProd.product_name].filter(Boolean).join(" ").trim();
        categories = localProd.categories_tags || [];
      }
    }

    if (!name && navigator.onLine) {
      for (const endpoint of [
        `/off-product/${encodeURIComponent(clean)}`,
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=code,product_name,brands,categories_tags`,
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
            name = [String(p.brands || "").split(",")[0].trim(), p.product_name].filter(Boolean).join(" ").trim();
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
          const t = setTimeout(() => ctrl.abort(), 4500);
          const res = await fetch(endpoint, { signal: ctrl.signal });
          clearTimeout(t);
          if (!res.ok) continue;
          const data = await res.json();
          if (typeof data?.latestPrice === "number") {
            price = data.latestPrice;
            break;
          }
          const first = data?.items?.find((r) => Number(r.price) > 0);
          if (first) {
            price = Math.round(Number(first.price) * 100) / 100;
            break;
          }
        } catch {}
      }
    }

    if (name && typeof store !== "undefined") {
      store.barcodes ||= {};
      store.barcodes[clean] = name;
      if (typeof saveStore === "function") saveStore();
    }

    const record = { code: clean, name, price, categories };
    barcodeCache.set(clean, record);
    return record;
  }

  function ingestSignals({ text = "", objects = [], barcodes = [] }) {
    if (!window.ShoppingCore?.matchLiveVisionSignals) return;
    const unticked = untickedItemsSnapshot();
    const res = window.ShoppingCore.matchLiveVisionSignals({
      text,
      objects,
      barcodes,
      items: unticked,
      aliases: LABEL_ALIASES,
    });
    const now = Date.now();

    for (const m of res.listMatches) {
      const full = unticked.find((u) => u.key === m.key);
      if (!full) continue;
      if (autoTickCb?.checked && m.engine === "barcode" && m.confidence >= 0.95 && (full.qty || 1) <= 1) {
        if (markItemDone(full)) {
          if (typeof window._amShowToast === "function") window._amShowToast(`Auto-ticked ${full.name}`);
        }
        continue;
      }
      matchedMemory.set(m.key, { ...m, sec: full.sec, it: full.it, seenAt: now });
    }

    for (const prod of res.offListProducts) {
      offListMemory.set(prod.code, { ...prod, seenAt: now });
    }

    if (objects.length) {
      latestAmbientBoxes = res.ambientLabels;
      latestAmbientAt = now;
      const boxCandidate = objects.find((o) =>
        ["bottle", "book", "vase", "cup", "cell phone"].includes(String(o.class || "").toLowerCase()) && o.score >= 0.48
      );
      priorityOcrBox = boxCandidate ? boxCandidate.bbox : null;
    }

    if (text && window.ShoppingCore.detectAisleFromText && typeof sections === "function") {
      const snap = window.ShoppingCore.detectAisleFromText(text, sections());
      if (snap) detectedAisleSnap = snap;
    }

    renderMatchPanel();
  }

  async function ensureBarcodeEngine() {
    if ("BarcodeDetector" in window) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        if (Array.isArray(formats) && formats.length) {
          nativeDetector = new window.BarcodeDetector({
            formats: formats.filter((f) => ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"].includes(f)),
          });
          return;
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

  async function ensureVisionEngine() {
    try {
      await loadScriptOnce("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js");
      await loadScriptOnce("https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
      if (window.cocoSsd && !cocoModel) {
        cocoModel = await window.cocoSsd.load({ base: "lite_mobilenet_v2" });
      }
    } catch {}
  }

  async function ensureOcrEngine() {
    try {
      await loadScriptOnce("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
      if (window.Tesseract && !ocrWorker) {
        ocrWorker = await window.Tesseract.createWorker("eng");
        await ocrWorker.setParameters({
          tessedit_pageseg_mode: "11",
          preserve_interword_spaces: "1",
        });
      }
    } catch {}
  }

  async function runBarcodeLane(seq) {
    const tmpCanvas = document.createElement("canvas");
    const tmpCtx = tmpCanvas.getContext("2d");
    while (active && seq === runSeq) {
      try {
        if (camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
          let foundCodes = [];
          if (nativeDetector) {
            const detected = await nativeDetector.detect(camVideo);
            foundCodes = (detected || []).map((d) => ({
              code: String(d.rawValue || "").trim(),
              bbox: d.boundingBox
                ? [d.boundingBox.x, d.boundingBox.y, d.boundingBox.width, d.boundingBox.height]
                : null,
            }));
          } else if (zxingReader) {
            const scale = Math.min(1, 720 / Math.max(camVideo.videoWidth, camVideo.videoHeight));
            tmpCanvas.width = Math.max(1, Math.round(camVideo.videoWidth * scale));
            tmpCanvas.height = Math.max(1, Math.round(camVideo.videoHeight * scale));
            tmpCtx.drawImage(camVideo, 0, 0, tmpCanvas.width, tmpCanvas.height);
            try {
              const res = zxingReader.decodeFromCanvas
                ? await zxingReader.decodeFromCanvas(tmpCanvas)
                : await zxingReader.decodeFromImageUrl(tmpCanvas.toDataURL("image/jpeg", 0.75));
              if (res?.getText) foundCodes = [{ code: String(res.getText()).trim(), bbox: null }];
            } catch {}
          }
          const now = Date.now();
          for (const item of foundCodes) {
            if (!item.code || item.code.length < 6) continue;
            const prev = barcodeCooldown.get(item.code) || 0;
            if (now - prev < 7500) {
              const cached = barcodeCache.get(item.code);
              if (cached) ingestSignals({ barcodes: [{ ...cached, bbox: item.bbox }] });
              continue;
            }
            barcodeCooldown.set(item.code, now);
            const prod = await lookupFreeProductAndPrice(item.code);
            if (seq !== runSeq || !active) return;
            ingestSignals({ barcodes: [{ ...prod, bbox: item.bbox }] });
          }
        }
      } catch {}
      await sleep(240);
    }
  }

  async function runVisionLane(seq) {
    while (active && seq === runSeq) {
      try {
        if (cocoModel && camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
          const preds = await cocoModel.detect(camVideo, 8, 0.36);
          if (seq !== runSeq || !active) return;
          const objects = (preds || []).map((p) => ({
            class: p.class,
            score: p.score,
            bbox: p.bbox,
          }));
          ingestSignals({ objects });
        }
      } catch {}
      await sleep(550);
    }
  }

  async function runOcrLane(seq) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let frameParity = 0;
    while (active && seq === runSeq) {
      try {
        if (ocrWorker && camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
          frameParity++;
          const vw = camVideo.videoWidth;
          const vh = camVideo.videoHeight;
          let sx = 0, sy = 0, sw = vw, sh = vh;
          if (frameParity % 2 === 0 && priorityOcrBox) {
            sx = Math.max(0, Math.round(priorityOcrBox[0] - 20));
            sy = Math.max(0, Math.round(priorityOcrBox[1] - 20));
            sw = Math.min(vw - sx, Math.round(priorityOcrBox[2] + 40));
            sh = Math.min(vh - sy, Math.round(priorityOcrBox[3] + 40));
          } else if (frameParity % 3 === 0) {
            sx = Math.round(vw * 0.14);
            sy = Math.round(vh * 0.18);
            sw = Math.round(vw * 0.72);
            sh = Math.round(vh * 0.64);
          }
          const scale = Math.min(1, 960 / Math.max(1, sw, sh));
          canvas.width = Math.max(1, Math.round(sw * scale));
          canvas.height = Math.max(1, Math.round(sh * scale));
          ctx.filter = "grayscale(1) contrast(1.45) brightness(1.06)";
          ctx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          ctx.filter = "none";

          const result = await ocrWorker.recognize(canvas);
          if (seq !== runSeq || !active) return;
          const text = String(result?.data?.text || "").trim();
          if (text) ingestSignals({ text });
        }
      } catch {}
      await sleep(1150);
    }
  }

  async function startCameraOverlay(seq) {
    pipErrBox.hidden = true;
    if (hostTip) hostTip.hidden = true;
    if (location.protocol === "file:" || !navigator.mediaDevices?.getUserMedia) {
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
      const caps = track?.getCapabilities?.();
      torchBtn.hidden = !caps?.torch;
      await camVideo.play().catch(() => {});
      setPipBadge("scan", "Scanning shelves", "Point at labels or barcodes");
      return true;
    } catch {
      pipErrBox.hidden = false;
      pipErrText.textContent = "Allow camera permission to scan";
      setPipBadge("err", "Camera blocked", "Allow camera permission");
      return false;
    }
  }

  async function open() {
    if (active) return;
    active = true;
    const seq = ++runSeq;
    matchedMemory.clear();
    offListMemory.clear();
    latestAmbientBoxes = [];
    detectedAisleSnap = null;
    lastPanelSig = "";

    pip.classList.add("active", "scanning");
    scanPanel.hidden = true;
    syncButtonLabel();
    setPipBadge("scan", "Starting camera…", "Warming up scanner");
    if (pip.dataset.dragged !== "true") {
      requestAnimationFrame(positionPipAboveNav);
    }

    rafId = requestAnimationFrame(drawPipOverlay);
    const camOk = await startCameraOverlay(seq);
    if (seq !== runSeq || !active) return;

    if (camOk) {
      Promise.allSettled([ensureBarcodeEngine(), ensureVisionEngine(), ensureOcrEngine()]);
      runBarcodeLane(seq);
      sleep(300).then(() => { if (active && seq === runSeq) runVisionLane(seq); });
      sleep(700).then(() => { if (active && seq === runSeq) runOcrLane(seq); });
    }
  }

  function stop() {
    if (!active && !pip.classList.contains("active")) return;
    active = false;
    runSeq++;
    cancelAnimationFrame(rafId);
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
    setPipBadge("idle", "Ready to scan", "Camera off");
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
    if (active) startCameraOverlay(runSeq);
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

  window.addEventListener("resize", () => {
    if (active && pip.dataset.dragged !== "true") positionPipAboveNav();
  });
  window.addEventListener("pagehide", stop);

  window.AisleMateLiveScan = {
    open,
    stop,
    toggle: () => (active ? stop() : open()),
    isActive: () => active,
    ingestSignals,
    getState: () => ({
      active,
      matches: [...matchedMemory.values()],
      nearby: [...offListMemory.values()],
      detectedAisleSnap,
    }),
  };
})();
