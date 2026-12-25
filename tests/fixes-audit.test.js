const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

function loadWindowScript(relPath) {
  const src = fs.readFileSync(path.join(root, relPath), "utf8");
  const w = {};
  new Function("window", src)(w);
  return w;
}

function extractHouseMeals(cjsSource) {
  const start = cjsSource.indexOf("const HOUSE_MEALS=[");
  const marker = "];\nconst MEAL_TERM_EXPANSIONS";
  let end = cjsSource.indexOf(marker, start);
  if (end < 0) {
    end = cjsSource.indexOf("\nconst HOUSE_MEALS_BY_ID", start);
  }
  if (end < 0) {
    end = cjsSource.indexOf("}));", start) + 3;
  }
  assert.ok(start >= 0 && end > start, "Could not locate HOUSE_MEALS in c.js");
  const slice = cjsSource.slice(start, end);
  return new Function("ShoppingCore", "HOUSE_MEAL_PHOTOS", `${slice}; return HOUSE_MEALS;`)(core, {});
}

test("Fix #1 (P0): dietary filter blocks Carbonara and unknown ingredients across recipes & planner, showing Always check the label", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const houseMeals = extractHouseMeals(cjs);

  const carbonara = houseMeals.find((m) => /carbonara/i.test(m.name));
  assert.ok(carbonara, "Carbonara built-in meal should exist");

  // With Vegan + Gluten-free + Dairy-free, Carbonara MUST be rejected
  const carbEval = core.applyDietaryRestrictions(carbonara, ["vegan", "gluten-free", "dairy-free"]);
  assert.equal(carbEval.allowed, false);
  assert.equal(carbEval.status, "unsafe");
  assert.ok(carbEval.violations.includes("Vegan"));
  assert.ok(carbEval.violations.includes("Gluten-free"));
  assert.ok(carbEval.violations.includes("Dairy-free"));
  assert.match(carbEval.checkLabelNote, /Always check the label/i);

  // Unknown ingredients cannot be claimed suitable when a dietary requirement is active
  const mysteryMeal = { id: "mystery", name: "Chef Special", ingredients: [{ name: "zxq99 mystery seasoning" }] };
  const mysteryEval = core.applyDietaryRestrictions(mysteryMeal, ["vegan"]);
  assert.equal(mysteryEval.allowed, false);
  assert.equal(mysteryEval.status, "unknown");
  assert.deepEqual(mysteryEval.unknownIngredients, ["zxq99 mystery seasoning"]);

  // rankRecipes filters out Carbonara and keeps only compliant built-in meals
  const ranked = core.rankRecipes(houseMeals, {}, ["vegan", "gluten-free", "dairy-free"]);
  assert.equal(ranked.some((m) => /carbonara/i.test(m.name)), false);

  // Built-in ingredients across HOUSE_MEALS resolve in allergen lookup (none silently left unknown)
  for (const meal of houseMeals) {
    for (const ing of meal.ingredients || []) {
      const info = core.getIngredientAllergens(ing.name);
      assert.equal(info.known, true, `Built-in ingredient "${ing.name}" in "${meal.name}" should be allergen-tagged`);
    }
  }

  // UI wires shared filter across Recipes, search, planner, showRecipe, and Add confirmation, with visible label note
  assert.ok(cjs.includes("evaluateMealDietary"));
  assert.ok(cjs.includes("formatDietaryWarning"));
  assert.ok(cjs.includes("Always check the label"));
  assert.ok(html.includes('id="recipeDietaryWarning"'));
  assert.ok(html.includes('id="recipeLabelNote"'));
  assert.ok(html.includes('id="weekLabelNote"'));
  assert.ok(!/\.meal-panel\s+\.catalog-note\s*\{[^}]*display:\s*none/.test(html), "catalog-note in meal-panel must remain visible");
  assert.ok(features.includes("if (!evalRes.allowed)"));
});

