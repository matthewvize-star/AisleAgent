(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.AisleAddProduct = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STYLE_ID = "am-add-product-styles";
  let env = {
    getStoreId: () => "tesco",
    getStoreLabel: () => "your shop",
    getRetailers: () => (typeof window !== "undefined" && window.RETAILERS ? window.RETAILERS : null),
    productStoreMatches: () => false,
    aisleTitleFor: (id) => id || "Other",
    assignAisle: (name, tags, unit) =>
      typeof ShoppingCore !== "undefined" && typeof ShoppingCore.assignAisle === "function"
        ? ShoppingCore.assignAisle(name, tags, unit)
        : "other",
    getUsage: () => ({}),
    getHouseMeals: () => [],
    cleanProductHit: null,
    fetchDirectOffProducts: null,
    readQueryCache: null,
    writeQueryCache: null,
    productCacheKey: "aislemate-product-search-v1",
    toast: (msg) => {
      if (typeof window !== "undefined" && typeof window.toast === "function") window.toast(msg);
    },
  };

  function setEnvironment(nextEnv) {
    if (!nextEnv || typeof nextEnv !== "object") return;
    env = Object.assign({}, env, nextEnv);
  }

  function injectStyles() {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .am-ap{display:grid;grid-template-columns:minmax(0,1fr);gap:.48rem;min-width:0;max-width:100%;font-family:inherit}
      .am-ap-controls{display:grid;grid-template-columns:minmax(0,1fr);gap:.48rem;min-width:0}
      .am-ap-input-row{display:flex;align-items:center;gap:.45rem;min-width:0;width:100%}
      .am-ap-input{flex:1 1 auto;min-width:0;width:100%;min-height:48px!important;padding:.55rem .85rem!important;border:1px solid var(--line)!important;border-radius:12px!important;background:var(--paper)!important;color:var(--ink)!important;font-family:inherit;font-size:.94rem!important;font-weight:600}
      .am-ap-input:focus-visible{outline:3px solid var(--primary);outline-offset:2px}
      .am-ap-status{margin:0;font-size:.78rem;color:var(--muted);line-height:1.4;min-height:0}
      .am-ap-status:empty{display:none!important}
      .am-ap-retry{min-height:48px;justify-self:start;padding:.4rem .85rem;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);font-weight:700;cursor:pointer}
      .am-ap-results{display:grid;grid-template-columns:minmax(0,1fr);gap:.45rem;min-width:0;max-width:100%;width:100%}
      .am-ap-results[hidden]{display:none!important}
      .am-ap-list{display:grid;grid-template-columns:minmax(0,1fr);gap:0;padding:0;min-width:0;width:100%;max-width:100%;max-height:none;overflow:visible;border-top:1px solid var(--line)}
      .am-ap-list:empty{display:none}
      .am-ap-show-all{width:100%;min-height:48px;justify-self:stretch;margin-top:.75rem;padding:.75rem .85rem;border:1px solid var(--line);border-radius:14px;background:transparent;color:var(--ink);font-weight:650;cursor:pointer;text-align:center}
      .am-ap-row{display:grid;grid-template-columns:52px minmax(0,1fr) 48px;align-items:center;gap:.75rem;padding:.75rem 2px;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;color:var(--ink);min-width:0;width:100%;max-width:100%;box-sizing:border-box}
      .am-ap-row>.am-ap-thumb{grid-column:1}
      .am-ap-row>.am-ap-copy{grid-column:2;min-width:0;width:100%}
      .am-ap-row>.am-ap-plus-btn{grid-column:3;justify-self:end}
      .am-ap-row.is-added{border-color:var(--line)}
      .am-ap-thumb{width:52px;height:52px;border-radius:12px;object-fit:contain;background:var(--card);display:grid;place-items:center;color:var(--muted);font-size:1.45rem;flex:none;overflow:hidden}
      .am-ap-thumb.own{background:var(--mint)}
      .am-ap-thumb img{width:100%;height:100%;object-fit:contain;display:block}
      .am-ap-copy{min-width:0;width:100%;display:grid;grid-template-columns:minmax(0,1fr);gap:.15rem;justify-items:start}
      .am-ap-name{font-weight:650;font-size:.97rem;line-height:1.25;color:var(--ink);overflow-wrap:break-word;word-break:normal;min-width:0;max-width:100%}
      .am-ap-meta-row{display:flex;flex-wrap:wrap;align-items:center;gap:.28rem .45rem;min-width:0}
      .am-ap-cat{display:inline-flex;align-items:center;margin-top:.15rem;padding:.18rem .5rem;border-radius:999px;background:var(--mint);color:var(--on-mint);font-size:.72rem;font-weight:650;line-height:1.3;white-space:normal;max-width:100%;overflow:visible;overflow-wrap:break-word;justify-self:start}
      .am-ap-meta{font-size:.78rem;color:var(--muted);line-height:1.3;overflow-wrap:break-word;min-width:0}
      .am-ap-copy .price{display:block;margin-top:.1rem;font-size:.84rem;font-weight:650;color:var(--ink)}
      .am-ap-plus-btn{width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border:0;border-radius:999px;background:var(--primary-btn);color:var(--primary-btn-fg);font-weight:800;font-size:1.35rem;line-height:1;display:inline-grid;place-content:center;cursor:pointer;flex:none;transition:transform .12s ease,opacity .14s ease}
      .am-ap-plus-btn:active{transform:scale(.95)}
      .am-ap-plus-btn.is-duplicate{background:var(--paper);color:var(--muted);border:1.5px solid var(--line)}
      .am-ap-custom-btn{cursor:pointer}
      .am-ap-custom-btn[hidden]{display:none!important}
      .am-ap-custom-btn:focus-visible{outline:3px solid var(--primary);outline-offset:2px}
      @media(prefers-color-scheme:dark){
        .am-ap-row{background:transparent;border-color:var(--line)}
        .am-ap-thumb{background:#fff}
      }
      /* Keep UOM qty stepper full-width inside result rows without nested scrolling */
      .am-ap-results .am-catalog-qtybar{grid-column:1/-1;justify-self:stretch}
    `;
    document.head.appendChild(style);
  }

  function defaultCleanHit(hit) {
    if (typeof env.cleanProductHit === "function") return env.cleanProductHit(hit);
    const rawName = String(hit?.product_name || hit?.product_name_en || "").trim();
    const product_name = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : "";
    return Object.assign({}, hit, {
      product_name,
      product_name_en: String(hit?.product_name_en || product_name || "").trim(),
      brands: [].concat(hit?.brands || []).map((b) => String(b || "").replace(/^[a-z]{2}:/i, "").replace(/-/g, " ").trim()).filter(Boolean).join(", "),
      stores_tags: Array.isArray(hit?.stores_tags) ? hit.stores_tags : [].concat(hit?.stores || []),
      categories_tags: Array.isArray(hit?.categories_tags)
        ? hit.categories_tags
        : typeof hit?.categories === "string"
          ? hit.categories.split(",").map((s) => s.trim()).filter(Boolean)
          : [].concat(hit?.categories || []).map((s) => String(s || "").trim()).filter(Boolean),
    });
  }

  function gatherRecipeItems(query) {
    const clean = String(query || "").trim().toLowerCase();
    if (!clean) return [];
    const tokens = clean.split(/\s+/).filter(Boolean);
    const meals = []
      .concat(typeof env.getHouseMeals === "function" ? env.getHouseMeals() || [] : [])
      .concat(Array.isArray(typeof window !== "undefined" && window.RECIPE_CATALOG?.recipes) ? window.RECIPE_CATALOG.recipes : []);
    const out = [];
    const seen = new Set();
    for (const m of meals) {
      for (const ing of (m?.ingredients || [])) {
        const name = String(ing?.name || ing?.display || "").trim();
        if (!name) continue;
        const low = name.toLowerCase();
        if (seen.has(low)) continue;
        if (!tokens.every((t) => low.includes(t))) continue;
        seen.add(low);
        const unit = ing.unit && ing.unit !== "each" ? ing.unit : "";
        out.push({
          code: `recipe:${low}`,
          product_name: name,
          brands: m?.name ? `From ${m.name}` : "Recipe ingredient",
          quantity: unit,
          categories_tags: [],
          unit: ing.unit || "each",
          _sourceKind: "recipe",
        });
        if (out.length >= 24) return out;
      }
    }
    return out;
  }

  function gatherUsageItems(query) {
    const clean = String(query || "").trim().toLowerCase();
    if (!clean) return [];
    const tokens = clean.split(/\s+/).filter(Boolean);
    const usage = typeof env.getUsage === "function" ? env.getUsage() : {};
    const out = [];
    for (const u of Object.values(usage || {})) {
      if (!u || !u.name) continue;
      const low = String(u.name).toLowerCase();
      if (!tokens.every((t) => low.includes(t))) continue;
      out.push({
        code: `usage:${low}`,
        product_name: u.name,
        brands: "Your usuals",
        quantity: "",
        aisleId: u.aisleId || "",
        categories_tags: [],
        _sourceKind: "usage",
      });
      if (out.length >= 16) break;
    }
    return out;
  }

  function normalizeForCheck(v) {
    if (typeof ShoppingCore !== "undefined" && typeof ShoppingCore.normalizeName === "function") {
      return ShoppingCore.normalizeName(v);
    }
    if (typeof ProductCatalog !== "undefined" && typeof ProductCatalog.normalize === "function") {
      return ProductCatalog.normalize(v);
    }
    return String(v || "").trim().toLowerCase();
  }

  function mount(options) {
    injectStyles();
    const cfg = options || {};
    const targetLabel = String(cfg.targetLabel || "list").trim() || "list";
    const maxResults = Math.max(1, Number(cfg.maxResults) || 12);
    const debounceMs = Math.max(80, Number(cfg.debounceMs) || 260);

    const root = document.createElement("div");
    root.className = `am-ap${cfg.compact ? " am-ap--compact" : ""}${cfg.variantClass ? " " + cfg.variantClass : ""}`;
    root.setAttribute("data-am-add-product", "1");
    root.setAttribute("role", "search");

    let inputEl = cfg.inputEl || null;
    const controlsSlot = document.createElement("div");
    controlsSlot.className = "am-ap-controls";

    if (!inputEl) {
      inputEl = document.createElement("input");
      inputEl.type = "search";
      inputEl.className = "am-ap-input";
      inputEl.placeholder = cfg.placeholder || "Search products or type an item…";
      inputEl.autocomplete = "off";
      inputEl.setAttribute("aria-label", cfg.ariaLabel || "Add product");
    } else {
      inputEl.classList.add("am-ap-input");
    }
    if (cfg.inputId) inputEl.id = cfg.inputId;

    const statusEl = cfg.statusEl || document.createElement("p");
    if (!statusEl.className) statusEl.className = "am-ap-status";
    else statusEl.classList.add("am-ap-status");
    statusEl.setAttribute("aria-live", "polite");

    const retryBtn = cfg.retryEl || document.createElement("button");
    if (!cfg.retryEl) {
      retryBtn.type = "button";
      retryBtn.className = "am-ap-retry";
      retryBtn.textContent = "Retry product search";
      retryBtn.hidden = true;
    }

    const resultsBox = document.createElement("div");
    resultsBox.className = "am-ap-results";
    resultsBox.hidden = true;

    const listEl = cfg.resultsListEl || document.createElement("div");
    listEl.className = listEl.className ? `${listEl.className} am-ap-list` : "am-ap-list";
    if (!listEl.getAttribute("aria-label")) listEl.setAttribute("aria-label", "Matching products");

    const customBtn = document.createElement("article");
    customBtn.className = "am-ap-row catalog-result am-ap-custom-btn";
    customBtn.hidden = true;
    customBtn.tabIndex = 0;
    customBtn.setAttribute("role", "button");

    const showAllBtn = document.createElement("button");
    showAllBtn.type = "button";
    showAllBtn.className = "am-ap-show-all";
    showAllBtn.hidden = true;
    let showAllResults = false;
    const RESULT_PREVIEW = Math.max(1, Number(cfg.previewCount) || 3);

    resultsBox.append(listEl, showAllBtn);

    if (cfg.preserveInputHost && inputEl.parentElement) {
      // Mount non-destructively right after existing input / form without breaking form structure
      if (cfg.mountAfterEl && cfg.mountAfterEl.parentElement) {
        cfg.mountAfterEl.after(statusEl, retryBtn, resultsBox);
      } else {
        inputEl.after(statusEl, retryBtn, resultsBox);
      }
    } else {
      if (cfg.beforeInput) {
        controlsSlot.append(cfg.beforeInput);
      }
      const inputRow = document.createElement("div");
      inputRow.className = "am-ap-input-row";
      inputRow.append(inputEl);
      if (cfg.afterInput) {
        if (Array.isArray(cfg.afterInput)) inputRow.append(...cfg.afterInput);
        else inputRow.append(cfg.afterInput);
      }
      controlsSlot.append(inputRow);
      if (cfg.extraControls) controlsSlot.append(cfg.extraControls);
      root.append(controlsSlot, statusEl, retryBtn, resultsBox);
      if (cfg.container) {
        if (cfg.replaceContainer !== false) cfg.container.replaceChildren(root);
        else cfg.container.append(root);
      }
    }

    let searchSeq = 0;
    let searchTimer = null;
    let activeAbort = null;
    let currentMatches = [];
    let currentQuery = "";

    function activeStoreId() {
      if (typeof cfg.getStoreId === "function") return cfg.getStoreId() || "tesco";
      return typeof env.getStoreId === "function" ? env.getStoreId() || "tesco" : "tesco";
    }

    function activeStoreLabel() {
      if (typeof cfg.getStoreLabel === "function") return cfg.getStoreLabel() || "your shop";
      return typeof env.getStoreLabel === "function" ? env.getStoreLabel() || "your shop" : "your shop";
    }

    function activeRetailers() {
      if (typeof cfg.getRetailers === "function") return cfg.getRetailers();
      return typeof env.getRetailers === "function" ? env.getRetailers() : null;
    }

    function checkIsDuplicate(candidate) {
      if (typeof cfg.isDuplicate === "function") return Boolean(cfg.isDuplicate(candidate));
      if (typeof cfg.getExistingItems === "function" && typeof ProductCatalog !== "undefined" && typeof ProductCatalog.isDuplicateEntry === "function") {
        return ProductCatalog.isDuplicateEntry(candidate, cfg.getExistingItems(), normalizeForCheck);
      }
      return false;
    }

    function clearSearch(statusMessage) {
      clearTimeout(searchTimer);
      searchSeq++;
      if (activeAbort) {
        try { activeAbort.abort(); } catch {}
        activeAbort = null;
      }
      inputEl.value = "";
      currentQuery = "";
      currentMatches = [];
      listEl.replaceChildren();
      customBtn.replaceChildren();
      customBtn.hidden = true;
      showAllBtn.hidden = true;
      showAllResults = false;
      resultsBox.hidden = true;
      retryBtn.hidden = true;
      if (typeof statusMessage === "string") statusEl.textContent = statusMessage;
      else statusEl.textContent = "";
    }

    function updateCustomButton(query) {
      const trimmed = String(query || "").trim();
      if (!trimmed) {
        customBtn.hidden = true;
        customBtn.replaceChildren();
        return false;
      }
      const built = (typeof ProductCatalog !== "undefined" && typeof ProductCatalog.buildCustomAddLabel === "function")
        ? ProductCatalog.buildCustomAddLabel(trimmed, targetLabel)
        : `+ Add “${trimmed}” to ${targetLabel}`;
      const title = String(built || "").replace(/^\+\s*/, "") || `Add “${trimmed}” to ${targetLabel}`;
      const thumbWrap = document.createElement("div");
      thumbWrap.className = "am-ap-thumb own";
      thumbWrap.textContent = "✏️";
      const copy = document.createElement("div");
      copy.className = "am-ap-copy";
      const titleEl = document.createElement("div");
      titleEl.className = "am-ap-name catalog-result-name";
      titleEl.textContent = title;
      const catBadge = document.createElement("span");
      catBadge.className = "am-ap-cat";
      catBadge.textContent = "Your own item";
      const metaText = document.createElement("div");
      metaText.className = "am-ap-meta";
      metaText.textContent = "Can't see the one you want?";
      copy.append(titleEl, catBadge, metaText);
      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "am-ap-plus-btn";
      plusBtn.textContent = "+";
      plusBtn.setAttribute("aria-label", title);
      plusBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleAddCustom(inputEl.value);
      });
      customBtn.replaceChildren(thumbWrap, copy, plusBtn);
      customBtn.setAttribute("aria-label", title);
      customBtn.hidden = false;
      if (customBtn.parentElement !== listEl) listEl.append(customBtn);
      return true;
    }

    function handleAddProduct(product) {
      const name = String(product?.product_name || product?.product_name_en || product?.name || "").trim();
      if (!name) return false;
      if (checkIsDuplicate(product)) {
        const msg = `“${name}” is already in this ${targetLabel}.`;
        statusEl.textContent = msg;
        if (typeof env.toast === "function") env.toast(msg);
        return false;
      }
      if (typeof cfg.onAddProduct === "function") {
        const result = cfg.onAddProduct(product, name, {
          clearSearch,
          statusEl,
          category: product.category || "",
        });
        if (result === false) return false;
      }
      clearSearch(cfg.keepStatusAfterAdd ? statusEl.textContent : "");
      return true;
    }

    function handleAddCustom(rawTyped) {
      const typed = String(rawTyped != null ? rawTyped : inputEl.value || "").trim();
      if (!typed) return false;
      if (checkIsDuplicate(typed)) {
        const bump = () => {
          if (typeof cfg.onAddCustom === "function") cfg.onAddCustom(typed, { clearSearch, statusEl, addAnother: true });
        };
        if (typeof window._amConfirm === "function") {
          window._amConfirm("Already on list — add another?", `“${typed}” is already on your list.`, "Add another", bump);
        } else if (confirm(`Already on list — add another?\n“${typed}” is already on your list.`)) {
          bump();
        }
        return false;
      }
      let result = true;
      if (typeof cfg.onAddCustom === "function") {
        result = cfg.onAddCustom(typed, { clearSearch, statusEl });
      } else if (typeof cfg.onAddProduct === "function") {
        const fallbackAisle = typeof env.assignAisle === "function" ? env.assignAisle(typed, [], "each") : "other";
        result = cfg.onAddProduct({
          code: "",
          product_name: typed,
          categories_tags: [],
          aisleId: fallbackAisle,
          manual: true,
        }, typed, { clearSearch, statusEl, category: env.aisleTitleFor(fallbackAisle) });
      }
      if (result === false) return false;
      clearSearch(cfg.keepStatusAfterAdd ? statusEl.textContent : "");
      return true;
    }

    function renderResults(query, items) {
      const trimmed = String(query || "").trim();
      currentQuery = trimmed;
      if (!trimmed) {
        clearSearch("");
        return;
      }
      const storeLabel = activeStoreLabel();
      const storeMatchFn = typeof env.productStoreMatches === "function" ? env.productStoreMatches : () => false;
      const allItems = Array.isArray(items) ? items : [];
      const collapsed = typeof ProductCatalog !== "undefined" && typeof ProductCatalog.rankCollapsedResults === "function"
        ? ProductCatalog.rankCollapsedResults(allItems, trimmed)
        : allItems;
      const listItems = collapsed;
      currentMatches = listItems;
      cfg._allItems = allItems;
      const visibleItems = showAllResults ? listItems : listItems.slice(0, RESULT_PREVIEW);

      listEl.replaceChildren();
      for (const product of visibleItems) {
        const name = String(product.product_name || product.product_name_en || "").trim();
        if (!name) continue;
        const aisleId = (typeof env.assignAisle === "function" ? env.assignAisle(name, product.categories_tags || [], product.unit || "") : "")
          || product.aisleId
          || "other";
        const category = (
          typeof ProductCatalog !== "undefined" && typeof ProductCatalog.resolveCategoryLabel === "function"
            ? ProductCatalog.resolveCategoryLabel({ ...product, aisleId, category: "" }, { assignAisle: env.assignAisle, aisleTitle: env.aisleTitleFor })
            : (product.category || env.aisleTitleFor(aisleId))
        );
        const dup = checkIsDuplicate({ ...product, product_name: name });

        const row = document.createElement("article");
        row.className = "am-ap-row catalog-result";

        const thumbWrap = document.createElement("div");
        thumbWrap.className = "am-ap-thumb";
        const imageURL = String(product.image_front_small_url || "");
        if (imageURL.startsWith("https://")) {
          const img = document.createElement("img");
          img.src = imageURL;
          img.alt = "";
          img.loading = "lazy";
          img.onerror = () => { thumbWrap.textContent = product._sourceKind === "recipe" ? "🍽️" : "🛒"; };
          thumbWrap.append(img);
        } else {
          thumbWrap.textContent = product._sourceKind === "recipe" ? "🍽️" : product._sourceKind === "usage" ? "↺" : "🛒";
        }

        const copy = document.createElement("div");
        copy.className = "am-ap-copy";
        const titleEl = document.createElement("div");
        titleEl.className = "am-ap-name catalog-result-name";
        titleEl.textContent = name;
        copy.append(titleEl);

        const catBadge = document.createElement("span");
        catBadge.className = "am-ap-cat";
        catBadge.textContent = category || "Other";
        copy.append(catBadge);

        const matchedStore = storeMatchFn(product);
        const rawBrand = String(product.brands || "").trim();
        const showBrand = rawBrand && !/^uk staple$/i.test(rawBrand) && !(matchedStore && rawBrand.toLowerCase() === storeLabel.toLowerCase());
        const extraMeta = [
          matchedStore ? storeLabel : (showBrand ? rawBrand : ""),
          product.quantity || "",
        ].filter(Boolean).join(" · ");
        if (extraMeta) {
          const metaText = document.createElement("div");
          metaText.className = "am-ap-meta catalog-result-meta";
          metaText.textContent = extraMeta;
          copy.append(metaText);
        }

        const plusBtn = document.createElement("button");
        plusBtn.type = "button";
        plusBtn.className = `am-ap-plus-btn${dup ? " is-duplicate" : ""}`;
        plusBtn.textContent = "+";
        plusBtn.setAttribute("aria-label", `Add ${name} (${category})`);
        plusBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          handleAddProduct({ ...product, aisleId, category });
        });

        row.append(thumbWrap, copy, plusBtn);
        listEl.append(row);
      }

      updateCustomButton(trimmed);
      if (listItems.length > RESULT_PREVIEW) {
        showAllBtn.hidden = false;
        showAllBtn.textContent = showAllResults ? "Show fewer" : `Show all (${listItems.length})`;
      } else {
        showAllBtn.hidden = true;
      }
      resultsBox.hidden = false;
      if (listItems.length) {
        statusEl.textContent = `${listItems.length} product${listItems.length === 1 ? "" : "s"}`;
      }

      if (typeof cfg.onAfterRender === "function") {
        try {
          cfg.onAfterRender({ query: trimmed, matches: listItems, listEl, statusEl, resultsBox });
        } catch {}
      }
    }

    async function collectLocal(query) {
      const storeIdForCache = activeStoreId();
      const cacheKeyLocal = `uk4:${storeIdForCache}:${String(query || "").toLowerCase()}`;
      const cacheHit = Boolean(typeof env.readQueryCache === "function" && env.readQueryCache(env.productCacheKey, cacheKeyLocal)?.items?.length);
      const saved = !cacheHit && typeof ProductCatalog !== "undefined" && typeof ProductCatalog.readAll === "function"
        ? await ProductCatalog.readAll().catch(() => [])
        : [];
      const offline = typeof OfflineData !== "undefined" && Array.isArray(OfflineData.fallbackProducts)
        ? OfflineData.fallbackProducts
        : [];
      const priceMap = typeof window !== "undefined" && window.PRICES?.items ? window.PRICES.items : {};
      const prices = typeof ProductCatalog !== "undefined" && typeof ProductCatalog.buildPriceItems === "function"
        ? ProductCatalog.buildPriceItems(priceMap)
        : [];
      const recipes = cfg.includeRecipes ? gatherRecipeItems(query) : [];
      const usage = cfg.includeUsage !== false ? gatherUsageItems(query) : [];

      const storeId = activeStoreId();
      const storeLabel = activeStoreLabel();
      const retailers = activeRetailers();
      if (typeof ProductCatalog !== "undefined" && typeof ProductCatalog.mergeCatalogCandidates === "function") {
        return ProductCatalog.mergeCatalogCandidates(
          { saved, offline, prices, usage, recipes },
          query,
          {
            limit: maxResults,
            storeId,
            retailers,
            storeMatches: env.productStoreMatches,
            assignAisle: env.assignAisle,
            aisleTitle: (id) => env.aisleTitleFor(id, storeId),
          }
        );
      }
      return [];
    }

    async function runSearch(forceRemote = false) {
      const query = inputEl.value.trim();
      const seq = ++searchSeq;
      if (activeAbort) {
        try { activeAbort.abort(); } catch {}
        activeAbort = null;
      }
      retryBtn.hidden = true;
      if (!query) {
        clearSearch("");
        return;
      }

      const storeId = activeStoreId();
      const storeLabel = activeStoreLabel();
      const retailers = activeRetailers();
      const cacheKey = `uk4:${storeId}:${query.toLowerCase()}`;
      const cached = query.length >= 2 && typeof env.readQueryCache === "function"
        ? env.readQueryCache(env.productCacheKey, cacheKey)
        : null;

      // Instant local global-catalogue render so results + custom button appear immediately as the user types
      const localItems = await collectLocal(query);
      if (seq !== searchSeq) return;

      const initialPool = cached?.items?.length
        ? ProductCatalog.mergeCatalogCandidates(
            { remote: cached.items, saved: localItems },
            query,
            {
              limit: maxResults,
              storeId,
              retailers,
              storeMatches: env.productStoreMatches,
              assignAisle: env.assignAisle,
              aisleTitle: (id) => env.aisleTitleFor(id, storeId),
            }
          )
        : localItems;

      renderResults(query, initialPool);

      if (query.length < 2) {
        statusEl.textContent = initialPool.length
          ? `${initialPool.length} ${storeLabel} match${initialPool.length === 1 ? "" : "es"} · keep typing for more products.`
          : `Type more letters to search ${storeLabel}, or add “${query}” directly.`;
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        statusEl.textContent = initialPool.length
          ? `Offline · ${initialPool.length} ${storeLabel} match${initialPool.length === 1 ? "" : "es"} for “${query}”.`
          : `Offline · no ${storeLabel} matches for “${query}”.`;
        if (cfg.showRetry) retryBtn.hidden = false;
        return;
      }

      statusEl.textContent = initialPool.length
        ? `Showing ${initialPool.length} ${storeLabel} match${initialPool.length === 1 ? "" : "es"} · checking live ${storeLabel} catalogue…`
        : `Searching ${storeLabel} catalogue…`;

      const runRemote = async () => {
        if (seq !== searchSeq) return;
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        activeAbort = controller;
        const timeout = setTimeout(() => { if (controller) controller.abort(); }, 10000);
        try {
          let remoteHits = null;
          try {
            const response = await fetch(
              `/off-search?q=${encodeURIComponent(query)}&store=${encodeURIComponent(storeId)}`,
              controller ? { signal: controller.signal } : undefined
            );
            if (response.ok) {
              const body = await response.json();
              if (Array.isArray(body.hits)) {
                remoteHits = body.hits.map(defaultCleanHit).filter((h) => h.product_name);
              }
            }
          } catch (proxyErr) {
            if (proxyErr && proxyErr.name === "AbortError") throw proxyErr;
          }
          if (seq !== searchSeq) return;

          if (!Array.isArray(remoteHits) && typeof env.fetchDirectOffProducts === "function") {
            remoteHits = await env.fetchDirectOffProducts(query, storeId, controller ? controller.signal : undefined);
          }
          if (seq !== searchSeq) return;

          if (Array.isArray(remoteHits) && remoteHits.length) {
            if (typeof ProductCatalog !== "undefined" && typeof ProductCatalog.matchesStoreFilter === "function") {
              remoteHits = remoteHits.filter((h) => ProductCatalog.matchesStoreFilter(h, storeId, retailers));
            }
            if (remoteHits.length) {
              if (typeof env.writeQueryCache === "function") env.writeQueryCache(env.productCacheKey, cacheKey, remoteHits);
              if (typeof ProductCatalog !== "undefined" && typeof ProductCatalog.save === "function") {
                ProductCatalog.save(remoteHits).catch(() => {});
              }
            }
          }

          const merged = ProductCatalog.mergeCatalogCandidates(
            {
              saved: localItems.filter((p) => p.manual),
              remote: Array.isArray(remoteHits) ? remoteHits : (cached?.items || []),
              offline: localItems.filter((p) => !p.manual),
            },
            query,
            {
              limit: maxResults,
              storeId,
              retailers,
              storeMatches: env.productStoreMatches,
              assignAisle: env.assignAisle,
              aisleTitle: (id) => env.aisleTitleFor(id, storeId),
            }
          );

          renderResults(query, merged);
          if (merged.length) {
            const storeTagged = merged.filter((p) => env.productStoreMatches(p)).length;
            statusEl.textContent = storeTagged > 0
              ? `${merged.length} ${storeLabel} product${merged.length === 1 ? "" : "s"} found.`
              : `${merged.length} ${storeLabel} match${merged.length === 1 ? "" : "es"} for “${query}”.`;
          } else {
            statusEl.textContent = `No ${storeLabel} matches for “${query}” — add it directly below.`;
          }
        } catch (err) {
          if (seq !== searchSeq) return;
          if (cfg.showRetry) retryBtn.hidden = false;
          statusEl.textContent = initialPool.length
            ? `Showing ${initialPool.length} ${storeLabel} match${initialPool.length === 1 ? "" : "es"} for “${query}”.`
            : `No saved ${storeLabel} matches for “${query}” — add it directly below.`;
        } finally {
          clearTimeout(timeout);
          if (activeAbort === controller) activeAbort = null;
        }
      };

      if (forceRemote) {
        await runRemote();
      } else {
        searchTimer = setTimeout(runRemote, debounceMs);
      }
    }

    customBtn.addEventListener("click", (e) => {
      e.preventDefault();
      handleAddCustom(inputEl.value);
    });
    customBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleAddCustom(inputEl.value);
      }
    });
    showAllBtn.addEventListener("click", (e) => {
      e.preventDefault();
      showAllResults = !showAllResults;
      renderResults(inputEl.value.trim(), currentMatches);
    });

    inputEl.addEventListener("input", () => {
      clearTimeout(searchTimer);
      runSearch(false);
    });

    if (cfg.openOnFocus) {
      inputEl.addEventListener("focus", () => {
        if (inputEl.value.trim()) runSearch(false);
      });
    }

    if (!cfg.preserveFormSubmit) {
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const trimmed = inputEl.value.trim();
          if (!trimmed) return;
          if (cfg.enterAddsCustom !== false) {
            handleAddCustom(trimmed);
          } else {
            clearTimeout(searchTimer);
            runSearch(true);
          }
        }
      });
    }

    retryBtn.addEventListener("click", () => {
      clearTimeout(searchTimer);
      runSearch(true);
    });

    return {
      root,
      input: inputEl,
      statusEl,
      retryBtn,
      resultsBox,
      listEl,
      customBtn,
      search: (force) => runSearch(Boolean(force)),
      clear: clearSearch,
      addCustom: handleAddCustom,
      addProduct: handleAddProduct,
      getMatches: () => currentMatches.slice(),
      getQuery: () => currentQuery,
      refresh: () => renderResults(inputEl.value.trim(), currentMatches),
    };
  }

  return { mount, setEnvironment, injectStyles };
});
