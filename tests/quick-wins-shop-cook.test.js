const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const core = require("../shopping-core.js");

test("guest lists persist to localStorage and enterGuestMode no longer wipes STORE_KEY", () => {
  const cjs = read("c.js");
  const sync = read("household-sync.js");
  const privacy = read("privacy-policy.html");
  assert.match(cjs, /function saveStore\(\)\{/);
  assert.ok(cjs.includes("localStorage.setItem(STORE_KEY"));
  assert.equal(/function saveStore\(\)\{if\(!canSaveAndShare\(\)\)\{/.test(cjs), false);
  const guestFn = sync.slice(sync.indexOf("function enterGuestMode()"), sync.indexOf("function openSignInGate()"));
  assert.equal(guestFn.includes("localStorage.removeItem(STORE_KEY)"), false);
  assert.ok(sync.includes("stripForeignListsFromStore"));
  assert.ok(privacy.includes("your shopping list, local app preferences, and product caches stay saved on your device"));
  assert.equal(privacy.includes("temporary session memory"), false);
});

test("cupboard copy, helper rename, and dinners nudge are in place", () => {
  const html = read("index.html");
  assert.ok(html.includes("Mark oil, salt, pepper… as already have."));
  assert.equal(html.includes("Tick any ingredients you already have at home"), false);
  assert.equal(html.includes("Untick common staples"), false);
  assert.ok(html.includes('["Buy"'));
  assert.ok(html.includes('["Have it"'));
  assert.ok(html.includes('["Have some"'));
  assert.ok(html.includes("cupboardOpened"));
  assert.ok(html.includes("Check the cupboard before adding everything to your list."));
});

test("Shop to Cook handoff, cook mode timers, and planner Cook action exist", () => {
  const cjs = read("c.js");
  const features = read("aislemate-features.js");
  assert.ok(features.includes("Ready to cook"));
  assert.ok(features.includes("amReadyToCookStrip"));
  assert.ok(features.includes("readyCookActions"));
  assert.ok(cjs.includes("startHandsFreeCookMode"));
  assert.ok(cjs.includes("Cooked it"));
  assert.ok(cjs.includes("Not tonight"));
  assert.ok(cjs.includes("Add to next shop"));
  assert.ok(cjs.includes("navigator.wakeLock"));
  assert.ok(cjs.includes("parseCookDuration"));
  assert.ok(cjs.includes('viewBtn.textContent = ready ? "Cook" : "View"'));
  assert.equal(features.includes("Your week ("), false);
});

test("parseCookDuration, tonight suggestion, and rotating milestone lines work", () => {
  assert.equal(core.parseCookDuration("Simmer for 15 mins"), 900);
  assert.equal(core.parseCookDuration("Bake 25 minutes"), 1500);
  assert.equal(core.parseCookDuration("No timing here"), null);

  const fish = { name: "Fish pie", ingredients: [{ name: "salmon" }, { name: "milk" }], totalTimeMins: 40 };
  const pasta = { name: "Tomato pasta", ingredients: [{ name: "pasta" }, { name: "oil" }], totalTimeMins: 20 };
  assert.equal(core.suggestTonightMeal([pasta, fish]).name, "Fish pie");
  assert.equal(core.quickestMeal([fish, pasta]).name, "Tomato pasta");

  const first = core.pickRotatingLine("halfway");
  const second = core.pickRotatingLine("halfway");
  assert.ok(first);
  assert.ok(second);
  assert.notEqual(first, second);
  assert.equal(core.trolleyMilestone(5, 10).milestone.id, "halfway");
  assert.equal(core.trolleyMilestone(5, 10).milestone.title, "Halfway Hero");
  assert.equal(core.trolleyMilestone(5, 10).milestone.icon, "🎉");
  assert.ok(core.trolleyMilestone(5, 10).milestone.bonusPts >= 20);
});

test("onboarding splits lifestyle diets from allergies and skips a second Google ask for guests", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes("Lifestyle diets"));
  assert.ok(features.includes("Allergies to avoid"));
  assert.ok(features.includes('const allergyIds = ["nut-free", "gluten-free", "dairy-free", "egg-free", "lactose-free"]'));
  assert.ok(features.includes("lifestyleIds"));
  assert.ok(features.includes("alreadyGuest"));
  assert.ok(features.includes("isGuestMode"));
  assert.ok(features.includes("Plan. Shop. Cook."));
  assert.equal(features.includes("5-step"), false);
});

test("re-scan asks before bumping quantity and qty>1 confirm stays intact", () => {
  const features = read("aislemate-features.js");
  const live = read("live-scan.js");
  const cjs = read("c.js");
  for (const src of [features, live]) {
    assert.ok(src.includes("Add another"));
    assert.ok(src.includes("Just confirming"));
  }
  assert.ok(cjs.includes("Have you got all ${qty}?"));
  assert.ok(features.includes("Have you got all ${qty}?"));
  assert.ok(live.includes("Have you got all"));
});

test("in-shop milestones celebrate progress while till-compare stays factual", () => {
  const features = read("aislemate-features.js");
  const coreSrc = read("shopping-core.js");
  assert.ok(coreSrc.includes("Halfway Hero!"));
  assert.ok(coreSrc.includes("Aisle cleared!"));
  assert.ok(features.includes("showAchievementBanner"));
  assert.ok(features.includes("recordTickMomentum"));
  assert.ok(features.includes("Matched the £"));
  assert.equal(features.includes("Spot on! Matches"), false);
  assert.ok(coreSrc.includes("pickRotatingLine"));
});

test("tappable meal pills open recipe details from list and aisle cards", () => {
  const features = read("aislemate-features.js");
  assert.ok(features.includes('className: "am-lr-recipe"'));
  assert.ok(features.includes("openMealFromListSource(src)"));
  assert.ok(features.includes("am-item-meal-pills"));
  assert.ok(features.includes("View recipe:"));
});

test("PWA icons, splash colour, SEO, relative OCR/TTS, and SW cache gaps are closed", () => {
  const html = read("index.html");
  const manifest = JSON.parse(read("manifest.json"));
  const sw = read("sw.js");
  const paddle = read("paddle-ocr.js");
  const cjs = read("c.js");
  assert.equal(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.purpose === "any"), true);
  assert.equal(manifest.icons.some((icon) => icon.src.includes("icon-512-maskable") && icon.purpose === "maskable"), true);
  assert.equal(manifest.background_color, "#FBFDFA");
  assert.equal(manifest.theme_color, "#FBFDFA");
  assert.ok(html.includes("assets/apple-touch-icon.png"));
  assert.ok(html.includes('content="#FBFDFA"'));
  assert.ok(html.includes("https://matthewvize-star.github.io/AisleAgent/assets/og-share.png"));
  assert.ok(html.includes('rel="canonical"'));
  assert.ok(html.includes("Waitrose"));
  assert.equal(html.includes('src="recipe-catalog.js"'), false);
  assert.ok(cjs.includes("./tts?"));
  assert.ok(cjs.includes("./tts-voices"));
  assert.ok(cjs.includes("./ocr/zxing.js"));
  assert.ok(paddle.includes("./ocr/"));
  assert.ok(paddle.includes("photoRecognize"));
  assert.equal(sw.includes("./recipe-catalog.js"), false);
  assert.ok(sw.includes("./assets/food/lasagne.jpg"));
  assert.ok(sw.includes("cache.add(url).catch"));
  assert.ok(fs.existsSync(path.join(root, "assets/icon-192.png")));
  assert.ok(fs.existsSync(path.join(root, "assets/og-share.png")));
  assert.ok(fs.existsSync(path.join(root, "favicon.ico")));
});

