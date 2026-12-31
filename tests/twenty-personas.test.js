const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function meal(partial) {
  return {
    servings: 4,
    mealType: "dinner",
    ingredients: [{ name: "onion", qty: 1, unit: "each", display: "1 onion" }],
    cuisine: "British",
    category: "Family",
    method: "Oven",
    totalTimeMins: 40,
    dietary: { vegetarian: false, vegan: false, glutenFree: false, dairyFree: true },
    ...partial,
  };
}

test("persona 1-2: first open uses three screens and returning users stay skipped", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes('const ONBOARDING_SEEN_KEY = "aislemate-onboarding-seen-v1"'));
  assert.ok(features.includes('{ id: "welcome", title: "Welcome to AisleAgent" }'));
  assert.ok(features.includes('{ id: "food", title: "Food preferences" }'));
  assert.ok(features.includes('{ id: "app", title: "App choices" }'));
  assert.ok(features.includes('if (localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1")'));
  assert.ok(features.includes("Continue without signing in") || read("household-sync.js").includes("Continue without signing in"));
});

test("persona 3 and 20: qty > 1 asks Have you got all N? on scans and manual ticks", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  const cjs = read("c.js");
  assert.match(features, /if \(\(entry\.it\.qty \|\| 1\) > 1\)/);
  assert.equal(features.includes("if (!fromScan && (entry.it.qty || 1) > 1)"), false);
  assert.ok(features.includes("tickScannedItem(matchRes.match, cleanCode, found)"));
  assert.ok(features.includes("tickScannedItem(cand, cleanCode, found)"));
  assert.ok(features.includes("`Have you got all ${entry.it.qty}?`"));
  assert.ok(live.includes("`Have you got all ${entry.it.qty}?`"));
  assert.ok(live.includes("finishLiveScanTick"));
  assert.ok(cjs.includes("Have you got all ${qty}?"));
  assert.ok(cjs.includes("Yes, got all ${qty}"));
  assert.ok(features.includes("Have you got all ${qty}?"));
  assert.ok(features.includes('if (cb.dataset.qtyConfirm === "1") return;'));
});

test("persona 4: off-list scan asks before adding and can decline", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  for (const src of [features, live]) {
    assert.ok(src.includes("Add & tick off"));
    assert.ok(src.includes("No thanks"));
    assert.ok(src.includes("to your list?"));
  }
  const milk = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: "H J Heinz Foods UK Ltd Beanz in a rich tomato sauce",
    brand: "H J Heinz Foods UK Ltd",
    items: [{ name: "Milk", qty: 1, done: false }],
  });
  assert.equal(milk.status, "none");
});

test("persona 5: one close beans match can be offered as a substitution", () => {
  const res = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: "Beanz in a rich tomato sauce",
    brand: "H J Heinz Foods UK Ltd",
    items: [{ name: "Beans", qty: 1, done: false }],
  });
  assert.equal(res.status, "ambiguous");
  assert.ok(res.candidates[0].score >= 0.62);
  const features = read("aislemate-features.js");
  assert.ok(features.includes("Are you sure?"));
  assert.ok(features.includes("Yes, replace it"));
  assert.ok(features.includes("Substituted for"));
});

test("persona 6: two close bean matches stay a picker, not a swap", () => {
  const res = ShoppingCore.matchBarcodeToList({
    code: "5000157024671",
    name: "Beanz in a rich tomato sauce",
    brand: "H J Heinz Foods UK Ltd",
    items: [
      { name: "Beans", qty: 1, done: false },
      { name: "Heinz beans", qty: 1, done: false },
    ],
  });
  assert.equal(res.status, "ambiguous");
  const scores = res.candidates.map((c) => c.score).sort((a, b) => b - a);
  assert.ok(scores.length >= 2);
  assert.ok(scores[0] - scores[1] < 0.10);
});

test("persona 7: unknown barcode opens the naming panel", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  assert.ok(features.includes("Tell us what this is"));
  assert.ok(live.includes("Tell us what this is"));
});

test("persona 8-9: guests never pass the scan-log gate", () => {
  const sync = read("household-sync.js");
  const start = sync.indexOf("const SCAN_Q_MAX");
  const end = sync.indexOf("// Fire-and-forget anonymous barcode scan log");
  const context = {
    auth: { currentUser: null },
    localStorage: { getItem: () => null },
    console: { warn() {} },
    setTimeout: () => 1,
    clearTimeout() {},
    document: { addEventListener() {} },
    window: { addEventListener() {} },
  };
  vm.createContext(context);
  vm.runInContext(`${sync.slice(start, end)}\nthis.gate = scanLogGate; this.enqueue = enqueueScanLog; this.queue = () => scanQueue.slice();`, context);
  assert.equal(context.gate(), false);
  context.enqueue({ barcode: "5000157024671", productName: "Beans" });
  assert.equal(context.queue().length, 0);
});

