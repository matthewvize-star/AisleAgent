const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

test("reorderAisles moves aisles cleanly without mutating the source array", () => {
  const original = [
    { id: "fruit", title: "Fruit & veg" },
    { id: "bakery", title: "Bakery" },
    { id: "dairy", title: "Dairy" },
    { id: "frozen", title: "Frozen" },
  ];
  const down = core.reorderAisles(original, 0, 2);
  assert.deepEqual(down.map((a) => a.id), ["bakery", "dairy", "fruit", "frozen"]);
  assert.deepEqual(original.map((a) => a.id), ["fruit", "bakery", "dairy", "frozen"]);

  const up = core.reorderAisles(original, 3, 1);
  assert.deepEqual(up.map((a) => a.id), ["fruit", "frozen", "bakery", "dairy"]);

  const clamped = core.reorderAisles(original, 0, 99);
  assert.deepEqual(clamped.map((a) => a.id), ["bakery", "dairy", "frozen", "fruit"]);

  const same = core.reorderAisles(original, 2, 2);
  assert.deepEqual(same.map((a) => a.id), original.map((a) => a.id));
});

test("normalizeForBarcodeMatch strips brands, pack sizes, punctuation, plurals and ignores word order", () => {
  const prod = core.normalizeForBarcodeMatch("Tesco British Semi-Skimmed Milk 2.272L (4 Pints)", "Tesco");
  const item = core.normalizeForBarcodeMatch("Milk semi skimmed");
  assert.equal(prod.sortedKey, item.sortedKey);

  const beansProd = core.normalizeForBarcodeMatch("Heinz Baked Beanz 4 x 415g Multipack", "Heinz");
  const beansItem = core.normalizeForBarcodeMatch("baked bean");
  assert.equal(beansProd.sortedKey, beansItem.sortedKey);

  const chickenProd = core.normalizeForBarcodeMatch("Aldi Chicken Breasts 650g");
  const chickenItem = core.normalizeForBarcodeMatch("breast chicken");
  assert.equal(chickenProd.sortedKey, chickenItem.sortedKey);

  const eggsProd = core.normalizeForBarcodeMatch("Free-Range Eggs 6 Pack");
  const eggsItem = core.normalizeForBarcodeMatch("eggs free range");
  assert.equal(eggsProd.sortedKey, eggsItem.sortedKey);

  const yogProd = core.normalizeForBarcodeMatch("Greek Yoghurt 500 g");
  const yogItem = core.normalizeForBarcodeMatch("yogurt greek");
  assert.equal(yogProd.sortedKey, yogItem.sortedKey);
});

test("matchBarcodeToList handles confident single match, remembered links, ambiguous choices, already-done, and no-match", () => {
  const items = [
    { key: "dairy::milk", name: "Semi-skimmed milk", qty: 1, aisleId: "dairy", done: false },
    { key: "dairy::butter", name: "Butter", qty: 1, aisleId: "dairy", done: false },
    { key: "fruit::tomatoes", name: "Tomatoes", qty: 1, aisleId: "fruit", done: false },
    { key: "cupboard::chopped tomatoes", name: "Chopped tomatoes", qty: 2, aisleId: "cupboard", done: false },
    { key: "bakery::bread", name: "Wholemeal bread", qty: 1, aisleId: "bakery", done: true },
  ];

  // Confident single fuzzy match ignoring brand, pack size and hyphenation
  const milkHit = core.matchBarcodeToList({
    code: "5000128000111",
    name: "Tesco British Semi Skimmed Milk 4 Pint",
    brand: "Tesco",
    items,
  });
  assert.equal(milkHit.status, "confident");
  assert.equal(milkHit.match.key, "dairy::milk");
  assert.equal(milkHit.alreadyDone, false);

  // Remembered barcode -> item link resolves even when brand/name wording differs
  const rememberedHit = core.matchBarcodeToList({
    code: "5740900801111",
    name: "Lurpak Slightly Salted Spreadable 500g",
    brand: "Lurpak",
    items,
    barcodeLinks: { "5740900801111": "butter" },
  });
  assert.equal(rememberedHit.status, "confident");
  assert.equal(rememberedHit.match.key, "dairy::butter");
  assert.equal(rememberedHit.match.via, "remembered-link");

  // Exact chopped-tomato scan ticks the chopped tin even when fresh tomatoes are also listed
  const chopped = core.matchBarcodeToList({
    code: "5000157000222",
    name: "Napolina Chopped Tomatoes 400g",
    brand: "Napolina",
    items,
  });
  assert.equal(chopped.status, "confident");
  assert.equal(chopped.match.key, "cupboard::chopped tomatoes");

  // Two similar bean entries still ask the user to choose instead of guessing
  const ambig = core.matchBarcodeToList({
    code: "5000157000223",
    name: "Beanz in a rich tomato sauce",
    brand: "Heinz",
    items: [
      { key: "cupboard::beans", name: "Beans", qty: 1, done: false },
      { key: "cupboard::heinz beans", name: "Heinz beans", qty: 1, done: false },
    ],
  });
  assert.equal(ambig.status, "ambiguous");
  assert.ok(ambig.candidates.length >= 2);

  // Already ticked confident match
  const doneHit = core.matchBarcodeToList({
    code: "5010044000333",
    name: "Warburtons Wholemeal Bread 800g",
    brand: "Warburtons",
    items,
  });
  assert.equal(doneHit.status, "confident");
  assert.equal(doneHit.alreadyDone, true);
  assert.equal(doneHit.match.key, "bakery::bread");

  // No match -> must NOT create anything automatically
  const miss = core.matchBarcodeToList({
    code: "5010029000999",
    name: "Weetabix 24 pack",
    brand: "Weetabix",
    items,
  });
  assert.equal(miss.status, "none");
  assert.equal(miss.match, null);
  assert.equal(miss.candidates.length, 0);
});

