const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function meal( partial ) {
  return {
    servings: 4,
    mealType: "dinner",
    ingredients: [{ name: "onion", qty: 1, unit: "each" }],
    cuisine: "British",
    category: "Family",
    method: "Oven",
    totalTimeMins: 40,
    ...partial,
  };
}

function loadPlanner(opts = {}) {
  const html = read("index.html");
  const start = html.indexOf("const cupboardChecked=new Set();");
  const end = html.indexOf("function getBatchSummary()");
  assert.ok(start > 0 && end > start, "planner helpers missing from index.html");
  const localStorage = memoryStorage(opts.storage || {});
  const store = {
    preferences: opts.preferences || { ingredients: {}, cuisines: {}, methods: {} },
    dietaryRequirements: opts.dietaryRequirements || [],
    customRecipes: opts.customRecipes || [],
    budgets: opts.budgets || {},
  };
  const context = {
    localStorage,
    store,
    ShoppingCore,
    HOUSE_MEALS: opts.house || [],
    window: {
      RECIPE_CATALOG: { recipes: opts.catalog || [] },
      AisleMateEstimatePrice: opts.estimatePrice || ((item) => ({ unit: 1.5, source: "estimate" })),
      PRICES: { items: {} },
    },
    activeList: () => opts.list || { id: "list-1", meals: [], sections: [] },
    console,
  };
  context.window.ShoppingCore = ShoppingCore;
  vm.createContext(context);
  vm.runInContext(
    `${html.slice(start, end)}
     this.api = {
       householdSize, saveHouseholdSize, scaleQty, isEachUnit, slotDate,
       dinnerCatalogue, rankedDinnerPool, varietyScore, betterPick, pickDinners,
       chooseBatchIndex, applyLeftoversPlan, rebuildPlan, scaledPicks, bestSwapFor,
       setPicks: (v) => { picks = v; },
       getPicks: () => picks,
       setLeftovers: (v) => { leftoversNight = v; },
       setLastSwapped: (v) => { lastSwappedOutId = v; },
       cupboardChecked, cupboardSome, loadCupboardMemory, saveCupboardMemory
     };`,
    context
  );
  return { api: context.api, localStorage, store, context };
}

test("rankRecipes hard-filters dietary-unsafe meals and never pads with them", () => {
  const safe = meal({ id: "safe", name: "Tomato pasta", ingredients: [{ name: "pasta", qty: 200, unit: "g" }, { name: "tomato", qty: 2, unit: "each" }], dietary: { vegetarian: true } });
  const unsafe = meal({ id: "beef", name: "Beef stew", ingredients: [{ name: "beef", qty: 500, unit: "g" }, { name: "potato", qty: 400, unit: "g" }], dietary: { vegetarian: false } });
  const ranked = ShoppingCore.rankRecipes([safe, unsafe], {}, ["vegetarian"]);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, "safe");
  assert.ok(!ranked.some((m) => m.id === "beef"));
});

test("rankRecipes explanations are human and never show score jargon", () => {
  const ranked = ShoppingCore.rankRecipes(
    [meal({ id: "c", name: "Chickpea curry", cuisine: "Indian", method: "Simmer", ingredients: [{ name: "chickpea", qty: 1, unit: "tin" }] })],
    { ingredients: { chickpea: "LOVE" }, cuisines: { indian: true }, methods: { simmer: true } },
    []
  );
  const text = (ranked[0].preferenceExplanation || []).join(" ");
  assert.match(text, /Because you love/);
  assert.doesNotMatch(text, /\+20|\+10|LOVE \+|LIKE \+/);
});

test("dinner catalogue merges house, catalog and custom dinners and drops breakfast", () => {
  const { api } = loadPlanner({
    house: [
      meal({ id: "h1", name: "House dinner", catalogRecipeId: "cat-1" }),
      meal({ id: "h2", name: "Full English breakfast", mealType: "breakfast" }),
    ],
    catalog: [
      meal({ id: "cat-1", name: "Covered catalog dinner" }),
      meal({ id: "cat-2", name: "Catalog dinner" }),
    ],
    customRecipes: [meal({ id: "cust-1", name: "Custom dinner" })],
  });
  const ids = api.dinnerCatalogue().map((m) => m.id).sort();
  assert.deepEqual(ids, ["cat-2", "cust-1", "h1"]);
});

