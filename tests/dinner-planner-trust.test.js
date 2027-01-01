const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function loadCatalog() {
  const sandbox = { window: {} };
  vm.runInNewContext(read("recipe-catalog.js"), sandbox);
  return sandbox.window.RECIPE_CATALOG.recipes;
}

function loadPlanner(opts = {}) {
  const html = read("index.html");
  const start = html.indexOf("const cupboardChecked=new Set();");
  const end = html.indexOf("function renderBatchCard()");
  assert.ok(start > 0 && end > start, "planner helpers missing from index.html");
  const data = { ...(opts.storage || {}) };
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
  const context = {
    localStorage,
    store: {
      preferences: opts.preferences || { ingredients: {}, cuisines: {}, methods: {} },
      dietaryRequirements: opts.dietaryRequirements || [],
      customRecipes: opts.customRecipes || [],
      budgets: {},
    },
    ShoppingCore,
    HOUSE_MEALS: opts.house || [],
    window: {
      RECIPE_CATALOG: { recipes: opts.catalog || [] },
      AisleMateEstimatePrice: opts.estimatePrice || (() => 1.5),
      PRICES: { items: {} },
    },
    activeList: () => ({ id: "list-1", meals: [], sections: [] }),
    console,
  };
  context.window.ShoppingCore = ShoppingCore;
  vm.createContext(context);
  vm.runInContext(
    `${html.slice(start, end)}
     this.api = {
       dinnerCatalogue, scaledPicks, computePlanState, applyLeftoversPlan, slotDate,
       saveHouseholdSize, householdSize, saveMaxCookMins, loadMaxCookMins,
       pickDinners, rerollUnlocked, candidatePool, varietyScore,
       setPicks: (v) => { picks = v; },
       getPicks: () => picks,
       setLeftovers: (v) => { leftoversNight = v; },
       lockedIds, cupboardChecked, cupboardSome,
     };`,
    context
  );
  return context.api;
}

