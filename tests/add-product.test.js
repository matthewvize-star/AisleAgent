const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ProductCatalog = require("../product-catalog.js");
const ShoppingCore = require("../shopping-core.js");
const OfflineData = require("../offline-data.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("ProductCatalog.resolveCategoryLabel maps aisle, custom title, and Open Food Facts tags cleanly", () => {
  const catDairy = ProductCatalog.resolveCategoryLabel(
    { product_name: "Semi-skimmed milk", aisleId: "dairy" },
    { aisleTitle: (id) => (id === "dairy" ? "Cheese, milk & dairy" : "Other") }
  );
  assert.equal(catDairy, "Cheese, milk & dairy");

  const catAssigned = ProductCatalog.resolveCategoryLabel(
    { product_name: "Cheddar block", categories_tags: ["en:cheeses"] },
    { assignAisle: (n, tags) => ShoppingCore.assignAisle(n, tags) }
  );
  assert.equal(catAssigned, "Cheese, milk & dairy");

  const catTag = ProductCatalog.resolveCategoryLabel(
    { product_name: "Artisan miso", aisleId: "other", categories_tags: ["en:fermented-foods"] },
    { aisleTitle: () => "Other" }
  );
  assert.equal(catTag, "Fermented foods");
});

test("ProductCatalog.buildCustomAddLabel formats target-aware CTA and ignores blank text", () => {
  assert.equal(ProductCatalog.buildCustomAddLabel("   ", "list"), "");
  assert.equal(ProductCatalog.buildCustomAddLabel("", "recipe"), "");
  assert.equal(ProductCatalog.buildCustomAddLabel("  Oat barista milk  ", "list"), "+ Add “Oat barista milk” to list");
  assert.equal(ProductCatalog.buildCustomAddLabel("smoked paprika", "recipe"), "+ Add “smoked paprika” to recipe");
  assert.equal(ProductCatalog.buildCustomAddLabel("bin liners", "template"), "+ Add “bin liners” to template");
});

test("ProductCatalog.isDuplicateEntry detects matching names and real barcodes without false positives", () => {
  const existing = [
    { name: "Semi-skimmed milk", productCode: "5000112546415" },
    { name: "Baked Beans" },
    { name: "Bananas", productCode: "offline-1" },
  ];

  // Exact/normalized name duplicate
  assert.equal(ProductCatalog.isDuplicateEntry("semi skimmed milk", existing, ShoppingCore.normalizeName), true);
  assert.equal(ProductCatalog.isDuplicateEntry({ product_name: "baked  beans" }, existing, ShoppingCore.normalizeName), true);

  // Real barcode match even if slightly differently named
  assert.equal(
    ProductCatalog.isDuplicateEntry({ code: "05000112546415", product_name: "Tesco Semi Milk 2L" }, existing, ShoppingCore.normalizeName),
    true
  );

  // Synthetic offline/price codes never cause false duplicate collisions against unrelated products
  assert.equal(
    ProductCatalog.isDuplicateEntry({ code: "offline-1", product_name: "Sourdough Loaf" }, existing, ShoppingCore.normalizeName),
    false
  );

  // Distinct item passes
  assert.equal(ProductCatalog.isDuplicateEntry("Fresh Basil", existing, ShoppingCore.normalizeName), false);
});

test("ProductCatalog.mergeCatalogCandidates searches across sources and attaches resolved category labels", () => {
  const results = ProductCatalog.mergeCatalogCandidates(
    {
      offline: OfflineData.fallbackProducts,
      saved: [ProductCatalog.manualProduct("Local Honey", "breakfast")],
      recipes: [{ code: "recipe:oats", product_name: "Rolled porridge oats", aisleId: "hotdrinks" }],
    },
    "oat",
    {
      limit: 12,
      assignAisle: (n, tags, u) => ShoppingCore.assignAisle(n, tags, u),
      aisleTitle: (id) => ({ hotdrinks: "Cereal, tea & coffee", dairy: "Cheese, milk & dairy", bakery: "Bakery, bread & cakes", other: "Other" }[id] || "Other"),
    }
  );
  assert.ok(results.length >= 1);
  assert.ok(results.every((r) => typeof r.category === "string" && r.category.length > 0));
  assert.ok(results.some((r) => r.product_name.toLowerCase().includes("oat")));
});

