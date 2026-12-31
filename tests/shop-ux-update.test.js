const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("end-of-shop keeps Before the tills, forgotten-item checks, and loyalty last", () => {
  const features = read("aislemate-features.js");
  const start = features.indexOf("function renderEndOfShopSummary");
  const end = features.indexOf("function finishToNoList", start);
  const block = features.slice(start, end);
  const dialogBlock = features.slice(end, features.indexOf("baseRefreshCurrent", end));
  assert.ok(block.includes('secTitle.textContent = "Before the tills"'));
  assert.ok(block.includes('secTitle.textContent = "Another shop down!"'));
  assert.ok(!block.includes("Anything else before the tills?"));
  assert.ok(!block.includes("Step ${endOfShopStep} of 3"));
  assert.ok(block.includes("Jump to remaining"));
  assert.ok(!block.includes('btn("Finish this shop"'));
  assert.ok(block.includes("buildFinishListOptionNodes(list)"));
  assert.ok(!block.includes("Clear ticks & reuse list"));
  assert.ok(!block.includes("readyCookActions("));
  assert.ok(dialogBlock.includes("Clear ticks & reuse list"));
  assert.ok(dialogBlock.includes("capturePostShopCookMeals"));
  assert.ok(block.includes("⭐ Leave a review"));
  assert.ok(block.includes("Send feedback"));
  assert.ok(block.includes("aislemate-reviewed-v1"));
  assert.ok(block.includes("logAnonymousFeedback"));
  assert.ok(block.includes("Tesco Clubcard"));
  assert.ok(!block.includes("Did AisleAgent save you time today?"));
  assert.ok(!block.includes("Scan barcode"));

  const summary = block.slice(block.indexOf("const stepPrompt = endOfShopStep === 2"));
  const step1At = summary.indexOf("endOfShopStep === 1\n      ? make(");
  const step2At = summary.indexOf("endOfShopStep === 2\n        ? make(");
  const step3At = summary.indexOf(": make(\"div\", { className: \"am-summary\" },\n            listActions");
  const tillPromptAt = summary.indexOf('"At the till"');
  const actionsAt = summary.indexOf("actions");
  const reviewAt = summary.indexOf("reviewTriggerNode");
  const loyaltyAt = summary.indexOf("loyaltyNode");
  assert.ok(tillPromptAt >= 0 && step1At > tillPromptAt && step2At > step1At && step3At > step2At);
  assert.ok(actionsAt > step1At && reviewAt > step2At && loyaltyAt > reviewAt);
});

test("review flag is set only by the store link, and feedback does not set it", () => {
  const features = read("aislemate-features.js");
  const start = features.indexOf("⭐ Leave a review");
  const block = features.slice(start, start + 1800);
  assert.ok(block.includes('localStorage.setItem("aislemate-reviewed-v1", "1")'));
  const feedbackAt = features.indexOf('btn("Send feedback"');
  const feedbackBlock = features.slice(feedbackAt, feedbackAt + 900);
  assert.equal(feedbackBlock.includes("aislemate-reviewed-v1"), false);
  assert.ok(features.includes('localStorage.getItem("aislemate-reviewed-v1") === "1"'));
});

test("onboarding is three screens, skippable, and persists completion", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes('id: "welcome"'));
  assert.ok(features.includes('id: "food"'));
  assert.ok(features.includes('id: "app"'));
  assert.ok(features.includes("Welcome to AisleAgent"));
  assert.ok(features.includes("Plan. Shop. Cook."));
  assert.ok(features.includes("Pick meals, shop the list, then cook from Ready to cook."));
  assert.ok(features.includes("WELCOME TO AISLEAGENT"));
  assert.ok(features.includes("FOOD PREFERENCES"));
  assert.ok(features.includes("APP CHOICES"));
  assert.ok(features.includes("Continue without account"));
  assert.ok(features.includes("Scanner sounds"));
  assert.ok(features.includes("Keep screen awake while shopping"));
  assert.ok(features.includes("Share anonymous scan data"));
  assert.ok(features.includes("Helps build the barcode database."));
  assert.ok(features.includes('markOnboardingSeen("skip")'));
  assert.ok(features.includes('markOnboardingSeen("finish")'));
  assert.ok(features.includes('localStorage.getItem(ONBOARDING_SEEN_KEY) !== "1"'));
  assert.ok(features.includes("onboarding_started"));
  assert.ok(features.includes("onboarding_skipped"));
  assert.ok(features.includes("onboarding_finished"));
  assert.ok(features.includes('role="switch"') || features.includes('setAttribute("role", "switch")'));
  assert.ok(features.includes("min-height:48px") || features.includes("min-height:48px"));
  assert.ok(features.includes("prefers-reduced-motion"));
  assert.equal(features.includes("Create your shopping list"), false);
  assert.equal(/theme toggle|text-size|text size/i.test(features.slice(features.indexOf("FOOD PREFERENCES"), features.indexOf("FOOD PREFERENCES") + 2500)), false);
});

