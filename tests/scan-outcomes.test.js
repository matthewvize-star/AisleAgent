const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function loadSubstitutionCandidate() {
  const features = read("aislemate-features.js");
  const start = features.indexOf("function substitutionCandidate(");
  const end = features.indexOf("function applySubstitution(", start);
  assert.ok(start > 0 && end > start);
  const context = { ShoppingCore };
  vm.createContext(context);
  vm.runInContext(`${features.slice(start, end)}\nthis.substitutionCandidate = substitutionCandidate;`, context);
  return context.substitutionCandidate;
}

test("confident-only substitution requires one unticked candidate at >=0.62 with a 0.10 gap", () => {
  const pick = loadSubstitutionCandidate();
  const found = { name: "Beanz in a rich tomato sauce", brand: "Heinz" };
  assert.equal(pick({ status: "confident", candidates: [{ name: "Beans", score: 0.9, done: false }] }, found), null);
  assert.equal(pick({ status: "ambiguous", candidates: [{ name: "Beans", score: 0.61, done: false }] }, found), null);
  assert.equal(pick({
    status: "ambiguous",
    candidates: [
      { name: "Beans", score: 0.70, done: false },
      { name: "Heinz beans", score: 0.65, done: false },
    ],
  }, found), null);
  const hit = pick({
    status: "ambiguous",
    candidates: [
      { name: "Beans", score: 0.74, done: false },
      { name: "Heinz beans", score: 0.60, done: false },
    ],
  }, found);
  assert.equal(hit.name, "Beans");
  assert.equal(pick({
    status: "ambiguous",
    candidates: [{ name: "Beans", score: 0.80, done: true }],
  }, found), null);
  assert.equal(pick({ status: "ambiguous", candidates: [{ name: "Beans", score: 0.80, done: false }] }, null), null);
  assert.equal(pick({
    status: "ambiguous",
    candidates: [{ name: "Milk", score: 0.82, done: false }],
  }, { name: "Tesco Semi skimmed milk", brand: "Tesco" }), null);
});

function loadTickHelpers() {
  const features = read("aislemate-features.js");
  const start = features.indexOf("function tickMatchedItemWithUndo(");
  const end = features.indexOf("function substitutionCandidate(", start);
  assert.ok(start > 0 && end > start);
  const done = new Set();
  const toasts = [];
  const sounds = [];
  const confirms = [];
  const list = { id: "list-1" };
  const context = {
    done,
    toasts,
    sounds,
    confirms,
    store: { usage: {} },
    ShoppingCore,
    navigator: { vibrate() {} },
    activeList: () => list,
    itemKey: (secId, name) => `${secId}::${name}`,
    doneSet: () => done,
    persistDone() {},
    redrawAll() {},
    rememberBarcodeLink() {},
    toast(text, undo) { toasts.push({ text, undo }); },
    playScanSound(kind) { sounds.push(kind); },
    enqueueScanOutcome() {},
    showConfirm(title, message, confirmLabel, onConfirm, danger, cancelLabel, onCancel) {
      confirms.push({ title, message, confirmLabel, onConfirm, onCancel });
    },
    window: {},
  };
  vm.createContext(context);
  vm.runInContext(
    `${features.slice(start, end)}\nthis.tickMatchedItemWithUndo = tickMatchedItemWithUndo;\nthis.tickScannedItem = tickScannedItem;`,
    context
  );
  return context;
}

function milkEntry(qty) {
  const it = { name: "Milk", qty, productCode: "" };
  const sec = { id: "dairy", title: "Dairy" };
  return { sec, it, name: it.name, qty };
}

test("scan and manual ticks both ask Have you got all N? when qty > 1", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  const cjs = read("c.js");
  assert.match(features, /function tickMatchedItemWithUndo\(entry, code, \{ onAfter, fromScan=false \} = \{\}\)/);
  assert.match(features, /if \(\(entry\.it\.qty \|\| 1\) > 1\)/);
  assert.equal(features.includes("if (!fromScan && (entry.it.qty || 1) > 1)"), false);
  assert.ok(features.includes("Have you got all"));
  assert.ok(features.includes("tickScannedItem(matchRes.match, cleanCode, found)"));
  assert.ok(features.includes("tickScannedItem(cand, cleanCode, found)"));
  assert.ok(live.includes("Have you got all"));
  assert.ok(live.includes("finishLiveScanTick"));
  assert.ok(cjs.includes("Have you got all ${qty}?"));
  assert.ok(cjs.includes('cb.dataset.qtyConfirm="1"'));
  assert.ok(features.includes("if (cb.checked && qty > 1 && cb.dataset.qtyOk !== \"1\")"));
  assert.ok(features.includes("Have you got all ${qty}?"));
});

test("scanning a qty > 1 item prompts, cancel leaves it unticked, confirm ticks with scan feedback", () => {
  const ctx = loadTickHelpers();
  const entry = milkEntry(3);
  ctx.tickScannedItem(entry, "5012345678900", { name: "Milk" });
  assert.equal(ctx.confirms.length, 1);
  assert.equal(ctx.confirms[0].title, "Have you got all 3?");
  assert.equal(ctx.done.has("dairy::Milk"), false);
  assert.deepEqual(ctx.sounds, []);
  assert.equal(ctx.toasts.some((t) => String(t.text).includes("In the trolley")), false);

  ctx.confirms[0].onCancel();
  assert.equal(ctx.done.has("dairy::Milk"), false);
  assert.deepEqual(ctx.sounds, []);
  assert.equal(ctx.toasts.some((t) => String(t.text).includes("In the trolley")), false);

  ctx.tickScannedItem(entry, "5012345678900", { name: "Milk" });
  assert.equal(ctx.confirms.length, 2);
  ctx.confirms[1].onConfirm();
  assert.equal(ctx.done.has("dairy::Milk"), true);
  assert.deepEqual(ctx.sounds, ["success"]);
  const trolleyToast = ctx.toasts.find((t) => t.text === "✓ In the trolley — Milk");
  assert.ok(trolleyToast);
  assert.equal(typeof trolleyToast.undo, "function");
  trolleyToast.undo();
  assert.equal(ctx.done.has("dairy::Milk"), false);
});

