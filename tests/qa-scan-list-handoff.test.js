const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ShoppingCore = require("../shopping-core.js");
const ProductCatalog = require("../product-catalog.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const HEINZ = "H J Heinz Foods UK Ltd Beanz in a rich tomato sauce";

test("exact barcode names never self-swap and confidently tick", () => {
  const res = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: HEINZ,
    brand: "H J Heinz Foods UK Ltd",
    items: [{ name: HEINZ, qty: 1, done: false }],
  });
  assert.equal(res.status, "confident");
  assert.equal(res.match.name, HEINZ);
  assert.equal(res.match.score, 1);
  assert.equal(ShoppingCore.barcodeNamesEqual(HEINZ, HEINZ, "H J Heinz Foods UK Ltd"), true);
});

test("Heinz Beanz confidently matches generic Baked beans", () => {
  const res = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: HEINZ,
    brand: "H J Heinz Foods UK Ltd",
    items: [{ name: "Baked beans", qty: 1, done: false }],
  });
  assert.equal(res.status, "confident");
  assert.equal(res.match.name, "Baked beans");
  assert.ok(res.match.score >= 0.88);
  assert.equal(ShoppingCore.isGenericStapleBarcodeMatch(HEINZ, "Baked beans", "H J Heinz Foods UK Ltd"), true);
});

test("Tesco Semi skimmed milk confidently matches generic Milk", () => {
  const res = ShoppingCore.matchBarcodeToList({
    code: "5031021174611",
    name: "Tesco Semi skimmed milk",
    brand: "Tesco",
    items: [{ name: "Milk", qty: 1, done: false }],
  });
  assert.equal(res.status, "confident");
  assert.equal(res.match.name, "Milk");
  assert.ok(res.match.score >= 0.88);
});

test("ambiguous bean lists still open the picker and genuine variants can still swap", () => {
  const picker = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: "Beanz in a rich tomato sauce",
    brand: "H J Heinz Foods UK Ltd",
    items: [
      { name: "Beans", qty: 1, done: false },
      { name: "Heinz beans", qty: 1, done: false },
    ],
  });
  assert.equal(picker.status, "ambiguous");
  assert.ok(picker.candidates.length >= 2);

  const beansOnly = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: "Beanz in a rich tomato sauce",
    brand: "H J Heinz Foods UK Ltd",
    items: [{ name: "Beans", qty: 1, done: false }],
  });
  assert.equal(beansOnly.status, "ambiguous");
  assert.ok(beansOnly.candidates[0].score >= 0.62);

  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  assert.ok(features.includes("barcodeNamesEqual"));
  assert.ok(features.includes("isGenericStapleBarcodeMatch"));
  assert.ok(live.includes("sameName"));
  assert.ok(live.includes("stapleTick"));
  assert.ok(live.includes("Have you got all"));
});

test("qty > 1 exact scans still keep the Have you got all N? prompt", () => {
  const live = read("live-scan.js");
  const features = read("aislemate-features.js");
  assert.ok(live.includes("`Have you got all ${entry.it.qty}?`"));
  assert.match(features, /if \(\(entry\.it\.qty \|\| 1\) > 1\)/);
});

test("finishing a shop after an off-list Add & tick off reaches Before the tills", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  assert.ok(live.includes("Add & tick off"));
  assert.ok(features.includes("if (aisleIndex > list.sections.length) aisleIndex = list.sections.length;"));
  assert.ok(features.includes("if (itemCountNow > 0 && remainingCount === 0 && aisleIndex < secs.length)"));
  assert.ok(features.includes('secTitle.textContent = "Before the tills"'));
  assert.ok(features.includes("Ready to cook"));
  assert.ok(features.includes("function renderReadyToCookStrip"));
});

test("List and Search quantity steppers are at least 36x36", () => {
  const features = read("aislemate-features.js");
  assert.match(features, /#app \.am-lr-stepper button\{[^}]*min-width:36px!important;min-height:36px!important/);
  assert.equal(/max-width:360px[\s\S]{0,180}am-lr-stepper button\{[^}]*min-width:27px/.test(features), false);
});

test("Global product search no longer exposes a Qty input and defaults adds to 1", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");
  assert.equal(html.includes('id="productQty"'), false);
  assert.equal(html.includes("catalog-quantity"), false);
  assert.ok(cjs.includes("function browseAddQty()"));
  assert.ok(cjs.includes("productQty?.value"));
  assert.ok(features.includes("qtyBox.remove()"));
  assert.ok(cjs.includes("browseAddQty()"));
});