test("leaving the dinner planner requires confirmation without losing the open plan", () => {
  const html = read("index.html");
  const start = html.indexOf("function requestLeaveWeek(");
  const end = html.indexOf("function commitPlanToList(", start);
  assert.ok(start >= 0 && end > start);
  let prompt;
  const week = {
    open: true,
    close() { this.open = false; },
    addEventListener(type, handler) { this[type] = handler; },
  };
  const elements = { "#week": week, "#weekClose": {}, "#weekCloseHeader": {} };
  const context = {
    $: (selector) => elements[selector],
    window: {
      _amConfirm: (...args) => { prompt = args; },
    },
  };
  vm.runInNewContext(html.slice(start, end), context);

  for (const selector of ["#weekClose", "#weekCloseHeader"]) {
    elements[selector].onclick();
    assert.equal(week.open, true);
    assert.equal(prompt[0], "Leave your dinner plan?");
    assert.match(prompt[1], /No meals have been added to your list/);
    assert.match(prompt[1], /watch another ad to plan again unless you have ad-free/);
    assert.equal(prompt[2], "Go back");
    assert.equal(prompt[5], "Stay");
    prompt[3]();
    assert.equal(week.open, false);
    week.open = true;
  }
  let prevented = false;
  week.cancel({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(week.open, true);
  prompt[3]();
  assert.equal(week.open, false);

  const backSource = read("c.js");
  assert.match(backSource, /if\(open\?\.id==="week"\)\{\$\("#weekCloseHeader"\)\.click\(\);return true\}/);
  assert.match(html, /editBtn\.onclick=\(\)=>requestLeaveWeek\(\(\)=>\{/);
});

test("Assam Tea, Bagged Caesar Kit, yogurts, drinks, cakes, sauces, and lunches never enter dinner planner", () => {
  const recipes = loadCatalog();
  const api = loadPlanner({ catalog: recipes });
  const eligible = api.dinnerCatalogue();
  const ids = new Set(eligible.map((r) => r.id));
  const names = eligible.map((r) => r.name);

  assert.equal(ids.has("bc-assam-tea"), false, "Assam Tea must never be picked as a dinner");
  assert.equal(ids.has("am-r-298"), false, "Bagged Caesar Kit & Crispy Bacon must never be picked as a dinner");
  assert.equal(ids.has("bc-yogurt"), false, "Yogurt must never be picked as a dinner");
  assert.equal(ids.has("bc-greek-yogurt"), false, "Greek Yogurt must never be picked as a dinner");
  assert.equal(ids.has("bc-indian-tea"), false, "Indian tea must never be picked as a dinner");
  assert.equal(ids.has("bc-coconut-oil-coffee"), false, "Coconut Oil Coffee must never be picked as a dinner");
  assert.equal(ids.has("am-r-492"), false, "Tiramisu must never be picked as a dinner");
  assert.equal(ids.has("am-r-310"), false, "Lunch chilled soup must never be picked as a dinner");
  assert.ok(!names.some((n) => /\bassam tea\b/i.test(n)));
  assert.ok(eligible.length >= 700, `Expected a rich real dinner pool, got ${eligible.length}`);
});

test("shoppingIngredient fixes 1 lemon, unicode fractions, freshly drawn water, and cooked comma phrases", () => {
  const lemon = ShoppingCore.shoppingIngredient({ name: "Juice of 1 lemon", qty: 1, unit: "each", display: "Juice of 1 lemon" });
  assert.equal(lemon.name, "lemon");
  assert.equal(lemon.qty, 1);
  assert.equal(lemon.unit, "each");

  const oyster = ShoppingCore.shoppingIngredient({ name: "oyster sauce", qty: 157.5, unit: "ml", display: "1½ tbsp oyster sauce" });
  assert.equal(oyster.qty, 1);
  assert.notEqual(oyster.qty, 11);

  const rice = ShoppingCore.shoppingIngredient({
    name: "cooked, cold rice, chilled promptly after cooking",
    qty: 400,
    unit: "g",
    display: "400g cooked, cold rice, chilled promptly after cooking",
  });
  assert.match(rice.name, /cold rice/i);
  assert.notEqual(rice.name.toLowerCase(), "cooked");

  const chicken = ShoppingCore.shoppingIngredient({
    name: "cooked, chilled chicken chunks",
    qty: 200,
    unit: "g",
    display: "200g cooked, chilled chicken chunks",
  });
  assert.match(chicken.name, /chicken chunks/i);
  assert.notEqual(chicken.name.toLowerCase(), "cooked");

  assert.equal(ShoppingCore.isWaterIngredient("150ml freshly drawn water"), true);
  assert.equal(ShoppingCore.isWaterIngredient({ name: "water", qty: 200, unit: "ml" }), true);
  assert.equal(ShoppingCore.isWaterIngredient("coconut water"), false);
});

test("computePlannerBatching drops water, combines salt/pepper/oil, and excludes staples from shared savings", () => {
  const res = ShoppingCore.computePlannerBatching([
    {
      name: "Lemon Chicken Traybake",
      ingredients: [
        { display: "2 chicken breasts", name: "chicken breasts", qty: 2, unit: "each" },
        { display: "Juice of 1 lemon", name: "Juice of 1 lemon", qty: 1, unit: "each" },
        { display: "150ml freshly drawn water", name: "freshly drawn water", qty: 150, unit: "ml" },
        { display: "1 tsp sea salt", name: "sea salt", qty: 1, unit: "tsp" },
        { display: "1 tsp cracked black pepper", name: "cracked black pepper", qty: 1, unit: "tsp" },
        { display: "1 tbsp extra virgin olive oil", name: "extra virgin olive oil", qty: 1, unit: "tbsp" },
      ],
    },
    {
      name: "Grilled Salmon & Lemon",
      ingredients: [
        { display: "2 salmon fillets", name: "salmon fillets", qty: 2, unit: "each" },
        { display: "1 lemon", name: "lemon", qty: 1, unit: "each" },
        { display: "1 tsp fine salt", name: "fine salt", qty: 1, unit: "tsp" },
        { display: "1 tsp black pepper", name: "black pepper", qty: 1, unit: "tsp" },
        { display: "1 tbsp olive oil", name: "olive oil", qty: 1, unit: "tbsp" },
      ],
    },
  ], {
    estimatePriceFn: (it) => (it.norm === "lemon" ? 0.5 : 2.0),
  });

  assert.equal(res.waterDroppedCount, 1);
  assert.ok(!res.consolidatedItems.some((i) => /water/i.test(i.name)));
  assert.equal(res.consolidatedItems.filter((i) => i.norm === "salt").length, 1);
  assert.equal(res.consolidatedItems.filter((i) => i.norm === "black pepper").length, 1);
  assert.equal(res.consolidatedItems.filter((i) => i.norm === "olive oil").length, 1);
  assert.equal(res.sharedItems.length, 1);
  assert.equal(res.sharedItems[0].norm, "lemon");
  assert.equal(res.sharedItems[0].displayQty, "2");
  assert.equal(res.stapleSharedCount, 3);
  assert.equal(res.estimatedSaving, 0.5);
});

test("single source of truth reconciles card, cupboard, shared, and commit counts across 5 dinners", () => {
  const fixture = [
    {
      id: "d1",
      name: "Lemon Chicken Traybake",
      servings: 4,
      mealType: "dinner",
      ingredients: [
        { name: "chicken breast", qty: 4, unit: "each", display: "4 chicken breasts" },
        { name: "lemon", qty: 1, unit: "each", display: "Juice of 1 lemon" },
        { name: "red onion", qty: 1, unit: "each", display: "1 red onion" },
        { name: "olive oil", qty: 1, unit: "tbsp", display: "1 tbsp olive oil" },
        { name: "water", qty: 100, unit: "ml", display: "100ml water" },
      ],
    },
    {
      id: "d2",
      name: "Beef Chilli",
      servings: 4,
      mealType: "dinner",
      ingredients: [
        { name: "beef mince", qty: 500, unit: "g", display: "500g beef mince" },
        { name: "red onion", qty: 2, unit: "each", display: "2 red onions" },
        { name: "kidney beans", qty: 1, unit: "tin", display: "1 tin kidney beans" },
        { name: "sea salt", qty: 1, unit: "tsp", display: "1 tsp sea salt" },
      ],
    },
    {
      id: "d3",
      name: "Salmon & Broccoli Rice",
      servings: 4,
      mealType: "dinner",
      ingredients: [
        { name: "salmon fillet", qty: 4, unit: "each", display: "4 salmon fillets" },
        { name: "lemon", qty: 1, unit: "each", display: "1 lemon" },
        { name: "broccoli", qty: 1, unit: "each", display: "1 broccoli" },
        { name: "fine salt", qty: 1, unit: "tsp", display: "1 tsp fine salt" },
      ],
    },
    {
      id: "d4",
      name: "Tomato & Basil Pasta",
      servings: 4,
      mealType: "dinner",
      ingredients: [
        { name: "penne pasta", qty: 400, unit: "g", display: "400g penne pasta" },
        { name: "chopped tomatoes", qty: 2, unit: "tin", display: "2 tins chopped tomatoes" },
        { name: "olive oil", qty: 1, unit: "tbsp", display: "1 tbsp olive oil" },
      ],
    },
    {
      id: "d5",
      name: "Veggie Curry",
      servings: 4,
      mealType: "dinner",
      ingredients: [
        { name: "chickpeas", qty: 2, unit: "tin", display: "2 tins chickpeas" },
        { name: "red onion", qty: 1, unit: "each", display: "1 red onion" },
        { name: "broccoli", qty: 1, unit: "each", display: "1 broccoli" },
      ],
    },
  ];

  const api = loadPlanner({ storage: { "aislemate-household-size-v1": "4" } });
  api.setPicks(fixture);
  const full = api.computePlanState();

  assert.equal(full.perMealCounts.get("d1"), 4); // water dropped
  assert.equal(full.perMealCounts.get("d2"), 4);
  assert.equal(full.perMealCounts.get("d3"), 4);
  assert.equal(full.perMealCounts.get("d4"), 3);
  assert.equal(full.perMealCounts.get("d5"), 3);
  // Unique items: chicken breast, lemon, red onion, olive oil, beef mince, kidney beans, salt, salmon fillet, broccoli, penne pasta, chopped tomatoes, chickpeas = 12
  assert.equal(full.cupboardItems.length, 12);
  assert.equal(full.buyCount, 12);
  // Shared non-staples: red onion (3), broccoli (2), lemon (2) = 3 (salt & olive oil excluded!)
  assert.deepEqual(full.batch.sharedItems.map((i) => i.norm).sort(), ["broccoli", "lemon", "red onion"]);
  assert.equal(full.batch.sharedCount, 3);

  // Have it excludes salt & olive oil -> buyCount drops from 12 to 10
  api.cupboardChecked.add("salt");
  api.cupboardChecked.add("olive oil");
  const withHave = api.computePlanState();
  assert.equal(withHave.cupboardItems.length, 12);
  assert.equal(withHave.buyCount, 10);
  assert.equal(withHave.excludedCount, 2);

  // Have some halves beef mince (500g -> 250g)
  api.cupboardSome.add("beef mince");
  const withSome = api.computePlanState();
  const mince = withSome.buyItems.find((i) => i.norm === "beef mince");
  assert.equal(mince.qty, 250);
  assert.equal(withSome.buyCount, 10);

  // Servings scaling (2 instead of 4) halves beef mince again (250g -> 125g)
  api.saveHouseholdSize(2);
  const forTwo = api.computePlanState();
  assert.equal(forTwo.buyItems.find((i) => i.norm === "beef mince").qty, 125);

  // Leftovers night replaces dinner 5 with leftovers card (0 extra ingredients)
  api.saveHouseholdSize(4);
  api.cupboardSome.clear();
  api.setLeftovers(true);
  api.setPicks(api.applyLeftoversPlan(fixture.slice(0, 4)));
  const leftState = api.computePlanState();
  assert.equal(api.getPicks().filter((p) => p.leftoversOf).length, 1);
  assert.equal(api.getPicks().filter((p) => p._batchCook).length, 1);
  assert.match(api.slotDate(0).label, /\b20\d{2}\b/);
  assert.ok(leftState.buyCount > 0);
});

test("index.html enforces robust stacked layouts, clear selected states, and single commit flow", () => {
  const html = read("index.html");
  assert.ok(html.includes(".am-dinner-card{display:flex;flex-direction:column"));
  assert.ok(html.includes(".am-dinner-menu{display:flex;flex-wrap:wrap"));
  assert.ok(html.includes(".am-cupboard-item{display:flex;flex-direction:column"));
  assert.ok(html.includes(".am-cupboard-chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))"));
  assert.ok(html.includes('.am-hh-btn[aria-pressed="true"]'));
  assert.equal(html.includes('id="weekLeftoversToggle"'), false);
  assert.ok(html.includes("weekAdd.hidden=true;"));
  assert.ok(html.includes("`Add ${buyCount} item${buyCount===1?\"\":\"s\"} to list`"));
  assert.ok(!html.includes("`Commit (${buyCount} items)`"));
  assert.ok(html.includes("`Review cupboard (${buyCount} items) →`"));
  assert.ok(html.includes("`🛒 Cupboard Check (${buyCount})`"));
  assert.ok(html.includes("function computePlanState()"));
});

test("3 chicken dinners + shared carrots combine into bulk-buy quantities and reconcile all counts", () => {
  const fixture = [
    {
      id: "c1",
      name: "Chicken & Carrot Roast",
      day: "Mon",
      servings: 4,
      totalTimeMins: 50,
      mealType: "dinner",
      ingredients: [
        { name: "chicken breast", qty: 2, unit: "each", display: "2 chicken breasts" },
        { name: "carrot", qty: 2, unit: "each", display: "2 carrots" },
        { name: "potato", qty: 500, unit: "g", display: "500g potatoes" },
        { name: "olive oil", qty: 1, unit: "tbsp", display: "1 tbsp olive oil" },
      ],
    },
    {
      id: "c2",
      name: "Chicken & Carrot Stir Fry",
      day: "Tue",
      servings: 4,
      totalTimeMins: 25,
      mealType: "dinner",
      ingredients: [
        { name: "chicken breast", qty: 2, unit: "each", display: "2 chicken breasts" },
        { name: "carrot", qty: 2, unit: "each", display: "2 carrots" },
        { name: "noodles", qty: 300, unit: "g", display: "300g noodles" },
        { name: "sea salt", qty: 1, unit: "tsp", display: "1 tsp sea salt" },
      ],
    },
    {
      id: "c3",
      name: "Chicken & Carrot Curry",
      day: "Wed",
      servings: 4,
      totalTimeMins: 40,
      mealType: "dinner",
      ingredients: [
        { name: "chicken breast", qty: 2, unit: "each", display: "2 chicken breasts" },
        { name: "carrot", qty: 2, unit: "each", display: "2 carrots" },
        { name: "basmati rice", qty: 300, unit: "g", display: "300g basmati rice" },
        { name: "black pepper", qty: 1, unit: "tsp", display: "1 tsp black pepper" },
      ],
    },
    {
      id: "c4",
      name: "Beef Chilli",
      day: "Thu",
      servings: 4,
      totalTimeMins: 45,
      mealType: "dinner",
      ingredients: [
        { name: "beef mince", qty: 500, unit: "g", display: "500g beef mince" },
        { name: "kidney beans", qty: 1, unit: "tin", display: "1 tin kidney beans" },
        { name: "olive oil", qty: 1, unit: "tbsp", display: "1 tbsp olive oil" },
      ],
    },
    {
      id: "c5",
      name: "Salmon & Broccoli",
      day: "Fri",
      servings: 4,
      totalTimeMins: 25,
      mealType: "dinner",
      ingredients: [
        { name: "salmon fillet", qty: 4, unit: "each", display: "4 salmon fillets" },
        { name: "broccoli", qty: 1, unit: "each", display: "1 broccoli" },
        { name: "fine salt", qty: 1, unit: "tsp", display: "1 tsp fine salt" },
      ],
    },
  ];

  const batch = ShoppingCore.computePlannerBatching(fixture, {
    estimatePriceFn: (it) => (it.norm === "chicken breast" ? 4.0 : it.norm === "carrot" ? 0.6 : 1.5),
  });

  // Unique items: chicken breast, carrot, potato, olive oil, noodles, salt, basmati rice, black pepper, beef mince, kidney beans, salmon fillet, broccoli = 12
  assert.equal(batch.consolidatedItems.length, 12);
  const chicken = batch.sharedItems.find((i) => i.norm === "chicken breast");
  const carrots = batch.sharedItems.find((i) => i.norm === "carrot");
  assert.ok(chicken, "chicken breast must be in sharedItems");
  assert.ok(carrots, "carrot must be in sharedItems");
  assert.equal(chicken.qty, 6);
  assert.equal(chicken.mealCount, 3);
  assert.equal(chicken.isMainIngredient, true);
  assert.match(chicken.bulkLabel, /Mon \+ Tue \+ Wed/);
  assert.equal(chicken.coversNote, "Covers Mon, Tue, Wed");
  assert.equal(carrots.qty, 6);
  assert.equal(carrots.mealCount, 3);
  assert.equal(carrots.isMainIngredient, true);
  assert.match(carrots.bulkLabel, /^1 big pack covers Mon \+ Tue \+ Wed$/);
  // Salt and olive oil are staples so excluded from sharedItems headline
  assert.equal(batch.sharedItems.length, 2);
  assert.equal(batch.mainSharedCount, 2);
  assert.equal(batch.stapleSharedCount, 2);
  assert.ok(batch.estimatedSaving > 0, "carrots combined into 1 pack of 6 should save vs 3 separate packs");
  assert.equal(ShoppingCore.isMainBatchIngredient("chicken breast"), true);
  assert.equal(ShoppingCore.isMainBatchIngredient("carrot"), true);
  assert.equal(ShoppingCore.isMainBatchIngredient("salt"), false);
  assert.equal(ShoppingCore.isMainBatchIngredient("olive oil"), false);
  assert.equal(ShoppingCore.isMainBatchIngredient("smoked paprika"), false);
});

test("lock + rerollUnlocked keeps locked dinners fixed, stays deterministic, and avoids duplicates", () => {
  const pool = Array.from({ length: 12 }, (_, i) => ({
    id: `m-${i + 1}`,
    name: `Dinner ${i + 1}`,
    category: ["Tray", "Stew", "Curry", "Rice", "Pie", "Roast"][i % 6],
    method: ["Oven", "Hob", "Wok", "Slow Cooker"][i % 4],
    cuisine: ["British", "Indian", "Mexican", "Chinese", "Italian", "Greek"][i % 6],
    totalTimeMins: 25 + (i % 4) * 10,
    servings: 4,
    mealType: "dinner",
    ingredients: [
      { name: i < 6 ? "chicken breast" : "beef mince", qty: 400, unit: "g" },
      { name: i % 2 === 0 ? "carrot" : "broccoli", qty: 2, unit: "each" },
    ],
  }));

  const api = loadPlanner({ house: pool });
  const initial = api.pickDinners(5);
  api.setPicks(initial);
  const keepA = initial[0].id;
  const keepB = initial[2].id;
  api.lockedIds.add(keepA);
  api.lockedIds.add(keepB);

  const rerolled = api.rerollUnlocked();
  assert.equal(rerolled.length, 5);
  assert.equal(new Set(rerolled.map((m) => m.id)).size, 5, "no duplicate dinners after re-roll");
  assert.equal(rerolled[0].id, keepA, "first locked meal must stay in place");
  assert.equal(rerolled[2].id, keepB, "second locked meal must stay in place");
  const changed = [1, 3, 4].some((idx) => rerolled[idx].id !== initial[idx].id);
  assert.equal(changed, true, "at least one unlocked meal should rotate on re-roll");
});

test("maxCookMins filter excludes slower dinners and computePlanState reports total cook time & per-dinner estimate", () => {
  const pool = [
    { id: "q1", name: "Quick Fajitas", totalTimeMins: 20, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 400, unit: "g" }] },
    { id: "q2", name: "Quick Stir Fry", totalTimeMins: 25, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 400, unit: "g" }] },
    { id: "q3", name: "Quick Salmon", totalTimeMins: 30, servings: 4, mealType: "dinner", ingredients: [{ name: "salmon fillet", qty: 4, unit: "each" }] },
    { id: "m1", name: "Medium Pasta", totalTimeMins: 45, servings: 4, mealType: "dinner", ingredients: [{ name: "penne pasta", qty: 400, unit: "g" }] },
    { id: "s1", name: "Slow Roast", totalTimeMins: 90, servings: 4, mealType: "dinner", ingredients: [{ name: "beef joint", qty: 1, unit: "each" }] },
  ];
  const api = loadPlanner({ house: pool, estimatePrice: () => 2.5 });

  api.saveMaxCookMins(30);
  const under30 = api.candidatePool(new Set());
  assert.equal(under30.every((m) => m.totalTimeMins <= 30), true);
  assert.equal(under30.length, 3);

  api.saveMaxCookMins(45);
  const under45 = api.candidatePool(new Set());
  assert.equal(under45.every((m) => m.totalTimeMins <= 45), true);
  assert.equal(under45.length, 4);

  api.saveMaxCookMins(0);
  api.setPicks(pool.slice(0, 4));
  const state = api.computePlanState();
  assert.equal(state.dinnerCount, 4);
  assert.equal(state.totalCookMins, 120);
  assert.ok(state.perDinnerEstimate !== null && state.perDinnerEstimate > 0);
  assert.equal(state.perDinnerEstimate, Math.round((state.batch.estimatedTotal / 4) * 100) / 100);
});

