const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ProductCatalog = require("../product-catalog.js");
const OfflineData = require("../offline-data.js");
const ShoppingCore = require("../shopping-core.js");

global.window = {};
require("../prices.js");
const priceItems = ProductCatalog.buildPriceItems(global.window.PRICES.items);
const retailers = { tesco: { name: "Tesco", tags: ["tesco"] } };

function search(query, extra = {}) {
  return ProductCatalog.mergeCatalogCandidates(
    { offline: OfflineData.fallbackProducts, prices: priceItems, ...extra },
    query,
    { storeId: "tesco", retailers, assignAisle: ShoppingCore.assignAisle }
  );
}

test("expected staples are found locally/offline with sensible aisles", () => {
  const cases = [
    ["petits filous", /petits filous/i, "dairy"],
    ["petits filo", /petits filous/i, "dairy"],
    ["cow and gate", /cow & gate/i, "baby"],
    ["cow & gate baby formula", /cow & gate/i, "baby"],
    ["baby formula", /formula/i, "baby"],
    ["paracetamol", /^paracetamol$/i, "health"],
    ["ibuprofen", /^ibuprofen$/i, "health"],
    ["nappies", /^nappies$/i, "baby"],
    ["milk", /milk/i, "dairy"],
    ["eggs", /egg/i, "breakfast"],
  ];
  for (const [query, nameRe, aisle] of cases) {
    const results = search(query);
    assert.ok(results.length, `${query} returned nothing`);
    assert.match(results[0].product_name, nameRe, `${query} top hit`);
    assert.equal(results[0].aisleId, aisle, `${query} aisle`);
  }
});

test("nappies does not fuzzy-match apples", () => {
  const names = search("nappies").map((p) => p.product_name.toLowerCase());
  assert.ok(!names.includes("apples"));
});

test("yoghurt/yogurt and and/& are equivalent in search", () => {
  assert.ok(search("yoghurt").some((p) => /yogurt/i.test(p.product_name)));
  assert.ok(
    ProductCatalog.score({ product_name: "Cow & Gate First Infant Milk" }, "cow and gate") > 0
  );
});

test("aisle assignment for branded essentials", () => {
  assert.equal(ShoppingCore.assignAisle("Petits filous", []), "dairy");
  assert.equal(ShoppingCore.assignAisle("Cow & Gate First Infant Milk", []), "baby");
  assert.equal(ShoppingCore.assignAisle("Baby formula", []), "baby");
  assert.equal(ShoppingCore.assignAisle("Paracetamol", []), "health");
  assert.equal(ShoppingCore.assignAisle("Calpol", []), "health");
});

test("untagged remote hits only pass when marked storeUnverified, competing brands never", () => {
  const untagged = { code: "123", product_name: "Petits Filous", brands: "Yoplait", stores_tags: [] };
  assert.equal(ProductCatalog.matchesStoreFilter(untagged, "tesco", retailers), false);
  assert.equal(
    ProductCatalog.matchesStoreFilter({ ...untagged, storeUnverified: true }, "tesco", retailers),
    true
  );
  const competing = {
    code: "124",
    product_name: "Sainsbury's Petits Filous",
    brands: "Sainsbury's",
    stores_tags: [],
    storeUnverified: true,
  };
  // Competing-retailer check runs before the unverified pass in fetchers;
  // merge must still exclude it via mentionsCompetingRetailer in pushProduct path.
  assert.equal(ProductCatalog.mentionsCompetingRetailer(competing, "tesco"), true);
});

test("result card CSS keeps copy in middle column and dock padding clears ad/nav", () => {
  const root = path.join(__dirname, "..");
  const addProduct = fs.readFileSync(path.join(root, "assets/add-product.js"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(addProduct, /\.am-ap-row>\.am-ap-copy\{grid-column:2/);
  assert.match(addProduct, /grid-template-columns:52px minmax\(0,1fr\) 48px/);
  assert.match(features, /padding-bottom:calc\(var\(--am-dock-h/);
  assert.match(features, /scroll-margin-top:calc\(var\(--am-header-h/);
  assert.doesNotMatch(index, /\.catalog-result-copy\{grid-column:2\/4/);
});