test("createBarcodeFrameGate ignores consecutive duplicate frames until barcode leaves or cooldown expires", () => {
  const gate = core.createBarcodeFrameGate({ rearmGapMs: 1500, cooldownMs: 4000 });
  assert.equal(gate.shouldProcess("5000128000111", 1000), true);
  // Consecutive frames with the same barcode
  assert.equal(gate.shouldProcess("5000128000111", 1220), false);
  assert.equal(gate.shouldProcess("5000128000111", 1450), false);
  assert.equal(gate.shouldProcess("5000128000111", 3000), false);

  // Brief flicker out of frame is still blocked by cooldown
  gate.onNoBarcode(3500);
  assert.equal(gate.shouldProcess("5000128000111", 3800), false);

  // After cooldown + barcode leaving frame, it can process again
  gate.onNoBarcode(6000);
  assert.equal(gate.shouldProcess("5000128000111", 6100), true);

  // Different barcode is allowed immediately when not busy
  assert.equal(gate.shouldProcess("5010029000016", 6200), true);

  // Busy gate blocks everything while a prompt/dialog is active
  gate.setBusy(true);
  assert.equal(gate.shouldProcess("9999999999999", 9000), false);
  gate.setBusy(false);
  assert.equal(gate.shouldProcess("9999999999999", 9001), true);
});

test("mergeRecipeIntoList merges duplicate ingredients and compatible units into the chosen list without mutating other lists", () => {
  const listA = {
    id: "list-a",
    name: "Tesco Weekly",
    storeId: "tesco",
    meals: [],
    done: ["cupboard::mince"],
    sections: [
      { id: "fruit", title: "Fruit & veg", items: [{ name: "Onion", qty: 1, unit: "each", aisleId: "fruit" }] },
      { id: "cupboard", title: "Cupboard", items: [{ name: "Mince", qty: 500, unit: "g", aisleId: "cupboard" }] },
      { id: "other", title: "Other", items: [] },
    ],
  };
  const listB = {
    id: "list-b",
    name: "Aldi Top-up",
    storeId: "aldi",
    meals: [],
    done: [],
    sections: [{ id: "fruit", title: "Fruit & veg", items: [{ name: "Apples", qty: 4, unit: "each", aisleId: "fruit" }] }],
  };
  const beforeB = JSON.stringify(listB);

  const meal = { id: "chilli-1", name: "Beef Chilli", servings: 4, ingredients: [{ name: "onions" }, { name: "mince" }, { name: "kidney beans" }] };
  const res = core.mergeRecipeIntoList(listA, meal, [
    { name: "onions", qty: 2, unit: "each", aisleId: "fruit", source: { type: "meal", mealId: "m1", label: "Beef Chilli" } },
    { name: "mince", qty: 1, unit: "kg", aisleId: "cupboard", source: { type: "meal", mealId: "m1", label: "Beef Chilli" } },
    { name: "kidney beans", qty: 1, unit: "tin", aisleId: "cupboard", source: { type: "meal", mealId: "m1", label: "Beef Chilli" } },
  ]);

  assert.equal(res.addedCount, 1);
  assert.equal(res.mergedCount, 2);
  assert.equal(listA.meals.length, 1);
  assert.equal(listA.sections.find((s) => s.id === "fruit").items.find((i) => /onion/i.test(i.name)).qty, 3);
  assert.equal(listA.sections.find((s) => s.id === "cupboard").items.find((i) => /mince/i.test(i.name)).qty, 1500);
  assert.equal(listA.sections.find((s) => s.id === "cupboard").items.find((i) => /kidney/i.test(i.name)).qty, 1);
  // Unticked when more quantity is added
  assert.equal(listA.done.includes("cupboard::mince"), false);
  // Unrelated list untouched
  assert.equal(JSON.stringify(listB), beforeB);
});