test("pickDinners is deterministic, variety-first, and never uses Math.random", () => {
  const html = read("index.html");
  const planner = html.slice(html.indexOf("function householdSize()"), html.indexOf("function getBatchSummary()"));
  assert.equal(planner.includes("Math.random"), false);

  const house = [
    meal({ id: "a", name: "Apple traybake", category: "Tray", method: "Oven", cuisine: "British", totalTimeMins: 25, rankRawScore: 10, ingredients: [{ name: "apple", qty: 2, unit: "each" }, { name: "oats", qty: 50, unit: "g" }] }),
    meal({ id: "b", name: "Beef chilli", category: "Stew", method: "Hob", cuisine: "Mexican", totalTimeMins: 45, rankRawScore: 10, ingredients: [{ name: "beef", qty: 400, unit: "g" }, { name: "beans", qty: 1, unit: "tin" }] }),
    meal({ id: "c", name: "Cod traybake", category: "Tray", method: "Oven", cuisine: "British", totalTimeMins: 30, rankRawScore: 9, ingredients: [{ name: "cod", qty: 2, unit: "each" }, { name: "potato", qty: 400, unit: "g" }] }),
    meal({ id: "d", name: "Dhal", category: "Curry", method: "Hob", cuisine: "Indian", totalTimeMins: 35, rankRawScore: 8, ingredients: [{ name: "lentils", qty: 200, unit: "g" }, { name: "onion", qty: 1, unit: "each" }] }),
    meal({ id: "e", name: "Egg fried rice", category: "Rice", method: "Wok", cuisine: "Chinese", totalTimeMins: 20, rankRawScore: 8, ingredients: [{ name: "rice", qty: 200, unit: "g" }, { name: "egg", qty: 2, unit: "each" }] }),
    meal({ id: "f", name: "Fish pie", category: "Pie", method: "Oven", cuisine: "British", totalTimeMins: 50, rankRawScore: 7, ingredients: [{ name: "fish", qty: 400, unit: "g" }, { name: "potato", qty: 500, unit: "g" }] }),
  ];
  const first = loadPlanner({ house }).api.pickDinners(5).map((m) => m.id);
  const second = loadPlanner({ house }).api.pickDinners(5).map((m) => m.id);
  assert.deepEqual([...first], [...second]);
  assert.equal(first.length, 5);
  assert.equal(new Set(first).size, 5);
});

test("variety penalties outweigh shared-ingredient bonus", () => {
  const { api } = loadPlanner();
  const picked = [meal({ id: "p1", name: "Pasta", category: "Pasta", method: "Hob", cuisine: "Italian", ingredients: [{ name: "pasta", qty: 200, unit: "g" }, { name: "tomato", qty: 1, unit: "tin" }] })];
  const sameStyle = meal({ id: "same", name: "More pasta", category: "Pasta", method: "Hob", cuisine: "Italian", rankRawScore: 20, ingredients: [{ name: "pasta", qty: 200, unit: "g" }, { name: "tomato", qty: 1, unit: "tin" }] });
  const different = meal({ id: "diff", name: "Roast chicken", category: "Roast", method: "Oven", cuisine: "British", rankRawScore: 12, ingredients: [{ name: "chicken", qty: 1, unit: "each" }] });
  assert.ok(api.varietyScore(different, picked) > api.varietyScore(sameStyle, picked));
});

test("household scaling rounds each-items up and weight to 2dp", () => {
  const { api } = loadPlanner({ storage: { "aislemate-household-size-v1": "3" } });
  assert.equal(api.householdSize(), 3);
  assert.equal(api.scaleQty(1, "each", 0.75), 1);
  assert.equal(api.scaleQty(2, "tin", 0.75), 2);
  assert.equal(api.scaleQty(400, "g", 0.5), 200);
  api.saveHouseholdSize(5);
  assert.equal(api.householdSize(), 5);
});

test("scaledPicks honours include false, have, have-some, and leftovers batch x2", () => {
  const { api } = loadPlanner({ storage: { "aislemate-household-size-v1": "4" } });
  api.cupboardChecked.add("oil");
  api.cupboardSome.add("rice");
  api.setPicks([
    meal({
      id: "m1",
      name: "Rice bowl",
      servings: 4,
      _batchCook: true,
      ingredients: [
        { name: "rice", qty: 400, unit: "g", display: "400g rice" },
        { name: "oil", qty: 1, unit: "tbsp", display: "1 tbsp oil" },
        { name: "chicken", qty: 2, unit: "each", display: "2 chicken", include: false },
        { name: "peas", qty: 100, unit: "g", display: "100g peas", inCupboard: true },
      ],
    }),
    { id: "left", leftoversOf: "m1", name: "Leftovers — Rice bowl", ingredients: [] },
  ]);
  const cupboardView = api.scaledPicks({ dropHave: false, halveSome: true });
  assert.equal(cupboardView.length, 1);
  const rice = cupboardView[0].ingredients.find((i) => i.name === "rice");
  assert.equal(rice.qty, 400);
  assert.ok(cupboardView[0].ingredients.some((i) => i.name === "oil"));
  assert.ok(!cupboardView[0].ingredients.some((i) => i.name === "chicken"));
  assert.ok(!cupboardView[0].ingredients.some((i) => i.name === "peas"));
  assert.equal(cupboardView[0].servings, 8);

  const buy = api.scaledPicks({ dropHave: true, halveSome: true });
  assert.ok(!buy[0].ingredients.some((i) => i.name === "oil"));
  assert.equal(buy[0].ingredients.find((i) => i.name === "rice").qty, 400);
});

