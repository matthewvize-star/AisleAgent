const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ProductCatalog = require("../product-catalog.js");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("owner's 30 Dec 2026 scans are in catalogue, deduped, cleaned, correct aisles", () => {
  const scanned = ProductCatalog.SCANNED_PRODUCTS;
  assert.equal(scanned.length, 18);
  assert.equal(new Set(scanned.map((p) => p.code)).size, 18);
  const byCode = Object.fromEntries(scanned.map((p) => [p.code, p]));
  assert.equal(byCode["5449000240248"].product_name, "Coca-Cola Cherry Zero");
  assert.equal(byCode["5449000240248"].aisleId, "drinks");
  assert.equal(byCode["5900852035500"].aisleId, "baby");
  assert.equal(byCode["5059697707209"].aisleId, "frozen");
  assert.equal(byCode["3329770051539"].aisleId, "dairy");
  assert.match(byCode["3329770051539"].product_name, /Petits Filous/);
  assert.equal(byCode["5057624360664"].product_name, "Richmond Sausages");
  assert.equal(byCode["5057624360664"].aisleId, "meat");
  assert.equal(byCode["5059697254581"].product_name, "Tesco Pineapple Slices in Juice");
  assert.equal(byCode["5059697254581"].aisleId, "cupboard");
  assert.equal(byCode["5018374888341"].aisleId, "breakfast");
  assert.equal(byCode["5057008025165"].product_name, "Golden Vegetable Rice");
  // short / variable-weight codes kept verbatim and flagged
  for (const code of ["03314500", "03232545", "220634013164"]) {
    assert.ok(byCode[code], code);
    assert.equal(byCode[code].shortCode, true);
  }
});

test("scanned items searchable by name, brand and barcode offline", () => {
  const search = (q) => ProductCatalog.mergeCatalogCandidates({}, q, { storeId: "tesco" });
  assert.equal(search("richmond sausages")[0].code, "5057624360664");
  assert.equal(search("5057624360664")[0].product_name, "Richmond Sausages");
  assert.equal(search("coca cola cherry")[0].code, "5449000240248");
  assert.equal(search("heinz beans")[0].code, "5000157024671");
  assert.equal(ProductCatalog.findByCode("03314500").product_name, "Sweet Potatoes");
  assert.equal(ProductCatalog.findByCode("3314500").product_name, "Sweet Potatoes");
  assert.equal(ProductCatalog.findByCode("9999999999999"), null);
});

test("scan queue payload includes aisle and store, sanitised, no PII", () => {
  const sync = read("household-sync.js");
  assert.match(sync, /const aisle=sanitiseScanField\(input&&input\.aisle, 40\)/);
  assert.match(sync, /\.\.\.\(aisle\?\{aisle\}:\{\}\), \.\.\.\(store\?\{store\}:\{\}\)/);
  assert.match(sync, /\.\.\.\(includeAisleStore&&d\.aisle\?\{aisle:d\.aisle\}:\{\}\)/);
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  assert.match(features, /aisle:aisleId\|\|found\?\.aisleId/);
  assert.match(live, /aisle: aisleId \|\| prod\?\.aisleId/);
});

test("firestore rules allow optional aisle/store, old clients still valid", () => {
  const rules = read("firestore.rules");
  const helper = rules.slice(rules.indexOf("function isValidAnonymousScan"), rules.indexOf("match /scans/{scanId}"));
  const block = rules.slice(rules.indexOf("match /scans/{scanId}"), rules.indexOf("match /shop_totals"));
  assert.match(helper, /hasAll\(\['barcode', 'productName', 'brand', 'category', 'scannedAt'\]\)/);
  assert.match(helper, /hasOnly\(\['barcode', 'productName', 'brand', 'category', 'aisle', 'store', 'scannedAt'\]\)/);
  assert.match(helper, /!\('aisle' in data\)/);
  assert.match(helper, /data\.aisle\.size\(\) <= 40/);
  assert.match(block, /allow create: if isVerified\(\) && isValidId\(scanId\) && isValidAnonymousScan\(incoming\(\)\);/);
  assert.match(block, /allow get, list, update, delete: if false;/);
  assert.doesNotMatch(helper + block, /uid|email|device|household|location|price/);
  assert.match(read("privacy-policy.html"), /category, aisle, supermarket chain, and timestamp/);
});