test("UI wiring: drag handles, recipe list picker, long-press menu, barcode-only camera, and sw.js cache bump", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const liveScan = fs.readFileSync(path.join(root, "live-scan.js"), "utf8");
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

  // 1. Drag-and-drop aisle order replaces up/down buttons with handle + keyboard + aria-live
  assert.ok(features.includes("am-aisle-handle"));
  assert.ok(features.includes("attachAisleDragHandlers"));
  assert.ok(features.includes('e.key === "ArrowUp"'));
  assert.ok(features.includes('aria-live": "polite"'));
  assert.ok(!features.includes('Move ${a.title} up'));
  assert.ok(!features.includes('Move ${a.title} down'));

  // 2. Recipe target list picker with New list (Store + List name)
  assert.ok(features.includes("amRecipeListDialog"));
  assert.ok(features.includes('"+ New list"'));
  assert.ok(features.includes("mergeRecipeIntoList"));
  assert.ok(cjs.includes("_amOpenRecipeListPicker"));

  // 3. Long-press Edit/Delete with confirmation on List & Shop items (and no pen button on rows)
  assert.ok(features.includes("attachItemLongPress"));
  assert.ok(features.includes("amItemActionDialog"));
  assert.ok(features.includes("confirmDeleteItem"));
  assert.ok(features.includes("onScrollCancel"));
  assert.ok(!cjs.includes('.item-actions").append(button("✎"'));
  assert.ok(!features.includes('editBtn.textContent === "✎"'));

  // 4. Camera is barcode-only (no continuous COCO-SSD / TFJS / Tesseract shelf analysis)
  const liveScanCode = liveScan.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
  assert.ok(!/coco-ssd|tfjs|tesseract|cocoSsd|cocoModel/i.test(liveScanCode));
  const detectLoopBlock = cjs.slice(cjs.indexOf("async function detectLoop"), cjs.indexOf('document.querySelector("#btnVoice")'));
  assert.ok(!/coco-ssd|tfjs|tesseract|runVisionLoop|runLabelLoop|loadLibs/i.test(detectLoopBlock));
  assert.ok(liveScan.includes("createBarcodeFrameGate"));
  assert.ok(liveScan.includes("matchBarcodeToList"));
  assert.ok(html.includes("BARCODE SCAN"));
  assert.ok(html.includes("Scan barcode"));

  // 5. Service worker cache bumped for Play Store release
  assert.match(sw, /const CACHE = "aislemate-v157";/);
});

test("Accessibility card exposes pinch-to-zoom toggle (off by default) synced to viewport, CSS, and Android WebView", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const mainJava = fs.readFileSync(path.join(root, "shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java"), "utf8");
  assert.ok(features.includes("amAccessibilityDetails"));
  assert.ok(features.includes("amPinchZoomSwitch"));
  assert.ok(features.includes("aislemate-pinch-zoom-v1"));
  assert.match(features, /getItem\(PINCH_ZOOM_PREF_KEY\) === "1"/);
  assert.ok(features.includes("am-pinch-zoom-off"));
  assert.ok(html.includes('class="am-pinch-zoom-off"'));
  assert.ok(html.includes("html.am-pinch-zoom-off"));
  assert.ok(mainJava.includes("public void setPinchZoom(boolean on)"));
  assert.ok(mainJava.includes("setSupportZoom(on)"));
  assert.ok(mainJava.includes("setSupportZoom(false)"));
  assert.ok(mainJava.includes("setDisplayZoomControls(false)"));
});