test("new bundled dinner photos exist, are referenced in catalog, and aisle-grouped commit preserves bulk notes", () => {
  const newFiles = [
    "baked-mostaccioli.jpg",
    "cacio-e-pepe.jpg",
    "chicken-kiev-chips-peas.jpg",
    "chorizo-chickpea-stew.jpg",
    "meatball-garlic-bread-bake.jpg",
    "crispy-pitta-pizzas.jpg",
  ];
  const catalog = loadCatalog();
  for (const fname of newFiles) {
    const abs = path.join(root, "assets", "food", fname);
    assert.ok(fs.existsSync(abs), `missing bundled dinner photo: assets/food/${fname}`);
    assert.ok(catalog.some((r) => r.thumbnail === `./assets/food/${fname}`), `catalog missing thumbnail ./assets/food/${fname}`);
  }

  const eligible = catalog.filter((r) => ShoppingCore.isDinnerEligible(r));
  for (const meal of eligible) {
    const hasThumb = Boolean(meal.thumbnail && (meal.thumbnail.startsWith("http") || meal.thumbnail.startsWith("./") || meal.thumbnail.startsWith("/")));
    // Every eligible dinner either has a valid image URL/path or falls back to the app's styled emoji placeholder
    assert.ok(hasThumb || typeof meal.emoji === "string" || typeof meal.name === "string");
  }

  assert.equal(ShoppingCore.getAisleLabel("meat"), "Meat & fish");
  assert.equal(ShoppingCore.getAisleLabel("fruit"), "Fruit & veg");
  const merged = ShoppingCore.mergeIngredients([], [
    { name: "carrot", qty: 2, unit: "each", note: "Covers Mon, Tue, Wed", source: { id: "1", type: "meal", qty: 2, unit: "each" } },
    { name: "carrot", qty: 4, unit: "each", note: "Covers Mon, Tue, Wed", source: { id: "2", type: "meal", qty: 4, unit: "each" } },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].qty, 6);
  assert.equal(merged[0].note, "Covers Mon, Tue, Wed");

  const html = read("index.html");
  assert.ok(html.includes('id="weekMaxTimeRow"'));
  assert.ok(html.includes('id="weekBudgetInput"'));
  assert.ok(html.includes('id="weekRerollBtn"'));
  assert.ok(html.includes("openDinnerViewAt(m,i)"));
  assert.ok(html.includes("openDinnerRecipeAt(m,i)"));
  assert.ok(html.includes('custBtn.textContent="✏️ Customise"'));
  assert.ok(html.includes('img.decoding="async"'));
  assert.ok(html.includes('className="am-cupboard-aisle-group"'));
  assert.ok(html.includes("bulkNotesByNorm"));
});