test("easy wins 5.1-5.8 are present", () => {
  const features = read("aislemate-features.js");
  const cjs = read("c.js");
  const widget = read("assets/add-product.js");
  assert.ok(cjs.includes('aislemate-keep-awake-v1")!=="0"'));
  assert.ok(features.includes("navigator.wakeLock"));
  assert.ok(features.includes("✓ In the trolley —"));
  assert.ok(features.includes("↩ Back on the list —"));
  assert.ok(features.includes("🗑 Removed —"));
  assert.ok(features.includes("Already on list — add another?"));
  assert.ok(widget.includes("buildCustomAddLabel") || (widget.includes("Add '") && widget.includes("anyway")));
  assert.ok(features.includes("amStickyTotal"));
  assert.ok(features.includes("ticked · Est. £"));
  assert.ok(features.includes("Invite someone"));
  assert.ok(features.includes("They can view and edit this list"));
  assert.ok(features.includes("Share as text"));
  assert.ok(features.includes("List copied — paste it anywhere"));
  assert.ok(features.includes("aislemate-recent-items-v1"));
  assert.ok(features.includes("Recents & Favourites"));
  assert.ok(features.includes("Test beep"));
  const shareStart = features.indexOf("function openShareListDialog");
  const share = features.slice(shareStart, features.indexOf("function ", shareStart + 10));
  assert.ok(share.indexOf('"Invite someone"') < share.indexOf('"Share as text"'));
  assert.ok(share.indexOf('"Share as text"') < share.indexOf('"WhatsApp"'));
  assert.equal(features.includes("if (!canSaveAndShare()) {\n      requireSignInForFeature(\"Sign in to share lists\""), false);
});

test("find-item wins keep search-first drawer, estimates, junk filter and guest recipes", () => {
  const features = read("aislemate-features.js");
  const cjs = read("c.js");
  const html = read("index.html");
  const widget = read("assets/add-product.js");
  const offline = read("offline-data.js");
  assert.ok(features.includes('textContent: "＋ Add items"') || features.includes('textContent: "Add items"') || features.includes('textContent: "Search products"'));
  assert.equal(features.includes("Global product search"), false);
  const browseIdx = features.indexOf("browsePanel.append(captureCaption, quickToolbar, usualsCard)");
  assert.ok(browseIdx > 0);
  assert.ok(features.indexOf('id: "amAddDrawer"') > browseIdx);
  assert.ok(features.includes("am-unified-add"));
  assert.ok(features.includes("Prices are estimates unless marked Live · not live stock"));
  assert.ok(cjs.includes("Prices for:"));
  assert.ok(cjs.includes('n.startsWith("and ")'));
  assert.ok(offline.includes("stores_tags:[]"));
  assert.ok(widget.includes("Showing ") || widget.includes("product"));
  assert.equal(widget.includes("Show more"), false);
  assert.ok(widget.includes("rankCollapsedResults") || widget.includes("maxResults"));
  assert.equal(html.includes("const GUESS="), false);
  assert.ok(html.includes("AisleMateEstimatePrice"));
  assert.ok(features.includes("Favourites"));
  assert.ok(features.includes("Photo item"));
  assert.ok(html.includes("List from photo"));
  assert.ok(html.includes("List from handwriting"));
  assert.ok(cjs.includes("aislemate-guest-recipes-v1"));
  assert.ok(cjs.includes("Got both?") || cjs.includes("Add another"));
  assert.ok(cjs.includes("browseAddQty") || cjs.includes('productQty.value="1"'));
});