test("Fix #2 (P0): pack-size pricing prices 6 eggs as 1 pack (£2.69) and bananas x6 as 1 pack (£1.39)", () => {
  const pricesCtx = loadWindowScript("prices.js");
  const priceItems = pricesCtx.PRICES.items;

  assert.equal(priceItems.eggs.packSize, 6);
  assert.equal(priceItems.eggs.price, 2.69);
  assert.equal(priceItems.banana.packSize, 6);
  assert.equal(priceItems.banana.price, 1.39);

  const eggsEntry = priceItems.eggs;
  const bananaEntry = priceItems.banana;

  const sixEggsPacks = core.calculatePackCount({ name: "Eggs", qty: 6, unit: "each" }, eggsEntry);
  assert.equal(sixEggsPacks, 1);
  assert.equal(Number((sixEggsPacks * eggsEntry.price).toFixed(2)), 2.69);

  const twelveEggsPacks = core.calculatePackCount({ name: "Eggs", qty: 12, unit: "each" }, eggsEntry);
  assert.equal(twelveEggsPacks, 2);

  const sixBananasPacks = core.calculatePackCount({ name: "Bananas", qty: 6, unit: "each" }, bananaEntry);
  assert.equal(sixBananasPacks, 1);
  assert.equal(Number((sixBananasPacks * bananaEntry.price).toFixed(2)), 1.39);

  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(features.includes("ShoppingCore.calculatePackCount"));
  assert.ok(html.includes("ShoppingCore.calculatePackCount"));
});

test("Fix #3, #4, #5, #6 (P1): trailing x 9 quantity, 2 tins beans -> cupboard, dictionary additions, and typo matching", () => {
  // #3: "toilet roll x 9" / "toilet roll x9" / "bananas x6"
  const trSpaced = core.parseIngredient("toilet roll x 9");
  assert.equal(trSpaced.name, "toilet roll");
  assert.equal(trSpaced.qty, 9);
  assert.equal(trSpaced.unit, "each");

  const trCompact = core.parseIngredient("toilet roll x9");
  assert.equal(trCompact.name, "toilet roll");
  assert.equal(trCompact.qty, 9);

  const banQty = core.parseIngredient("bananas x6");
  assert.equal(banQty.name, "bananas");
  assert.equal(banQty.qty, 6);

  const voiceList = core.parseVoiceInput("toilet roll x 9");
  assert.equal(voiceList.length, 1);
  assert.equal(voiceList[0].name.toLowerCase(), "toilet roll");
  assert.equal(voiceList[0].qty, 9);
  assert.equal(voiceList.some((it) => /^x\s*9$/i.test(it.name)), false);

  // #4: "2 tins beans" -> cupboard ("tins"), never fruit
  const beansParsed = core.parseIngredient("2 tins beans");
  assert.equal(beansParsed.qty, 2);
  assert.equal(beansParsed.unit, "tin");
  assert.equal(beansParsed.name, "beans");
  assert.equal(core.assignAisle(beansParsed.name, [], beansParsed.unit), "cupboard");
  assert.equal(core.assignAisle("baked beans"), "cupboard");
  assert.equal(core.assignAisle("green beans"), "fruit");

  // #5: expanded category dictionary
  assert.equal(core.assignAisle("satsumas"), "fruit");
  assert.equal(core.assignAisle("sellotape"), "house");
  assert.equal(core.assignAisle("firelighters"), "house");

  // #6: typo matching
  assert.equal(core.assignAisle("bannanas"), "fruit");
  const typo = core.suggestTypoCorrection("bannanas");
  assert.ok(typo);
  assert.equal(typo.suggestion, "Bananas");
  assert.equal(typo.aisleId, "fruit");
  assert.equal(core.suggestTypoCorrection("bananas"), null);
});

test("Fix #7 (P1): fresh install starts completely blank with required list naming and optional templates", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  const start = cjs.indexOf("function christmasSections()");
  const loadStart = cjs.indexOf("function loadStore()");
  const loadEnd = cjs.indexOf("function saveStore()", loadStart);
  assert.ok(start >= 0 && loadStart > start && loadEnd > loadStart);

  // Verify fresh install starts completely blank with no default list and no Christmas seed
  const loadStoreSlice = cjs.slice(loadStart, loadEnd);
  assert.ok(loadStoreSlice.includes('activeId:"",lists:[],noListSelected:true'));
  assert.ok(!loadStoreSlice.includes("christmasSections()"));
  assert.ok(!loadStoreSlice.includes("Christmas shop"));

  // Verify creating a list requires a non-empty trimmed name (no silent "New list" fallback)
  const createStart = cjs.indexOf("function createShoppingList(");
  const createEnd = cjs.indexOf("function findExistingTemplateList(", createStart);
  const createSlice = cjs.slice(createStart, createEnd);
  assert.ok(createSlice.includes("if(!name)return null;"));
  assert.ok(!createSlice.includes('||"New list"'));

  // Verify no hardcoded Christmas shop quick-load buttons clutter main empty views
  assert.ok(!features.includes("Load Christmas shop (27 items)"));
  assert.ok(!features.includes("amChristmasTemplateBtn"));
  assert.ok(features.includes("Start your first list"));
  assert.ok(features.includes("Your new list starts blank."));
  assert.ok(features.includes("Create blank list"));

  // Verify optional template helpers remain available in Templates browser
  assert.ok(cjs.includes("function loadListTemplate(templateId,opts={})"));
  assert.ok(cjs.includes('id:"weekly-essentials"'));
});