test("leftovers night keeps 4 dinners plus a leftovers card with verbatim storage", () => {
  const { api } = loadPlanner();
  api.setLeftovers(true);
  const four = [
    meal({ id: "a", name: "Soup", storage: "Keep refrigerated for 2 days", servings: 4 }),
    meal({ id: "b", name: "Stew", storage: "Freeze in portions", servings: 6 }),
    meal({ id: "c", name: "Salad", storage: "", servings: 2 }),
    meal({ id: "d", name: "Pie", storage: "Cool then fridge", servings: 4 }),
  ];
  const plan = api.applyLeftoversPlan(four);
  assert.equal(plan.length, 5);
  assert.equal(plan[4].leftoversOf, "b");
  assert.equal(plan[4].name, "Leftovers — Stew");
  assert.equal(plan[4].storage, "Freeze in portions");
  assert.match(plan[4].note, /^Leftovers /);
  assert.equal(plan.filter((p) => p._batchCook).length, 1);
  assert.equal(plan.find((p) => p._batchCook).id, "b");
});

test("swap excludes current picks and the last swapped-out meal", () => {
  const house = [
    meal({ id: "a", name: "A", rankRawScore: 5 }),
    meal({ id: "b", name: "B", rankRawScore: 5 }),
    meal({ id: "c", name: "C", rankRawScore: 5 }),
    meal({ id: "d", name: "D", rankRawScore: 4 }),
    meal({ id: "e", name: "E", rankRawScore: 3 }),
  ];
  const { api } = loadPlanner({ house });
  api.setPicks(house.slice(0, 3));
  api.setLastSwapped("d");
  const replacement = api.bestSwapFor(0, false);
  assert.ok(replacement);
  assert.notEqual(replacement.id, "a");
  assert.notEqual(replacement.id, "b");
  assert.notEqual(replacement.id, "c");
  assert.notEqual(replacement.id, "d");
});

test("planner source covers budget lines, cupboard memory, real days, and add-all undo", () => {
  const html = read("index.html");
  const cjs = read("c.js");
  assert.match(html, /Est\. £\$\{summary\.estimatedTotal\.toFixed\(2\)\} · £\$\{diff\.toFixed\(2\)\} under your/);
  assert.match(html, /over your £\$\{budget\.toFixed\(2\)\} budget/);
  assert.ok(html.includes("Swap priciest dinner"));
  assert.ok(html.includes("aislemate-cupboard-v1"));
  assert.ok(html.includes("remembered"));
  assert.ok(html.includes("Have some"));
  assert.ok(html.includes("Those dinners are already on “${targetList.name}”"));
  assert.ok(html.includes("added to “${targetList.name}”!"));
  assert.ok(!html.includes("5 dinners added"));
  assert.ok(html.includes("Picked for you: different dinners that share"));
  assert.ok(cjs.includes('day:meal.day||"Any day"'));
  assert.ok(cjs.includes("date:meal.date||null"));
  assert.ok(cjs.includes("leftoversOf"));
  assert.ok(!cjs.includes("Remove meal only"));
  assert.ok(cjs.includes("Remove meal and ingredients"));
});

test("computePlannerBatching never sums incompatible units and converts 600g+600g to 1.2kg", () => {
  const mixed = ShoppingCore.computePlannerBatching([
    { name: "Pasta", ingredients: [{ name: "tomatoes", qty: 400, unit: "g" }] },
    { name: "Stew", ingredients: [{ name: "tomatoes", qty: 1, unit: "tin" }] },
  ]);
  const tomatoes = mixed.consolidatedItems.find((i) => i.norm === "tomatoes" || i.name === "tomatoes");
  assert.ok(tomatoes);
  assert.doesNotMatch(String(tomatoes.displayQty), /401/);

  const weighed = ShoppingCore.computePlannerBatching([
    { name: "A", ingredients: [{ name: "rice", qty: 600, unit: "g" }] },
    { name: "B", ingredients: [{ name: "rice", qty: 600, unit: "g" }] },
  ]);
  const rice = weighed.consolidatedItems.find((i) => i.norm === "rice" || i.name === "rice");
  assert.equal(rice.displayQty, "1.2 kg");
});
