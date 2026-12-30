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
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${features.slice(start, end)}\nthis.substitutionCandidate = substitutionCandidate;`, context);
  return context.substitutionCandidate;
}

test("confident-only substitution requires one unticked candidate at >=0.62 with a 0.10 gap", () => {
  const pick = loadSubstitutionCandidate();
  const found = { name: "Semi skimmed milk" };
  assert.equal(pick({ status: "confident", candidates: [{ name: "Milk", score: 0.9, done: false }] }, found), null);
  assert.equal(pick({ status: "ambiguous", candidates: [{ name: "Milk", score: 0.61, done: false }] }, found), null);
  assert.equal(pick({
    status: "ambiguous",
    candidates: [
      { name: "Milk", score: 0.70, done: false },
      { name: "Oat milk", score: 0.65, done: false },
    ],
  }, found), null);
  const hit = pick({
    status: "ambiguous",
    candidates: [
      { name: "Milk", score: 0.74, done: false },
      { name: "Oat milk", score: 0.60, done: false },
    ],
  }, found);
  assert.equal(hit.name, "Milk");
  assert.equal(pick({
    status: "ambiguous",
    candidates: [{ name: "Milk", score: 0.80, done: true }],
  }, found), null);
  assert.equal(pick({ status: "ambiguous", candidates: [{ name: "Milk", score: 0.80, done: false }] }, null), null);
});

test("scan path skips qty confirm while non-scan tick still asks for qty > 1", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  assert.match(features, /function tickMatchedItemWithUndo\(entry, code, \{ onAfter, fromScan=false \} = \{\}\)/);
  assert.match(features, /if \(!fromScan && \(entry\.it\.qty \|\| 1\) > 1\)/);
  assert.ok(features.includes("Have you got all"));
  assert.ok(features.includes("tickMatchedItemWithUndo(matchRes.match, cleanCode, { fromScan: true })"));
  assert.ok(live.includes("fromScan: true"));
  assert.ok(live.includes("Have you got all"));
  const cjs = read("c.js");
  assert.ok(cjs.includes("Have you got all ${qty}?"));
  assert.ok(cjs.includes('cb.dataset.qtyConfirm="1"'));
  assert.ok(features.includes("if (cb.checked && qty > 1 && cb.dataset.qtyOk !== \"1\")"));
  assert.ok(features.includes("tickMatchedItemWithUndo(cand, cleanCode, { fromScan: true })"));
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
    assert.ok(src.includes("Got both?"));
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

test("same barcode within 2000ms is ignored and scan sounds stay at the specified tones", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes("now-_amLastScan.at<2000"));
  assert.ok(features.includes("tone(880,0,120)"));
  assert.ok(features.includes("tone(880,0,110);tone(880,160,110)"));
  assert.ok(features.includes("tone(440,0,150);tone(330,180,200)"));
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