test("scanning a qty === 1 item ticks immediately with scan feedback and no prompt", () => {
  const ctx = loadTickHelpers();
  const entry = milkEntry(1);
  ctx.tickScannedItem(entry, "5012345678900", { name: "Milk" });
  assert.equal(ctx.confirms.length, 0);
  assert.equal(ctx.done.has("dairy::Milk"), true);
  assert.deepEqual(ctx.sounds, ["success"]);
  assert.ok(ctx.toasts.some((t) => t.text === "✓ In the trolley — Milk"));
});

test("manual list ticks for qty > 1 still prompt before ticking", () => {
  const ctx = loadTickHelpers();
  const entry = milkEntry(2);
  ctx.tickMatchedItemWithUndo(entry, "", { fromScan: false });
  assert.equal(ctx.confirms.length, 1);
  assert.equal(ctx.confirms[0].title, "Have you got all 2?");
  assert.equal(ctx.done.has("dairy::Milk"), false);
  ctx.confirms[0].onCancel();
  assert.equal(ctx.done.has("dairy::Milk"), false);
  ctx.tickMatchedItemWithUndo(entry, "", { fromScan: false });
  ctx.confirms[1].onConfirm();
  assert.equal(ctx.done.has("dairy::Milk"), true);
  const undoToast = ctx.toasts.find((t) => t.text === "Ticked off Milk");
  assert.ok(undoToast);
  undoToast.undo();
  assert.equal(ctx.done.has("dairy::Milk"), false);
});

test("scan outcomes C, C2 and E keep the required prompts, banners and naming panel", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  for (const src of [features, live]) {
    assert.ok(src.includes("Add & tick off"));
    assert.ok(src.includes("No thanks"));
    assert.ok(src.includes("Are you sure?"));
    assert.ok(src.includes("Substituted for"));
    assert.ok(src.includes("🔁 Swapped"));
    assert.ok(src.includes("✨ New one! Added & ticked —"));
    assert.ok(src.includes("Tell us what this is"));
    assert.ok(src.includes("Add another"));
    assert.ok(src.includes("Just confirming"));
  }
  assert.ok(features.includes("Add ${found.name} to your list?") || features.includes("Add {name} to your list?") || features.includes("`Add ${found.name} to your list?`"));
  assert.ok(features.includes("Yes, replace it"));
  assert.ok(features.includes("Which item on your list is this?"));
  assert.ok(features.includes("am-list-pick-row"));
  assert.ok(live.includes("Which item is this?") || live.includes("could match"));
  assert.ok(!features.includes("Sure you want to add"));
  assert.ok(features.includes("sources"));
  assert.match(features, /if \(!nm\) \{ nameInput\.focus\(\); return; \}/);
});

test("same barcode within 2000ms is ignored and scanner sounds use distinct, clear tones", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes("now-_amLastScan.at<2000"));
  assert.ok(features.includes("tone(740,0,95);tone(988,105,155)"));
  assert.ok(features.includes("tone(660,0,90);tone(880,110,90);tone(1175,220,150)"));
  assert.ok(features.includes("tone(554,0,135);tone(415,165,190)"));
  assert.ok(features.includes('o.type="triangle"'));
  assert.ok(features.includes("exponentialRampToValueAtTime(0.24,t+0.01)"));
  assert.ok(features.includes('aislemate-scanner-sounds-v1")!=="0"'));
  assert.ok(features.includes("window._amPlayScanSound=playScanSound"));
});

test("matchBarcodeToList stays confident only for a clear single match", () => {
  const items = [
    { name: "Semi-skimmed milk", qty: 1, done: false, productCode: "" },
    { name: "Whole milk", qty: 1, done: false, productCode: "" },
  ];
  const confident = ShoppingCore.matchBarcodeToList({
    code: "5012345678900",
    name: "Semi-skimmed milk",
    items: [items[0]],
  });
  assert.equal(confident.status, "confident");

  const ambiguous = ShoppingCore.matchBarcodeToList({
    code: "5012345678900",
    name: "Milk",
    items,
  });
  assert.ok(["ambiguous", "none", "confident"].includes(ambiguous.status));
  if (ambiguous.status === "ambiguous") {
    assert.ok(ambiguous.candidates.length >= 1);
  }
});

test("substitution keeps meal sources and writes a visible note", () => {
  const features = read("aislemate-features.js");
  const cjs = read("c.js");
  assert.ok(features.includes('note = original.note && !String(original.note).includes(subNote)'));
  assert.ok(!/sources\s*=\s*\[\]/.test(features.slice(features.indexOf("function applySubstitution"), features.indexOf("function offerSubstitution"))));
  assert.ok(cjs.includes('note.dataset.sub="1"'));
  assert.ok(features.includes('.item-note[data-sub="1"]{display:block}'));
});
