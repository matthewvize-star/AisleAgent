const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("T1-T7 scan-log queue source contracts", () => {
  const sync = read("household-sync.js");
  assert.ok(sync.includes("window.AisleScanLog"));
  assert.ok(sync.includes("SCAN_Q_MAX=100"));
  assert.ok(sync.includes("SCAN_FLUSH_N=10"));
  assert.ok(sync.includes("SCAN_FLUSH_MS=15000"));
  assert.ok(sync.includes("SCAN_RETRY_MS=30000"));
  assert.ok(sync.includes("auth.currentUser && !user.isAnonymous") || sync.includes("user && !user.isAnonymous"));
  assert.ok(sync.includes('aislemate-scan-sharing-v1")!=="0"') || sync.includes("aislemate-scan-sharing-v1") );
  assert.ok(sync.includes("seenThisShop"));
  assert.ok(sync.includes("scanQueue.shift()"));
  assert.ok(sync.includes('batch.set(doc(collection(db,"scans"))'));
  assert.ok(sync.includes("barcode, productName, brand, category") || sync.includes("barcode:d.barcode"));
  assert.ok(!sync.includes("await addDoc(collection(db, 'scans')"));
});

test("T8 scan banners, prompts, substitution, review gate, candidate picker", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  const src = features + "\n" + live;
  assert.ok(src.includes("✓ In the trolley —"));
  assert.ok(src.includes("✨ New one! Added & ticked —"));
  assert.ok(src.includes("Add another"));
  assert.ok(src.includes("Just confirming"));
  assert.ok(src.includes(" to your list?"));
  assert.ok(src.includes("Add & tick off"));
  assert.ok(src.includes("No thanks"));
  assert.ok(!src.includes("Sure you want to add"));
  assert.ok(src.includes("Swap "));
  assert.ok(src.includes("Are you sure?"));
  assert.ok(src.includes("Substituted for"));
  assert.ok(src.includes("🔁 Swapped"));
  assert.ok(features.includes("aislemate-reviewed-v1"));
  assert.ok(features.includes("Which item on your list is this?") || features.includes("am-list-pick-row"));
});

test("T9 onboarding seen key gates the 3-screen flow", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes('const ONBOARDING_SEEN_KEY = "aislemate-onboarding-seen-v1";'));
  assert.ok(features.includes('localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1"'));
  assert.ok(features.includes('{ id: "welcome", title: "Welcome to AisleAgent" }'));
  assert.ok(features.includes('{ id: "food", title: "Food preferences" }'));
  assert.ok(features.includes('{ id: "app", title: "App choices" }'));
});

test("T10 planner 0g source contracts", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");
  const cjs = read("c.js");
  const src = html + features + cjs;
  assert.ok(src.includes("aislemate-household-size-v1"));
  assert.ok(src.includes("aislemate-cupboard-v1"));
  assert.ok(html.includes("Cooking for:"));
  assert.ok(html.includes("One leftovers night"));
  assert.ok(html.includes("Swap priciest dinner"));
  assert.ok(html.includes("remembered"));
  assert.ok(html.includes("include===false") || html.includes("ing.include===false"));
  assert.ok(html.includes("dinner${n===1?\"\":\"s\"} added to your shopping list!") || html.includes("added to your shopping list!"));
  assert.ok(!html.includes("5 dinners added"));
  assert.ok(!/stapleRegex[^\\n]*butter/.test(html));
  assert.ok(!/stapleRegex[^\\n]*garlic/.test(html));
  assert.ok(!/stapleRegex[^\\n]*butter/.test(features));
  assert.ok(!/stapleRegex[^\\n]*garlic/.test(features));
  assert.ok(!html.includes('||"Oven baked"'));
});