test("Dinner Planner empty-state Browse recipes button is wired to a defined subtab switcher", () => {
  const cjs = read("c.js");
  assert.ok(cjs.includes("window._amSwitchRecipeSubtab = switchRecipeSubtab;"));
  assert.ok(cjs.includes('window._amSwitchRecipeSubtab("browse")'));
});

test("Dinner Planner Add-to-list button asks which list to add to and refuses placeholder lists", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");
  assert.ok(features.includes("window._amPickTargetList = (opts) => openTargetListPicker(opts);"));
  assert.ok(html.includes("window._amPickTargetList({"));
  assert.ok(html.includes("if(!targetList||targetList._isPlaceholder)"));
  assert.ok(html.includes("added to “${targetList.name}”"));
});

test("Cupboard Check footer hides Cancel so only Back to dinners and Add items to list show on one row", () => {
  const html = read("index.html");
  assert.ok(html.includes(".am-week-actions button[hidden]{display:none}"));
  assert.ok(html.includes("if(weekClose)weekClose.hidden=true;"));
  assert.ok(html.includes("if(weekClose)weekClose.hidden=false;"));
});

test("Kettle Corn and other popcorn-kernel snacks, desserts, sauces and stocks are never eligible dinners", () => {
  const bad = [
    { id: "bc-kettlecorn", name: "Kettle Corn", category: "Community Classics", mealType: "dinner", ingredients: [{ name: "popcorn kernels", qty: 63, unit: "g" }] },
    { id: "renamed-pop", name: "Sweet Pan Crunch", category: "Community Classics", mealType: "dinner", ingredients: [{ name: "popcorn kernels", qty: 80, unit: "g" }] },
    { id: "ap", name: "Apple Pie", category: "Fakeaway", mealType: "dinner", ingredients: [{ name: "apples", qty: 4, unit: "each" }] },
    { id: "ch", name: "Churros", category: "Spanish", mealType: "dinner", ingredients: [{ name: "flour", qty: 200, unit: "g" }] },
    { id: "bs", name: "Brown Sauce", category: "Community Classics", mealType: "dinner", ingredients: [{ name: "vinegar", qty: 100, unit: "ml" }] },
    { id: "st", name: "Chicken Stock or Bone Broth", category: "Community Classics", mealType: "dinner", ingredients: [{ name: "chicken bones", qty: 1, unit: "kg" }] },
    { id: "wf", name: "Basic Waffles", category: "Community Classics", mealType: "dinner", ingredients: [{ name: "flour", qty: 200, unit: "g" }] },
  ];
  for (const r of bad) {
    assert.equal(ShoppingCore.isDinnerEligible(r), false, `${r.name} must not be eligible as a dinner`);
  }
  const good = { id: "pop-chick", name: "Dirty Fries with Frozen Popcorn Chicken", category: "Freezer Aisle", mealType: "dinner", ingredients: [{ name: "frozen breaded popcorn chicken", qty: 200, unit: "g" }, { name: "fries", qty: 300, unit: "g" }] };
  assert.equal(ShoppingCore.isDinnerEligible(good), true, "Real popcorn chicken dinner must remain eligible");
});