test("List tab uses one unified Add bar, capped search results, swipe usuals, and a compact filter toggle", () => {
  const features = read("aislemate-features.js");
  const widget = read("assets/add-product.js");
  assert.ok(features.includes("am-unified-add"));
  assert.ok(features.includes("quickToolbar"));
  assert.ok(features.includes("More details"));
  assert.ok(features.includes("overflow-x:auto"));
  assert.ok(features.includes("flex-wrap:nowrap"));
  assert.ok(features.includes("am-filter-search-btn"));
  assert.ok(features.includes("@media(max-width:380px){#app .am-filter-seg>button.am-seg-btn{padding:0 .42rem!important;font-size:.76rem!important}#app button.am-aisles-btn{padding:0 .5rem!important;font-size:.74rem!important}}"));
  assert.ok(features.includes("searchWrap.hidden = true"));
  assert.ok(widget.includes("resultsBox.append(listEl, showAllBtn)"));
  assert.ok(widget.includes("listEl.append(customBtn)"));
  assert.ok(widget.includes("previewCount) || 3"));
  assert.ok(widget.includes("Show all"));
  assert.equal(widget.includes("max-height:min(22rem,52vh)"), false);
  assert.ok(features.includes("am-unified-add-panel"));
  assert.ok(widget.includes("Your own item"));
  assert.ok(widget.includes("Can't see the one you want?"));
  assert.ok(widget.includes("✏️"));
  assert.ok(widget.includes("am-ap-custom-btn"));
  assert.ok(widget.includes("buildCustomAddLabel"));
});

test("product search aisle pills follow ShoppingCore, including eggs", () => {
  const widget = read("assets/add-product.js");
  const cjs = read("c.js");
  assert.ok(widget.includes("env.assignAisle(name, product.categories_tags"));
  assert.ok(cjs.includes("ShoppingCore.assignAisle(name,tags,unit)"));
  assert.ok(cjs.includes("window._amAisleTitleFor"));

  for (const name of ["Rich Yolk Eggs", "Free range eggs", "British Eggs", "Eggs"]) {
    assert.equal(ShoppingCore.assignAisle(name), "breakfast", name);
    const label = ProductCatalog.resolveCategoryLabel(
      { product_name: name },
      {
        assignAisle: (n, tags, u) => ShoppingCore.assignAisle(n, tags, u),
        aisleTitle: (id) => (id === "breakfast" ? "Jam, sugar, baking & eggs" : id),
      }
    );
    assert.equal(label, "Jam, sugar, baking & eggs", name);
  }
});

test("substitutionCandidate refuses exact self-matches and staple ticks", () => {
  const features = read("aislemate-features.js");
  const start = features.indexOf("function substitutionCandidate(");
  const end = features.indexOf("function applySubstitution(", start);
  const context = { ShoppingCore };
  vm.createContext(context);
  vm.runInContext(`${features.slice(start, end)}\nthis.substitutionCandidate = substitutionCandidate;`, context);
  assert.equal(context.substitutionCandidate({
    status: "ambiguous",
    candidates: [{ name: HEINZ, score: 0.64, done: false, it: { name: HEINZ } }],
  }, { name: HEINZ, brand: "H J Heinz Foods UK Ltd" }), null);
  assert.equal(context.substitutionCandidate({
    status: "ambiguous",
    candidates: [{ name: "Milk", score: 0.82, done: false, it: { name: "Milk" } }],
  }, { name: "Tesco Semi skimmed milk", brand: "Tesco" }), null);
  const beans = context.substitutionCandidate({
    status: "ambiguous",
    candidates: [{ name: "Beans", score: 0.82, done: false, it: { name: "Beans" } }],
  }, { name: "Beanz in a rich tomato sauce", brand: "H J Heinz Foods UK Ltd" });
  assert.equal(beans.name, "Beans");
});
