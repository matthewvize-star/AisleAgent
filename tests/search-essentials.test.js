const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ProductCatalog = require("../product-catalog.js");
const OfflineData = require("../offline-data.js");

const root = path.resolve(__dirname, "..");

test("Cow & Gate and formula rows carry realistic estimate prices in offline staples", () => {
  const byName = new Map(OfflineData.fallbackProducts.map((p) => [p.product_name, p]));
  assert.equal(byName.get("Cow & Gate First Infant Milk")?._estPrice, 11);
  assert.equal(byName.get("Cow & Gate First Infant Milk")?.quantity, "Medium");
  assert.equal(byName.get("Cow & Gate baby formula")?._estPrice, 13.7);
  assert.equal(byName.get("Cow & Gate baby formula")?.quantity, "Large");
  assert.equal(byName.get("Aptamil First Infant Milk")?._estPrice, 13.5);
  assert.equal(byName.get("SMA First Infant Milk")?._estPrice, 11);
  assert.equal(byName.get("Baby formula")?._estPrice, 12);
  assert.equal(byName.get("Follow-on milk")?._estPrice, 12);
  assert.equal(byName.get("Tea bags")?.quantity, "80 pack");
});

test("Barcode 5900852035500 seed and formula estimator guard never fall back to £1.65 or £3", () => {
  const src = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  assert.ok(src.includes('"5900852035500"'));
  assert.ok(src.includes("_estPrice: 11"));
  assert.ok(src.includes("FORMULA_RE"));
  // Verify formula estimator logic directly
  const m = src.match(/const FORMULA_RE = (\/.*?\/i);/);
  assert.ok(m, "Expected FORMULA_RE");
  const FORMULA_RE = new Function(`return ${m[1]}`)();
  assert.equal(FORMULA_RE.test("Cow & Gate First Infant Milk"), true);
  assert.equal(FORMULA_RE.test("Cow and Gate baby formula"), true);
  assert.equal(FORMULA_RE.test("Aptamil First Infant Milk"), true);
  assert.equal(FORMULA_RE.test("SMA First Infant Milk"), true);
  assert.equal(FORMULA_RE.test("Semi-skimmed milk"), false);
});

test("3-letter typo search finds Tea bags at Sainsbury's while blocking nappies -> apples", () => {
  for (const q of ["Tes bags", "tae bags", "tee bags"]) {
    const res = ProductCatalog.mergeCatalogCandidates(
      { offline: OfflineData.fallbackProducts },
      q,
      { storeId: "sainsburys" }
    );
    assert.ok(res.length > 0, `Expected match for "${q}"`);
    assert.equal(res[0].product_name, "Tea bags", `Expected Tea bags top for "${q}", got ${res[0].product_name}`);
  }
  const coffee = ProductCatalog.mergeCatalogCandidates(
    { offline: OfflineData.fallbackProducts },
    "cofee",
    { storeId: "sainsburys" }
  );
  assert.ok(coffee.some((p) => /coffee/i.test(p.product_name)), "Expected coffee match for 'cofee'");

  const nappiesPool = [
    ...OfflineData.fallbackProducts,
    { code: "n1", product_name: "Nappies", brands: "UK staple", categories_tags: ["en:baby"], stores_tags: [], offlineExample: true },
  ];
  const nappiesRes = ProductCatalog.mergeCatalogCandidates(
    { offline: nappiesPool },
    "nappies",
    { storeId: "tesco" }
  );
  assert.equal(nappiesRes[0].product_name, "Nappies");
  assert.equal(nappiesRes.some((p) => p.product_name === "Apples"), false, "Apples must never match 'nappies'");
});

test("collapseSearchResults preserves _estPrice from duplicate hit", () => {
  const merged = ProductCatalog.collapseSearchResults([
    { code: "offline-1", product_name: "Cow & Gate First Infant Milk", aisleId: "baby" },
    { code: "offline-2", product_name: "Cow & Gate First Infant Milk", aisleId: "baby", _estPrice: 11 },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]._estPrice, 11);
});