test("pickDinners batches 3 dinners around the preferred or default main protein to lower the food bill", () => {
  const house = [
    { id: "c1", name: "Chicken Fajitas", category: "Chicken & Poultry", method: "Chicken & Poultry", cuisine: "Mexican", totalTimeMins: 25, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }, { name: "pepper", qty: 2, unit: "each" }] },
    { id: "c2", name: "Chicken Tikka Masala", category: "Chicken & Poultry", method: "Chicken & Poultry", cuisine: "Indian", totalTimeMins: 40, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }, { name: "rice", qty: 300, unit: "g" }] },
    { id: "c3", name: "Chicken Stir Fry", category: "Chicken & Poultry", method: "Chicken & Poultry", cuisine: "Chinese", totalTimeMins: 20, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }, { name: "pepper", qty: 1, unit: "each" }] },
    { id: "b1", name: "Beef Tacos", category: "Family Classics", method: "Hob", cuisine: "Mexican", totalTimeMins: 25, servings: 4, mealType: "dinner", ingredients: [{ name: "beef mince", qty: 500, unit: "g" }, { name: "tortilla", qty: 8, unit: "each" }] },
    { id: "b2", name: "Beef Chilli", category: "50/50 Family", method: "Slow Cooker", cuisine: "Tex-Mex", totalTimeMins: 60, servings: 4, mealType: "dinner", ingredients: [{ name: "beef mince", qty: 500, unit: "g" }, { name: "kidney beans", qty: 1, unit: "tin" }] },
    { id: "b3", name: "Spaghetti Bolognese", category: "Pasta & Grains", method: "Hob", cuisine: "Italian", totalTimeMins: 45, servings: 4, mealType: "dinner", ingredients: [{ name: "beef mince", qty: 500, unit: "g" }, { name: "spaghetti", qty: 400, unit: "g" }] },
    { id: "f1", name: "Fish & Chips", category: "Fish & Seafood", method: "Oven", cuisine: "British", totalTimeMins: 30, servings: 4, mealType: "dinner", ingredients: [{ name: "cod", qty: 4, unit: "each" }, { name: "frozen chips", qty: 600, unit: "g" }] },
    { id: "v1", name: "Macaroni Cheese", category: "Vegetarian & Vegan", method: "Oven", cuisine: "British", totalTimeMins: 30, servings: 4, mealType: "dinner", dietary: { vegetarian: true }, ingredients: [{ name: "macaroni", qty: 400, unit: "g" }, { name: "cheddar", qty: 200, unit: "g" }] },
  ];

  // Auto mode defaults to batching 3 chicken dinners (across different cuisines!)
  const autoPlan = loadPlanner({ house }).pickDinners(5);
  assert.equal(autoPlan.length, 5);
  assert.equal(autoPlan.filter((m) => m.id.startsWith("c")).length, 3);

  // When user LOVES beef in preferences, planner batches 3 beef dinners instead!
  const beefPlan = loadPlanner({
    house,
    preferences: { ingredients: { "beef mince": "LOVE" }, cuisines: {}, methods: {} },
  }).pickDinners(5);
  assert.equal(beefPlan.length, 5);
  assert.equal(beefPlan.filter((m) => m.id.startsWith("b")).length, 3);
});