test("Fix #9 & #10 (P2): >=48px tap targets, transparent checkbox hit area, and wrapping non-clipped header", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  // 48px checkboxes & touch targets in both index.html and aislemate-features.js
  assert.match(html, /input\[type=checkbox\][^{]*\{[^}]*width:\s*48px[^}]*height:\s*48px/);
  assert.match(features, /input\[type=checkbox\]\{[^}]*width:48px!important;height:48px!important[^}]*background:transparent!important/);
  assert.match(html, /\.qty-btn\s*\{[^}]*min-width:\s*48px[^}]*min-height:\s*48px/);
  assert.match(html, /\.mode-bar button\s*\{[^}]*min-height:\s*48px/);

  // Header wrap & non-clipped #listName
  assert.match(html, /\.header-inner\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(html, /#listName\s*\{[^}]*white-space:\s*normal[^}]*overflow:\s*visible[^}]*text-overflow:\s*clip/);
  assert.match(features, /\.header-inner\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(features, /#listName[^{]*\{[^}]*white-space:\s*normal!important;overflow:\s*visible!important/);
});

test("Fix #11 (P2): collapsible, on-demand food preferences categories", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const fnStart = cjs.indexOf("function renderPreferenceCategories");
  const fnEnd = cjs.indexOf("function refreshMealsForDietaryChange", fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart);
  const fn = cjs.slice(fnStart, fnEnd);

  assert.ok(fn.includes("const populateCategory=()=>{"));
  assert.ok(fn.includes('category.addEventListener("toggle",()=>{if(category.open)populateCategory()})'));
  assert.ok(fn.includes("if(needle){category.open=true;populateCategory()}"));
});

test("Fix #12 (P2): optional points, trophy and confetti setting + prefers-reduced-motion support", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  assert.ok(cjs.includes('if(typeof store.showCelebrations!=="boolean")store.showCelebrations=true'));
  assert.ok(features.includes("function prefersReducedMotion()"));
  assert.ok(features.includes("function isCelebrationsEnabled()"));
  assert.ok(features.includes("if (!isCelebrationsEnabled() || prefersReducedMotion()) return;"));
  assert.ok(features.includes("const trophyNode = isCelebrationsEnabled() && runStats && allItems.length > 0"));
  assert.ok(features.includes('id: "amCelebrationsSwitch"'));
  assert.ok(features.includes("@media(prefers-reduced-motion:reduce)"));
});