test("meal wins cover filters, caps, synonyms, cook mode, recents and flags", () => {
  const cjs = read("c.js");
  const html = read("index.html");
  const core = read("shopping-core.js");
  assert.ok(html.includes('id="amMealFilters"'));
  assert.ok(cjs.includes('["All","Quick","Veggie","Family","Baking","Fakeaway"]'));
  assert.ok(cjs.includes("Showing ${Math.min(cap,filteredShown.length)} of ${filteredShown.length} matching recipes") || cjs.includes("matching recipes"));
  assert.ok(cjs.includes("spag:\"spaghetti\""));
  assert.ok(cjs.includes("Did you mean"));
  assert.ok(cjs.includes("Nearest matches"));
  assert.ok(core.includes("Because you love"));
  assert.ok(core.includes("A cuisine you like"));
  assert.ok(html.includes("Your week is in Dinner Planner →"));
  assert.ok(cjs.includes("Cook mode"));
  assert.ok(cjs.includes("aislemate-recent-recipes-v1"));
  assert.ok(cjs.includes("Add more"));
  assert.equal(cjs.includes("Not test-cooked"), false);
  assert.ok(cjs.includes("Check label"));
  assert.ok(html.includes("per serving"));
  assert.ok(html.includes("In your cupboard/list"));
  assert.ok(cjs.includes("Customise"));
  assert.equal(cjs.includes("Customize any recipe"), false);
  assert.ok(cjs.includes("Five dinners picked for you"));
  assert.ok(cjs.includes("amPairingChips"));
  assert.ok(cjs.includes("Goes well with"));
});

test("meal chip filters are deterministic on existing fields", () => {
  const cjs = read("c.js");
  const start = cjs.indexOf("function filterMealsByChip");
  const end = cjs.indexOf("function offerNearestMeals", start);
  const context = { activeMealChip: "All" };
  vm.createContext(context);
  vm.runInContext(`${cjs.slice(start, end)}\nthis.filterMealsByChip = filterMealsByChip; this.setChip = (v) => { activeMealChip = v; };`, context);
  const meals = [
    { name: "Quick pasta", totalTimeMins: 20, dietary: { vegetarian: true }, category: "Family", method: "Hob" },
    { name: "Slow beef", totalTimeMins: 90, dietary: { vegetarian: false }, category: "Roast", method: "Oven" },
    { name: "Chocolate cake", totalTimeMins: 50, category: "Baking", method: "Bake" },
    { name: "Fakeaway burger", totalTimeMins: 25, category: "Fakeaway", method: "Grill" },
  ];
  context.setChip("Quick");
  assert.deepEqual(context.filterMealsByChip(meals).map((m) => m.name), ["Quick pasta", "Fakeaway burger"]);
  context.setChip("Veggie");
  assert.deepEqual(context.filterMealsByChip(meals).map((m) => m.name), ["Quick pasta"]);
  context.setChip("Baking");
  assert.deepEqual(context.filterMealsByChip(meals).map((m) => m.name), ["Chocolate cake"]);
  context.setChip("Fakeaway");
  assert.deepEqual(context.filterMealsByChip(meals).map((m) => m.name), ["Fakeaway burger"]);
  context.setChip("All");
  assert.equal(context.filterMealsByChip(meals).length, 4);
});

test("silent retry exists for invite creation and never wraps auth or payment", () => {
  const features = read("aislemate-features.js");
  const invite = features.slice(features.indexOf("Invite someone"), features.indexOf("Invite someone") + 900);
  assert.ok(invite.includes("setTimeout(r, 800)"));
  assert.ok(invite.includes("tryInvite"));
  const authSlice = features.slice(features.indexOf("signInWithGoogle") - 80, features.indexOf("signInWithGoogle") + 120);
  assert.equal(authSlice.includes("800"), false);
  assert.ok(features.includes("paywall_seen"));
  const pay = features.slice(features.indexOf("paywall_seen") - 40, features.indexOf("paywall_seen") + 80);
  assert.equal(pay.includes("800"), false);
});

test("tone lines stay out of errors and accessibility basics remain", () => {
  const features = read("aislemate-features.js");
  const html = read("index.html");
  assert.equal(features.includes("Nothing here. Bold strategy."), false);
  assert.ok(features.includes("prefers-reduced-motion"));
  assert.ok(features.includes("am-onb-toggle"));
  assert.ok(html.includes("prefers-color-scheme"));
  assert.equal(features.includes("themeToggle") || features.includes("Theme toggle"), false);
});

test("voice review does not rebuild while a row is focused", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes("voiceReviewBox.contains(document.activeElement)"));
  assert.ok(features.includes("voiceReviewQueued = true"));
});

test("product catalog records savedAt and caps the store at 500", () => {
  const catalog = read("product-catalog.js");
  assert.ok(catalog.includes("savedAt:Date.now()"));
  assert.ok(catalog.includes("all.length>500"));
  assert.ok(catalog.includes("indexedDB.open(\"shoppinghelper-products\",2)"));
});