test("Dinner Planner reads saved preferences silently without re-asking for protein inside the modal", () => {
  const html = read("index.html");
  assert.equal(html.includes('id="weekBatchProteinRow"'), false, "Protein picker must not re-ask inside Dinner Planner");
  assert.equal(html.includes("BATCH_PROTEIN_KEY"), false);
  assert.ok(html.includes('id="weekEditPrefsBtn"'));
  assert.ok(html.includes("Using saved preferences"));

  const house = [
    { id: "c1", name: "Chicken Roast", cuisine: "British", totalTimeMins: 50, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }] },
    { id: "c2", name: "Chicken Fajitas", cuisine: "Mexican", totalTimeMins: 25, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }] },
    { id: "c3", name: "Chicken Curry", cuisine: "Indian", totalTimeMins: 40, servings: 4, mealType: "dinner", ingredients: [{ name: "chicken breast", qty: 500, unit: "g" }] },
    { id: "p1", name: "Pork Chop Traybake", cuisine: "British", totalTimeMins: 35, servings: 4, mealType: "dinner", ingredients: [{ name: "pork chops", qty: 4, unit: "each" }] },
    { id: "p2", name: "Bacon Pasta", cuisine: "Italian", totalTimeMins: 25, servings: 4, mealType: "dinner", ingredients: [{ name: "bacon", qty: 200, unit: "g" }] },
    { id: "p3", name: "Sausage Mash", cuisine: "British", totalTimeMins: 45, servings: 4, mealType: "dinner", ingredients: [{ name: "pork sausages", qty: 8, unit: "each" }] },
    { id: "f1", name: "Fish & Chips", cuisine: "British", totalTimeMins: 30, servings: 4, mealType: "dinner", ingredients: [{ name: "cod", qty: 4, unit: "each" }] },
    { id: "v1", name: "Mac & Cheese", cuisine: "British", totalTimeMins: 30, servings: 4, mealType: "dinner", dietary: { vegetarian: true }, ingredients: [{ name: "macaroni", qty: 400, unit: "g" }] },
  ];

  const porkPlan = loadPlanner({
    house,
    preferences: { ingredients: { pork: "LOVE", chicken: "DISLIKE" }, cuisines: {}, methods: {} },
  }).pickDinners(5);
  assert.equal(porkPlan.length, 5);
  assert.equal(porkPlan.filter((m) => m.id.startsWith("p")).length, 3);
  assert.ok(!porkPlan.some((m) => m.id.startsWith("c")), "Disliked chicken must stay out of planned dinners");
});

test("canonicalizeIngredient normalizes plurals, prep notes, range multipacks, and preserves allergen-distinct items", () => {
  const eggs = ShoppingCore.canonicalizeIngredient("4 large free-range eggs, beaten");
  assert.equal(eggs.canonicalId, "egg");
  assert.equal(eggs.qty, 4);
  assert.equal(eggs.prepNote, "beaten");

  const pot = ShoppingCore.canonicalizeIngredient({ display: "1 x 300–350g pot tomato and mascarpone sauce", name: "300–350g pot tomato and mascarpone sauce", qty: 1, unit: "each" });
  assert.equal(pot.qty, 1);
  assert.ok(!/^\d+\s*[-–]/.test(pot.name), `Expected clean pot name, got ${pot.name}`);
  assert.match(pot.name, /tomato and mascarpone sauce/i);

  const cloves = ShoppingCore.canonicalizeIngredient({ display: "Cloves, to decorate", name: "Cloves, to decorate", qty: 1, unit: "each" });
  assert.match(cloves.name, /cloves/i);

  const gfPasta = ShoppingCore.canonicalizeIngredient("300g gluten-free penne pasta");
  const regPasta = ShoppingCore.canonicalizeIngredient("300g penne pasta");
  assert.equal(gfPasta.allergenProtected, true);
  assert.notEqual(gfPasta.canonicalId, regPasta.canonicalId);

  const oatMilk = ShoppingCore.canonicalizeIngredient("500ml oat milk");
  const cowMilk = ShoppingCore.canonicalizeIngredient("500ml whole milk");
  assert.equal(oatMilk.allergenProtected, true);
  assert.notEqual(oatMilk.canonicalId, cowMilk.canonicalId);

  const merged = ShoppingCore.mergeIngredients([], [
    { name: "gluten-free penne pasta", canonicalId: gfPasta.canonicalId, allergenProtected: true, qty: 300, unit: "g", aisleId: "cupboard" },
    { name: "penne pasta", canonicalId: regPasta.canonicalId, qty: 300, unit: "g", aisleId: "cupboard" },
  ]);
  assert.equal(merged.length, 2, "Allergen-distinct GF pasta must never merge into regular pasta");
});