test("List templates: UI placement, editable templates, confirmation before fresh overwrite, and active list switch", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  // UI entry points in More tab, Your lists, List Chooser, and Editor dialogs
  assert.ok(html.includes('id="chooserBrowseTemplates"'));
  assert.ok(features.includes('id: "amTemplatesDialog"'));
  assert.ok(features.includes('id: "amTemplateEditDialog"'));
  assert.ok(features.includes('"amTemplatesDetails"'));
  assert.ok(features.includes("Save & load fresh"));

  // Extract pure template management functions from c.js and exercise them in an isolated sandbox
  const fnStart = cjs.indexOf("const AISLE_TEMPLATE=[");
  const fnEnd = cjs.indexOf("const STORE_KEY=", fnStart);
  const storeFnStart = cjs.indexOf("function normalizeTemplateItemsMap(");
  const storeFnEnd = cjs.indexOf("function activeList()", storeFnStart);
  const loadStart = cjs.indexOf("function findExistingTemplateList(");
  const loadEnd = cjs.indexOf("function renderListChooser()", loadStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart && storeFnStart > fnEnd && storeFnEnd > storeFnStart && loadStart > storeFnEnd && loadEnd > loadStart);

  const confirmCalls = [];
  const dispatchedEvents = [];
  const store = {
    activeId: "list-1",
    lists: [
      { id: "list-1", name: "My shopping list", storeId: "tesco", meals: [], sections: [], done: [], aisleVersion: 3 },
    ],
    templateOverrides: {},
    customTemplates: [],
  };

  const sandboxCode = `
    ${cjs.slice(fnStart, fnEnd)}
    let aisleIndex = 0;
    let selectedSupermarket = "tesco";
    const window = {
      _amConfirm: (title, msg, confirmLabel, onConfirm, danger) => {
        __confirmCalls.push({ title, msg, confirmLabel, onConfirm, danger });
      },
      dispatchEvent: (ev) => __events.push(ev),
    };
    const CustomEvent = function(type, init) { return { type, detail: init?.detail }; };
    const saveStore = () => {};
    const resortAisles = () => {};
    const clearScan = () => {};
    const setGuide = () => {};
    const renderListsManager = () => {};
    const updateHeader = () => {};
    const renderFullList = () => {};
    const refreshCurrent = () => {};
    const showList = () => {};
    const activeList = () => store.lists.find((l) => l.id === store.activeId) || store.lists[0];
    ${cjs.slice(storeFnStart, storeFnEnd)}
    ${cjs.slice(loadStart, loadEnd)}
    return { getListTemplates, saveListTemplate, resetOrDeleteTemplate, saveListAsTemplate, loadListTemplate };
  `;

  const api = new Function("store", "__confirmCalls", "__events", sandboxCode)(store, confirmCalls, dispatchedEvents);

  // 1) Editing a built-in template persists and changes loaded items
  const sunday = api.getListTemplates().find((t) => t.id === "sunday-roast");
  assert.ok(sunday);
  const edited = api.saveListTemplate({
    id: "sunday-roast",
    name: "Sunday roast",
    description: sunday.description,
    items: { ...sunday.items, treats: [{ name: "Mint Viennetta", qty: 1 }] },
  });
  assert.equal(edited.customized, true);

  // 2) Loading a template that doesn't exist yet creates it immediately and switches activeId
  const firstLoad = api.loadListTemplate("sunday-roast");
  assert.equal(firstLoad.loaded, true);
  assert.equal(firstLoad.overwritten, false);
  assert.equal(store.activeId, "sunday-roast");
  const roastList = store.lists.find((l) => l.id === "sunday-roast");
  assert.ok(roastList);
  assert.ok(roastList.sections.find((s) => s.id === "treats").items.some((i) => i.name === "Mint Viennetta"));

  // 3) Mutate & tick items on the loaded list, switch away to list-1, then load the template again:
  // MUST ask for confirmation FIRST before overwriting or switching
  roastList.done = ["meat::Whole chicken"];
  roastList.sections.find((s) => s.id === "other").items.push({ name: "Extra candle", qty: 1 });
  store.activeId = "list-1";

  const secondLoad = api.loadListTemplate("sunday-roast");
  assert.equal(secondLoad.pendingConfirmation, true);
  assert.equal(confirmCalls.length, 1);
  assert.match(confirmCalls[0].title, /Overwrite/);
  // Before user confirms: existing items, ticks, and activeId remain untouched
  assert.equal(store.activeId, "list-1");
  assert.deepEqual(roastList.done, ["meat::Whole chicken"]);
  assert.equal(roastList.sections.find((s) => s.id === "other").items.length, 1);

  // Confirm overwrite -> resets fresh (no ticks, no extra item, keeps edited template item) & switches activeId!
  confirmCalls[0].onConfirm();
  assert.equal(store.activeId, "sunday-roast");
  assert.deepEqual(roastList.done, []);
  assert.equal(roastList.sections.find((s) => s.id === "other").items.length, 0);
  assert.ok(roastList.sections.find((s) => s.id === "treats").items.some((i) => i.name === "Mint Viennetta"));

  // 4) Custom template creation + saveListAsTemplate + delete
  const customSaved = api.saveListAsTemplate(roastList, "Family roast");
  assert.equal(customSaved.builtIn, false);
  assert.ok(api.getListTemplates().some((t) => t.name === "Family roast"));
  api.resetOrDeleteTemplate(customSaved.id);
  assert.equal(api.getListTemplates().some((t) => t.name === "Family roast"), false);
});

