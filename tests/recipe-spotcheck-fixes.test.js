const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

function loadCatalog() {
  const window = {};
  new Function("window", fs.readFileSync(path.join(__dirname, "..", "recipe-catalog.js"), "utf8"))(window);
  return window.RECIPE_CATALOG;
}

test("multipack N x quantities do not leave a leading x in the ingredient name", () => {
  const beans = core.parseIngredient("2 x 400g tins cannellini beans, drained and rinsed");
  assert.equal(beans.qty, 2);
  assert.equal(beans.unit, "each");
  assert.equal(/^x\s/i.test(beans.name), false);
  assert.match(beans.name, /cannellini beans/i);

  const salad = core.parseIngredient("1 x 250g tub supermarket potato salad");
  assert.equal(/^x\s/i.test(salad.name), false);
  assert.match(salad.name, /potato salad/i);

  const times = core.parseIngredient("2 × 400g tins chopped tomatoes");
  assert.equal(/^×\s/.test(times.name), false);
  assert.match(times.name, /chopped tomatoes/i);

  const shop = core.shoppingIngredient({
    display: "2 x 400g tins cannellini beans, drained and rinsed",
    name: beans.name,
    qty: beans.qty,
    unit: beans.unit,
  });
  assert.equal(/^x\s/i.test(shop.name), false);
  assert.match(shop.name, /cannellini beans/i);
  assert.equal(core.assignAisle(shop.name), "cupboard");
});

test("catalogue ingredient names never start with a multipack x", () => {
  const catalog = loadCatalog();
  assert.equal(catalog.recipes.length, 1277);
  const bad = [];
  for (const recipe of catalog.recipes) {
    for (const ingredient of recipe.ingredients || []) {
      if (/^(?:x|×)\s/i.test(String(ingredient.name || ""))) bad.push(`${recipe.id}: ${ingredient.name}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("every recipe has integer prep, cook and total times that add up", () => {
  const catalog = loadCatalog();
  assert.equal(catalog.recipes.length, 1277);
  const bad = [];
  for (const recipe of catalog.recipes) {
    const prep = recipe.prepTimeMins;
    const cook = recipe.cookTimeMins;
    const total = recipe.totalTimeMins;
    if (![prep, cook, total].every((n) => Number.isInteger(n) && n >= 0) || total !== prep + cook || total <= 0) {
      bad.push(`${recipe.id}: ${prep}+${cook}!=${total}`);
    }
  }
  assert.deepEqual(bad, []);
  const salsa = catalog.recipes.find((recipe) => recipe.id === "bc-salsa");
  const zaatar = catalog.recipes.find((recipe) => recipe.id === "bc-zaatar");
  assert.equal(salsa.cookTimeMins, 0);
  assert.equal(zaatar.cookTimeMins, 0);
});

test("leftover-rice notes stay off recipes that do not list rice", () => {
  const catalog = loadCatalog();
  const bad = [];
  for (const recipe of catalog.recipes) {
    const riceListed = (recipe.ingredients || []).some((ingredient) => /\brice\b/i.test(`${ingredient.name || ""} ${ingredient.display || ""}`));
    if (!riceListed && /If you have rice left over/i.test(recipe.instructions || "")) bad.push(recipe.id);
  }
  assert.deepEqual(bad, []);
  const riceRecipe = catalog.recipes.find((recipe) => recipe.id === "am-r-136");
  assert.match(riceRecipe.instructions, /If you have rice left over/);
});

test("oven temperatures with a fan equivalent include a UK gas mark", () => {
  const catalog = loadCatalog();
  const bad = [];
  for (const recipe of catalog.recipes) {
    const method = String(recipe.instructions || "");
    if (/\d+\s*°C\s*\(\d+\s*°C\s*fan\)(?!\s*\/\s*gas)/i.test(method)) bad.push(recipe.id);
    if (/(?:1[3-9]\d|2[0-4]\d)\s*°C/.test(method) && /oven|bake|roast/i.test(method) && !/gas\s*\d/i.test(method)) {
      bad.push(recipe.id);
    }
  }
  assert.deepEqual(bad, []);
});