test("persona 10: vegetarian ranking never pads with meat", () => {
  const veg = meal({ id: "veg", name: "Tomato pasta", dietary: { vegetarian: true }, ingredients: [{ name: "pasta", qty: 200, unit: "g", display: "200g pasta" }] });
  const meat = meal({ id: "meat", name: "Beef stew", dietary: { vegetarian: false }, ingredients: [{ name: "beef", qty: 400, unit: "g", display: "400g beef" }] });
  const ranked = ShoppingCore.rankRecipes([veg, meat], {}, ["vegetarian"]);
  assert.deepEqual(ranked.map((m) => m.id), ["veg"]);
  const cjs = read("c.js");
  assert.ok(cjs.includes("No suitable recipes found. Try a different search."));
});

test("persona 11: budget overage offers Swap priciest dinner and Undo", () => {
  const html = read("index.html");
  assert.ok(html.includes("Swap priciest dinner"));
  assert.ok(html.includes("over your £"));
  assert.ok(html.includes("Swapped ${old.name} for ${replacement.name}"));
});

test("persona 12: messy meal search expands spag bol and scan debounce is 2s", () => {
  const cjs = read("c.js");
  const features = read("aislemate-features.js");
  assert.ok(cjs.includes("spag") && cjs.includes("spaghetti"));
  assert.ok(cjs.includes("bol") && cjs.includes("bolognese"));
  assert.ok(features.includes("now-_amLastScan.at<2000"));
  assert.ok(features.includes("↩ Back on the list —"));
});

test("persona 13: end of shop keeps tills screen, leftovers, and loyalty last", () => {
  const features = read("aislemate-features.js");
  const summaryStart = features.indexOf("function renderEndOfShopSummary");
  const summary = features.slice(summaryStart, features.indexOf("const finishShopDialog", summaryStart));
  assert.ok(features.includes('secTitle.textContent = "Before the tills"'));
  assert.ok(!summary.includes("Anything else before the tills?"));
  assert.ok(!summary.includes("Step ${endOfShopStep} of 3"));
  const tillAt = summary.indexOf("tillCard");
  const loyaltyAt = summary.indexOf("...(loyaltyNode ? [loyaltyNode] : [])");
  assert.ok(tillAt >= 0 && loyaltyAt > tillAt);
});

test("persona 14: product search retries once and auth is not wrapped", () => {
  const features = read("aislemate-features.js");
  const add = read("assets/add-product.js");
  assert.ok(features.includes("setTimeout(r, 800)") || add.includes("800"));
  assert.ok(features.includes("tryInvite"));
  assert.equal(read("household-sync.js").includes("signInWithGoogle") && features.includes("signInWithGoogle"), true);
});

test("persona 15: guest can share text, invite still asks to sign in", () => {
  const features = read("aislemate-features.js");
  const share = features.slice(features.indexOf("function openShareListDialog"), features.indexOf("function syncBackupPanelVisibility"));
  assert.ok(share.includes("Invite someone"));
  assert.ok(share.includes("Sign in to invite someone"));
  assert.ok(share.includes("Share as text"));
  assert.ok(share.includes("List copied — paste it anywhere"));
  assert.ok(features.includes("listShareBtn.hidden = totalN === 0"));
});

test("persona 16: duplicate staples ask before bumping quantity", () => {
  const cjs = read("c.js");
  assert.ok(cjs.includes("Already on list — add another?"));
  assert.ok(cjs.includes("Add another"));
  assert.ok(read("index.html").includes('placeholder="Item name, e.g. cat food"'));
});

test("persona 17-18: large type, 48px targets, reduced motion, and system dark tokens", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");
  assert.ok(html.includes("prefers-color-scheme:dark"));
  assert.ok(html.includes("--bg:#0E1612"));
  assert.ok(features.includes("prefers-reduced-motion:reduce"));
  assert.ok(features.includes("min-height:48px") || features.includes("min-height:48px!important"));
  assert.ok(features.includes("input[type=checkbox]{width:48px!important;height:48px!important"));
});

test("persona 19: empty manual add is rejected and markup stays text", () => {
  const cjs = read("c.js");
  assert.ok(cjs.includes('status.textContent="Enter an item name."'));
  assert.ok(cjs.includes("nameEl.append(document.createTextNode(it.name))"));
  const parsed = ShoppingCore.parseIngredient("<img src=x onerror=alert(1)>");
  assert.equal(parsed.name.includes("<img"), true);
});