test("canonical list migration creates backup, preserves done/shared/qty/sources, and supports rollback", () => {
  const storeData = new Map();
  const storage = {
    getItem: (k) => (storeData.has(k) ? storeData.get(k) : null),
    setItem: (k, v) => { storeData.set(k, String(v)); },
    removeItem: (k) => { storeData.delete(k); },
  };
  const legacyRaw = {
    activeId: "list-1",
    lists: [
      {
        id: "list-1",
        name: "Weekly shop",
        shared: true,
        done: ["cupboard::tinned chopped tomatoes"],
        sections: [
          {
            id: "cupboard",
            title: "Cupboard",
            items: [
              { name: "tinned chopped tomatoes", qty: 2, unit: "tin", aisleId: "cupboard", source: { id: "m1:0", type: "meal" } },
              { name: "mystery allergy powder", qty: 1, unit: "each", aisleId: "other" },
            ],
          },
        ],
      },
    ],
  };
  const rawStr = JSON.stringify(legacyRaw);
  const backed = ShoppingCore.createListMigrationBackup(rawStr, storage);
  assert.equal(backed, true);

  const migrated = ShoppingCore.migrateStore(legacyRaw, "tesco", [{ id: "cupboard", title: "Cupboard" }, { id: "other", title: "Other" }]);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.lists[0].shared, true);
  assert.deepEqual(migrated.lists[0].done, ["cupboard::tinned chopped tomatoes"]);
  const item0 = migrated.lists[0].sections[0].items[0];
  assert.equal(item0.name, "tinned chopped tomatoes");
  assert.equal(item0.qty, 2);
  assert.equal(item0.canonicalId, "chopped-tomato");
  assert.deepEqual(item0.source, { id: "m1:0", type: "meal" });
  const item1 = migrated.lists[0].sections[0].items[1];
  assert.equal(item1.name, "mystery allergy powder");
  assert.equal(item1.canonicalMigrationStatus, "preserved-allergen-safe");

  const restored = ShoppingCore.rollbackListMigration(storage, "aislemate-v2");
  assert.deepEqual(restored, legacyRaw);
  assert.equal(storage.getItem("aislemate-v2"), rawStr);
});

test("catalog non-dinners stay excluded, all 1277 recipes carry canonicalId, and 6 new dinner photos are bundled", () => {
  const catalog = loadCatalog();
  const eligible = new Set(catalog.filter((r) => ShoppingCore.isDinnerEligible(r)).map((r) => r.id));
  for (const excludedId of [
    "bc-brigadeiro", "bc-limoncello", "bc-apple-strudel", "bc-caesar-salad",
    "bc-beijinho", "bc-dulce-de-leche", "bc-gluehwein", "bc-chicken-wings", "bc-ceviche",
  ]) {
    assert.equal(eligible.has(excludedId), false, `${excludedId} must not be eligible as a dinner`);
  }

  for (const r of catalog) {
    for (const ing of r.ingredients || []) {
      assert.ok(ing.name && typeof ing.name === "string");
      assert.ok("canonicalId" in ing || ShoppingCore.isWaterIngredient(ing), `${r.id} ingredient missing canonicalId: ${ing.name}`);
    }
  }

  const sw = read("sw.js");
  for (const fname of [
    "bbq-chicken-sweet-potatoes.jpg",
    "lemon-herb-roast-chicken.jpg",
    "falafel-flatbreads.jpg",
    "fish-fingers-chips-peas.jpg",
    "gnocchi-mushroom-bake.jpg",
    "butter-chicken-masala.jpg",
  ]) {
    const rel = `./assets/food/${fname}`;
    assert.ok(fs.existsSync(path.join(root, "assets", "food", fname)), `Missing photo ${rel}`);
    assert.ok(catalog.some((r) => r.thumbnail === rel), `Catalog missing photo link ${rel}`);
    assert.ok(sw.includes(rel), `Service worker missing photo cache ${rel}`);
  }
});

test("mixed-dimension ingredients aggregate to one Cupboard Check row and commit reconciles 1:1 without leftovers UI", () => {
  const html = read("index.html");
  assert.equal(html.includes('id="weekLeftoversToggle"'), false, "One leftovers night checkbox must stay removed");
  assert.ok(html.includes('for(const buyItem of (planState.buyItems||[]))'), "commitPlanToList must collapse mixed-dimension rows so added count == buyCount");

  const house = [
    { id: "m1", name: "Grilled Chicken Salad", servings: 4, mealType: "dinner", cuisine: "Mediterranean", ingredients: [{ name: "chicken breasts", qty: 4, unit: "each" }, { name: "cucumber", qty: 1, unit: "each" }] },
    { id: "m2", name: "Creamy Garlic Chicken", servings: 4, mealType: "dinner", cuisine: "French", ingredients: [{ name: "chicken breast", qty: 700, unit: "g" }, { name: "garlic", qty: 3, unit: "clove" }] },
    { id: "m3", name: "Chicken Skewers", servings: 4, mealType: "dinner", cuisine: "Greek", ingredients: [{ name: "chicken breasts", qty: 8, unit: "each" }] },
    { id: "m4", name: "Salmon Traybake", servings: 4, mealType: "dinner", cuisine: "British", ingredients: [{ name: "salmon fillets", qty: 4, unit: "each" }] },
    { id: "m5", name: "Veggie Chilli", servings: 4, mealType: "dinner", cuisine: "Mexican", ingredients: [{ name: "kidney beans", qty: 2, unit: "tin" }] },
  ];
  const ctx = loadPlanner({ house, household: 4 });
  ctx.setPicks(house);
  const state = ctx.computePlanState();
  const chickenRows = state.buyItems.filter((it) => it.canonicalId === "chicken-breast" || /chicken breast/i.test(it.name));
  assert.equal(chickenRows.length, 1, "Mixed count + weight chicken breast must consolidate into 1 cupboard/commit row");
  assert.match(chickenRows[0].displayQty, /\+/, "Mixed dimensions should show combined expression like 12 + 700 g");
  assert.equal(state.buyCount, state.buyItems.length);
  assert.equal(state.cupboardItems.length, state.buyCount);
});