test("Shared Add Product widget is bundled, mounted across every add-item surface, and free of WebView syntax hazards", () => {
  const widgetSrc = read("assets/add-product.js");
  const html = read("index.html");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");
  const sw = read("sw.js");
  const buildGradle = read("shopguide-android/app/build.gradle");

  // Bundled in HTML, SW, and covered by Android assets/** wildcard
  assert.match(html, /<script src="assets\/add-product\.js"><\/script>/);
  assert.match(sw, /"\.\/assets\/add-product\.js"/);
  assert.ok(buildGradle.includes("'assets/**'"));

  // Component contract checks: category pill, + button, always-visible custom CTA, blank & duplicate guards, zero nested <form>
  assert.ok(widgetSrc.includes("am-ap-cat"));
  assert.ok(widgetSrc.includes("am-ap-plus-btn"));
  assert.ok(widgetSrc.includes("am-ap-custom-btn"));
  assert.ok(widgetSrc.includes("buildCustomAddLabel") || (widgetSrc.includes("Add '") && widgetSrc.includes("anyway")));
  assert.ok(widgetSrc.includes("Show all"));
  assert.ok(widgetSrc.includes("isDuplicateEntry"));
  assert.ok(widgetSrc.includes("clearSearch("));
  assert.equal(/createElement\(\s*["']form["']/.test(widgetSrc), false, "AisleAddProduct must not create <form> tags");

  // Every add-product surface uses AisleAddProduct.mount
  assert.ok(cjs.includes("window.AisleAddProduct.mount"));
  assert.ok(cjs.includes('targetLabel:"list"'));
  assert.ok(cjs.includes('targetLabel: "recipe"'));

  const featureMounts = features.match(/window\.AisleAddProduct\?\.mount\?\./g) || [];
  assert.ok(featureMounts.length >= 5, `Expected at least 5 AisleAddProduct.mount calls in aislemate-features.js, found ${featureMounts.length}`);
  assert.ok(features.includes('targetLabel: "template"'));
  assert.ok(features.includes('targetLabel: "recipe"'));
  assert.ok(features.includes('variantClass: "am-ap--bottom"'));
  assert.ok(features.includes("inputEl: manualNameIn"));

  // Android WebView safety checks
  assert.equal(/\.at\(\s*-?\d+\s*\)/.test(widgetSrc), false);
  assert.equal(/(\|\||&&|\?\?)=[^=]/.test(widgetSrc), false);
});

test("ProductCatalog strictly filters products by the selected list shop and excludes competing supermarkets", () => {
  const retailers = {
    tesco: { name: "Tesco", tags: ["tesco"] },
    sainsburys: { name: "Sainsbury’s", tags: ["sainsbury-s", "sainsburys", "sainsbury"] },
    asda: { name: "Asda", tags: ["asda"] },
  };
  const mixedProducts = [
    { code: "111", product_name: "Tesco Semi-Skimmed Milk", brands: "Tesco", stores_tags: ["tesco"] },
    { code: "222", product_name: "By Sainsbury's Semi-Skimmed Milk", brands: "Sainsbury's", stores_tags: ["sainsbury-s"] },
    { code: "333", product_name: "Sainsbury's Cheddar", brands: "Sainsbury's", stores_tags: ["tesco", "sainsbury-s"] },
    { code: "444", product_name: "Asda British Milk", brands: "Asda", stores_tags: ["asda"] },
    { code: "555", product_name: "Generic Milk Without Store Tag", brands: "Some Dairy", stores_tags: [] },
    { code: "666", product_name: "Alpro Oat Barista Milk", brands: "Alpro", stores_tags: ["tesco", "sainsbury-s"] },
  ];

  // Tesco list: shows Tesco + Tesco-stocked Alpro + UK staples; never Sainsbury's, Asda, or untagged items
  const tescoResults = ProductCatalog.mergeCatalogCandidates(
    {
      remote: mixedProducts,
      offline: OfflineData.fallbackProducts,
      prices: ProductCatalog.buildPriceItems({ "semi-skimmed milk": { price: 1.45, count: 3 } }),
    },
    "milk",
    { storeId: "tesco", retailers, limit: 20 }
  );
  const tescoCodes = tescoResults.map((p) => p.code);
  assert.ok(tescoCodes.includes("111"));
  assert.ok(tescoCodes.includes("666"));
  assert.equal(tescoCodes.includes("222"), false, "Sainsbury's product must not appear in Tesco search");
  assert.equal(tescoCodes.includes("333"), false, "Sainsbury's own-brand must be excluded even with stray tesco tag");
  assert.equal(tescoCodes.includes("444"), false, "Asda product must not appear in Tesco search");
  assert.equal(tescoCodes.includes("555"), false, "Untagged remote item must not appear when a specific supermarket is selected");
  // Same-name bare price guide collapses cleanly into the offline Semi-skimmed milk staple
  assert.equal(tescoResults.filter((p) => ProductCatalog.normalize(p.product_name) === "semi skimmed milk").length, 1);

  // Sainsbury's list: shows Sainsbury's + Alpro, excludes Tesco & Asda
  const sainsburysResults = ProductCatalog.mergeCatalogCandidates(
    { remote: mixedProducts, offline: OfflineData.fallbackProducts },
    "milk",
    { storeId: "sainsburys", retailers, limit: 20 }
  );
  const sainsCodes = sainsburysResults.map((p) => p.code);
  assert.ok(sainsCodes.includes("222"));
  assert.ok(sainsCodes.includes("666"));
  assert.equal(sainsCodes.includes("111"), false, "Tesco product must not appear in Sainsbury's search");
  assert.equal(sainsCodes.includes("444"), false);

  // Custom shop excludes major supermarket own-brands while allowing generic/local items
  assert.equal(ProductCatalog.matchesStoreFilter({ code: "111", product_name: "Tesco Milk", brands: "Tesco", stores_tags: ["tesco"] }, "custom-farm-1234", retailers), false);
  assert.equal(ProductCatalog.matchesStoreFilter({ code: "777", product_name: "Farmhouse Raw Honey", brands: "Local Apiary", stores_tags: [] }, "custom-farm-1234", retailers), true);
});

test("searching Bread yields one merged Bread card and ranks whole-word matches above prefix-only hits", () => {
  const retailers = {
    tesco: { name: "Tesco", tags: ["tesco"] },
  };
  const results = ProductCatalog.mergeCatalogCandidates(
    {
      offline: OfflineData.fallbackProducts,
      prices: ProductCatalog.buildPriceItems({ bread: { price: 1.39, count: 57 } }),
      usage: [{ code: "usage:bread", product_name: "Bread", brands: "Your usuals", quantity: "", _sourceKind: "usage" }],
      remote: [
        { code: "8001", product_name: "Bread", brands: "Tesco", quantity: "", stores_tags: ["tesco"], image_front_small_url: "https://images.example/bread.jpg" },
        { code: "8002", product_name: "Garlic Bread", brands: "Tesco", quantity: "260g", stores_tags: ["tesco"] },
        { code: "8003", product_name: "Breaded Chicken Nuggets", brands: "Tesco", quantity: "400g", stores_tags: ["tesco"] },
      ],
    },
    "Bread",
    {
      storeId: "tesco",
      retailers,
      assignAisle: (n, tags, u) => ShoppingCore.assignAisle(n, tags, u),
      aisleTitle: (id) => (id === "bakery" ? "Bakery, bread & cakes" : id || "Other"),
    }
  );

  const breadCards = results.filter((p) => ProductCatalog.normalize(p.product_name) === "bread");
  assert.equal(breadCards.length, 1, "Bread should collapse to a single card");
  assert.equal(breadCards[0].brands, "Your usuals");
  assert.equal(breadCards[0].quantity, "800g");
  assert.equal(String(breadCards[0].image_front_small_url || "").startsWith("https://"), true);
  assert.equal(breadCards[0]._estPrice, 1.39);

  const names = results.map((p) => ProductCatalog.normalize(p.product_name));
  const breadAt = names.indexOf("bread");
  const wholemealAt = names.indexOf("wholemeal bread");
  const garlicAt = names.indexOf("garlic bread");
  const nuggetsAt = names.indexOf("breaded chicken nuggets");
  assert.equal(breadAt, 0, "Your usuals exact Bread match should rank first");
  assert.ok(wholemealAt > breadAt);
  assert.ok(garlicAt > breadAt);
  assert.ok(nuggetsAt > wholemealAt, "Wholemeal Bread should rank above Breaded Chicken Nuggets");
  assert.ok(nuggetsAt > garlicAt, "Garlic Bread should rank above Breaded Chicken Nuggets");
});

test("Server search/price endpoints and signed-out copy preserve strict shop filtering and local-save wording", () => {
  const serverSrc = read("server.js");
  const syncSrc = read("household-sync.js");
  const privacySrc = read("privacy-policy.html");
  const termsSrc = read("terms-of-service.html");

  assert.ok(serverSrc.includes("serverMatchesStoreFilter"));
  assert.ok(serverSrc.includes("mentionsCompetingRetailerServer"));
  assert.equal(serverSrc.includes('fetchOffSearchQuery(`${terms} countries:"en:united-kingdom" stores:"${offStore}"`, 35)'), true);

  for (const src of [syncSrc, privacySrc, termsSrc]) {
    assert.equal(/nothing is saved/i.test(src), false, "Should not claim nothing is saved when signed out");
    assert.equal(/\bNot saved\b/i.test(src), false, "Should not display harsh 'Not saved' badge/label");
  }
  assert.ok(syncSrc.includes("Local mode"));
  assert.ok(syncSrc.includes("Local only"));
});

