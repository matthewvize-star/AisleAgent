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

test("numeric ingredient ranges parse without leaving a dash in the name", () => {
  const olives = core.parseIngredient("15–20 Kalamata olives, cut into thirds");
  assert.equal(olives.qty, 15);
  assert.equal(olives.name, "kalamata olives, cut into thirds");
  assert.equal(/^[\-–—]/.test(olives.name), false);

  const tomatoes = core.parseIngredient("8–10 cherry tomatoes, sliced");
  assert.equal(tomatoes.qty, 8);
  assert.equal(tomatoes.name, "cherry tomatoes, sliced");

  const hyphen = core.parseIngredient("8-10 cherry tomatoes");
  assert.equal(hyphen.name, "cherry tomatoes");

  const mushrooms = core.parseIngredient("6 mushrooms, sliced");
  assert.equal(mushrooms.name, "mushrooms, sliced");

  const jalapeno = core.parseIngredient("1 jalapeño");
  assert.equal(jalapeno.name, "jalapeño");
});

test("catalogue ingredient names have no leading dashes, split accents, or spaces before commas", () => {
  const catalog = loadCatalog();
  assert.equal(catalog.recipes.length, 1277);
  const garbled = [];
  for (const recipe of catalog.recipes) {
    for (const ingredient of recipe.ingredients || []) {
      const name = String(ingredient.name || "");
      if (/^[\-–—−]/.test(name) || /\s,/.test(name) || /\s[à-ÿ]/.test(name)) {
        garbled.push(`${recipe.id}: ${name}`);
      }
    }
  }
  assert.deepEqual(garbled, []);
});

test("Salsa, Garam Masala and Za'atar keep their vegetarian, vegan, gluten-free and dairy-free flags", () => {
  const catalog = loadCatalog();
  for (const id of ["bc-salsa", "bc-garam-masala", "bc-zaatar"]) {
    const recipe = catalog.recipes.find((item) => item.id === id);
    assert.ok(recipe, id);
    assert.equal(recipe.dietary.vegetarian, true, `${id} vegetarian`);
    assert.equal(recipe.dietary.vegan, true, `${id} vegan`);
    assert.equal(recipe.dietary.glutenFree, true, `${id} glutenFree`);
    assert.equal(recipe.dietary.dairyFree, true, `${id} dairyFree`);
  }
});

test("Salsa shopping list keeps fresh tomatoes and tinned chopped tomatoes separate", () => {
  const catalog = loadCatalog();
  const salsa = catalog.recipes.find((item) => item.id === "bc-salsa");
  const additions = salsa.ingredients.map((item) => core.shoppingIngredient(item));
  const merged = core.mergeIngredients([], additions);
  const tomatoes = merged.filter((item) => /tomato/i.test(item.name));
  assert.equal(tomatoes.length, 2);
  const fresh = tomatoes.find((item) => core.normalizeName(item.name) === "tomato");
  const tinned = tomatoes.find((item) => /chopped tomato/i.test(item.name));
  assert.ok(fresh, "fresh tomatoes stay on the list");
  assert.ok(tinned, "tinned chopped tomatoes stay on the list");
  assert.equal(fresh.qty, 600);
  assert.equal(fresh.unit, "g");
  assert.equal(tinned.qty, 400);
  assert.equal(tinned.unit, "g");
});