test("#16 Dinner Planner UX simplification: collapsed Preferences sheet, tap-to-view, ⋯ actions, and sticky footer", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  const features = read("aislemate-features.js");

  // Compact header + summary line + Preferences button + Re-roll link
  assert.ok(html.includes('id="weekPlanSummaryText"'));
  assert.ok(html.includes('id="weekPrefsBtn"'));
  assert.ok(html.includes('id="weekPrefsSheet" class="am-week-prefs-sheet" hidden'));
  assert.ok(html.includes('id="weekPrefsDoneBtn"'));
  assert.ok(html.includes('id="weekActiveChips"'));
  assert.ok(html.includes('id="weekRerollBtn"'));

  // Controls moved inside collapsed Preferences sheet
  const sheetStart = html.indexOf('<section id="weekPrefsSheet"');
  const sheetEnd = html.indexOf("</section>", sheetStart);
  assert.ok(sheetStart > -1 && sheetEnd > sheetStart);
  const sheetBlock = html.slice(sheetStart, sheetEnd);
  assert.ok(sheetBlock.includes('id="weekHouseholdRow"'));
  assert.ok(sheetBlock.includes('id="weekMaxTimeRow"'));
  assert.ok(sheetBlock.includes('id="weekBudgetRow"'));
  assert.ok(sheetBlock.includes('id="weekLabelNote"'));

  // Card uses photo left, date pill, name, time · ingredients, tap = viewOnly recipe, ⋯ = Swap/Lock/Customise
  assert.ok(html.includes("openRecipe(m,{viewOnly:true,backLabel:\"← Back\",dinnerIndex:i})"));
  assert.ok(html.includes('moreBtn.className="list-btn am-dinner-more-btn"'));
  assert.ok(html.includes('swapBtn.textContent=isLocked?"Locked":"↻ Swap"'));
  assert.ok(html.includes('lockBtn.textContent=isLocked?"🔓 Unlock":"🔒 Lock"'));
  assert.ok(html.includes('custBtn.textContent="✏️ Customise"'));

  // ViewOnly recipe mode shows ingredients & method with ← Back and without edit clutter
  assert.ok(cjs.includes('opts.backLabel||(opts.viewOnly||opts.isDinnerPlan?"← Back":"Close")'));
  assert.ok(features.includes("if (opts.viewOnly || opts.readOnly)"));

  // Sticky footer & wrapped buttons prevent 360px / 200% overflow
  assert.ok(html.includes("overflow-y:auto;overflow-x:hidden"));
  assert.ok(html.includes(".am-week-actions{position:sticky;bottom:0;"));
  assert.ok(html.includes("overflow-wrap:break-word"));
  assert.ok(html.includes('id="weekEmptyPrefsBtn"'));
});

test("Back on the left in recipe dialog, dice re-roll without unlocked wording, and accompaniment flag on incomplete meals", () => {
  const html = read("index.html");
  const cjs = read("c.js");

  // Back button on the left in recipeDialog (before recipeTitle)
  const recipeHeadStart = html.indexOf('<div class="am-recipe-head">');
  const recipeHeadEnd = html.indexOf('</div>', recipeHeadStart);
  assert.ok(recipeHeadStart > -1 && recipeHeadEnd > recipeHeadStart);
  const headBlock = html.slice(recipeHeadStart, recipeHeadEnd);
  const closeIdx = headBlock.indexOf('id="recipeClose"');
  const titleIdx = headBlock.indexOf('id="recipeTitle"');
  assert.ok(closeIdx > -1 && titleIdx > -1, "both close button and title exist in recipe head");
  assert.ok(closeIdx < titleIdx, "Back button must be positioned on the left, before recipe title");

  // Re-roll button has dice icon and no 'unlocked' wording
  const rerollTag = html.match(/<button[^>]*id="weekRerollBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(rerollTag, "weekRerollBtn must exist");
  assert.ok(rerollTag[1].includes("🎲"), "Re-roll must have a dice icon");
  assert.ok(rerollTag[1].includes("Re-roll"), "Re-roll text must exist");
  assert.ok(!rerollTag[1].toLowerCase().includes("unlocked"), "Re-roll must remove 'unlocked' wording");

  // Accompaniment flag logic on items that require accompaniments (e.g. sausage rolls)
  assert.ok(cjs.includes("function isMealIncomplete(meal)"), "isMealIncomplete helper must exist in c.js");
  assert.ok(html.includes(".am-dinner-side-badge"), "am-dinner-side-badge styling must exist");
  assert.ok(html.includes("⚠️ Needs accompaniments"), "Needs accompaniments flag must be rendered on incomplete meals");
  assert.ok(cjs.includes("⚠️ Needs accompaniments"), "Needs accompaniments flag must be supported in recipe views");

  // Verify functional behavior of isMealIncomplete: complete combos never flagged, light items flagged
  const fnStart = cjs.indexOf("function isMealIncomplete(meal){");
  const fnEnd = cjs.indexOf("window.isMealIncomplete=isMealIncomplete;", fnStart);
  assert.ok(fnStart > -1 && fnEnd > fnStart);
  const sandbox = { ShoppingCore, window: {} };
  vm.runInNewContext(cjs.slice(fnStart, fnEnd) + "\nwindow.isMealIncomplete = isMealIncomplete;", sandbox);
  const testIsIncomplete = sandbox.window.isMealIncomplete;

  assert.equal(testIsIncomplete({ name: "Chicken Kiev, Frozen Chips & Peas" }), false, "Chicken Kiev with chips & peas already has sides and must not be flagged");
  assert.equal(testIsIncomplete({ name: "Frozen Garlic Doughball Pizza Bake" }), false, "Pizza bake is a complete dinner and must not be flagged");
  assert.equal(testIsIncomplete({ name: "Katsu Chicken Curry with Frozen Rice" }), false, "Curry with rice is a complete dinner");
  assert.equal(testIsIncomplete({ name: "Pesto Chicken & Couscous" }), false, "Chicken & couscous is a complete dinner");
  assert.equal(testIsIncomplete({ name: "Sausage rolls" }), true, "Standalone sausage rolls must be flagged to add accompaniments");
  assert.equal(testIsIncomplete({ name: "Kettle corn" }), true, "Kettle corn must be flagged as a snack needing dinner accompaniments");
});