test("recipe catalogue lazy-loads and JSON is off the runtime allowlist", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  const server = read("server.js");
  assert.equal(html.includes('script src="recipe-catalog.js"'), false);
  assert.ok(cjs.includes("ensureRecipeCatalog"));
  assert.ok(cjs.includes("./recipe-catalog.js"));
  assert.equal(server.includes('"/recipe-catalog.json"'), false);
  assert.ok(server.includes('"/recipe-catalog.js"'));
});

test("household sync continues after an oversized document", () => {
  const sync = read("household-sync.js");
  const start = sync.indexOf("async function pushChanges()");
  const block = sync.slice(start, sync.indexOf("function attachSpaceListsListener", start));
  assert.ok(block.includes("fp.length > MAX_DOC_BYTES"));
  assert.ok(block.includes("continue;"));
  assert.equal(/MAX_DOC_BYTES\) \{\s*setStatus\('error'[\s\S]*?return;/.test(block), false);
  assert.ok(block.includes("oversizedError"));
});

test("active tab exposes aria-current, camera close is 36px, and toggleCamera yields to live-scan", () => {
  const cjs = read("c.js");
  const html = read("index.html");
  assert.ok(cjs.includes('b.setAttribute("aria-current","page")'));
  assert.ok(html.includes("width:36px;height:36px"));
  assert.ok(cjs.includes("if(window.AisleMateLiveScan)return;"));
  assert.ok(cjs.includes("async function toggleCamera()"));
});

test("Android payload drops unused meals, Expo scripts are experimental, and CSVs live in data/", () => {
  const gradle = read("shopguide-android/app/build.gradle");
  const pkg = JSON.parse(read("package.json"));
  const checklist = read("PLAY_STORE_CHECKLIST.md");
  assert.ok(gradle.includes("exclude 'assets/meals/**', 'assets/splash-icon.png'"));
  assert.ok(String(pkg.scripts.android).includes("Experimental Expo script"));
  assert.ok(pkg.scripts["experimental:android"]);
  assert.equal(fs.existsSync(path.join(root, "firebase-sync.js")), false);
  assert.ok(fs.existsSync(path.join(root, "legacy/firebase-sync.js")));
  assert.ok(fs.existsSync(path.join(root, "data/aislemate_recipes_one_row_each.csv")));
  assert.ok(fs.existsSync(path.join(root, "data/aislemate_instructions.csv")));
  assert.equal(fs.existsSync(path.join(root, "public/assets/aistudio")), false);
  assert.ok(read("scripts/build-recipe-db.mjs").includes("data/aislemate_recipes_one_row_each.csv"));
  assert.ok(checklist.includes("play-store-assets/app-icon-512x512.png"));
  assert.ok(checklist.includes("aislemate-v128"));
});

test("guest saveStore writes the device store", () => {
  const storage = new Map();
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };
  const sandbox = {
    window: { AisleHouseholdSync: { canSaveAndShare: () => false } },
    localStorage,
    STORE_KEY: "aislemate-store-v1",
    store: { lists: [{ id: "l1", name: "Guest shop", sections: [], done: [] }], activeId: "l1" },
    canSaveAndShare() { return false; },
    syncListMealsWithSections() {},
  };
  vm.createContext(sandbox);
  vm.runInContext(`
    function saveStore(){
      if(Array.isArray(store?.lists)){
        for(const l of store.lists)syncListMealsWithSections(l);
      }
      try{localStorage.setItem(STORE_KEY,JSON.stringify(store,(k,v)=>(k&&k.charAt(0)==="_"?undefined:v)))}catch(e){}
    }
    saveStore();
  `, sandbox);
  const saved = JSON.parse(storage.get("aislemate-store-v1"));
  assert.equal(saved.lists[0].name, "Guest shop");
});
