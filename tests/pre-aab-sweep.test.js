const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function loadCatalog() {
  const window = {};
  new Function("window", read("recipe-catalog.js"))(window);
  return window.RECIPE_CATALOG;
}

test("list add-item placeholder and More setting subtitles are not clipped on a 360px phone", () => {
  const html = read("index.html");
  const features = read("aislemate-features.js");
  assert.ok(html.includes('placeholder="Search or add an item…"'));
  assert.equal(html.includes("Search products or add an item, e.g. milk or 2 tins beans"), false);
  assert.equal(features.includes("Open Food Facts · shop matches first"), false);
  assert.ok(features.includes("#app details.am-setting-card .am-setting-copy small{font-size:.77rem;font-weight:500;color:var(--muted);line-height:1.3;white-space:normal;overflow:visible;text-overflow:unset;overflow-wrap:anywhere}"));
  assert.ok(features.includes("header .header-top{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:.5rem!important;flex:1 1 100%!important;min-width:0!important;flex-wrap:nowrap!important}"));
  assert.ok(features.includes("#tabs button{min-width:0;font-size:clamp(11px,3.3vw,13px)!important;line-height:1.15!important}"));
  assert.ok(features.includes("Quick 3-step walkthrough of plan, shop, and cook"));
});

test("truncated catalogue methods are complete sentences", () => {
  const catalog = loadCatalog();
  const mac = catalog.recipes.find((recipe) => recipe.id === "am-r-13");
  const thighs = catalog.recipes.find((recipe) => recipe.id === "am-r-42");
  const pie = catalog.recipes.find((recipe) => recipe.id === "am-r-55");
  assert.match(mac.instructions, /cauliflower for the last 3 minutes/);
  assert.match(mac.instructions, /Drain the pasta and cauliflower well/);
  assert.match(thighs.instructions, /turn and brown the other side for 5 minutes/);
  assert.match(pie.instructions, /add the mushrooms and cook for 4 minutes/);
  for (const recipe of catalog.recipes) {
    for (const step of String(recipe.instructions || "").split(/\n+/)) {
      assert.equal(/\b(?:the last|for|and|or|with|to)$/i.test(step.trim()), false, `${recipe.id}: ${step}`);
    }
  }
});

test("pho, kombucha, kvass and tuna sub stay beginner-complete with honest times", () => {
  const catalog = loadCatalog();
  const pho = catalog.recipes.find((recipe) => recipe.id === "bc-pho-soup");
  const kombucha = catalog.recipes.find((recipe) => recipe.id === "bc-kombucha");
  const kvass = catalog.recipes.find((recipe) => recipe.id === "bc-kvass");
  const tuna = catalog.recipes.find((recipe) => recipe.id === "bc-tuna-sub");

  assert.match(pho.instructions, /freeze the steak for 20 minutes/);
  assert.match(pho.instructions, /Do not let it boil hard/);
  assert.equal(pho.dietary.glutenFree, true);

  assert.equal(kombucha.dietary.vegetarian, true);
  assert.equal(kombucha.dietary.vegan, true);
  assert.equal(kombucha.dietary.glutenFree, true);
  assert.equal(kombucha.dietary.dairyFree, true);
  assert.ok(kombucha.totalTimeMins < 40000, "kombucha time should not double-count the 10-day taste check");
  assert.ok(kombucha.prepTimeMins >= 14 * 24 * 60);
  assert.match(kombucha.instructions, /below 40°C/);
  assert.equal(core.getIngredientAllergens("kombucha SCOBY, with 250ml starter liquid").known, true);
  assert.equal(core.assignAisle("kombucha SCOBY"), "cupboard");

  assert.equal(kvass.prepTimeMins, 1440);
  assert.match(kvass.instructions, /opening the lid once or twice/);
  assert.equal(kvass.dietary.vegan, true);
  assert.equal(kvass.dietary.glutenFree, false);

  assert.equal(tuna.ingredients.some((ing) => /tuna salad/i.test(ing.display || ing.name)), false);
  assert.ok(tuna.ingredients.some((ing) => /tins tuna in spring water/i.test(ing.display)));
  assert.match(tuna.instructions, /Drain the tuna well/);
  assert.match(tuna.instructions, /sliced tomatoes/);
  const shops = tuna.ingredients.map((ing) => core.shoppingIngredient(ing));
  assert.ok(shops.some((item) => /tuna/i.test(item.name) && core.assignAisle(item.name) === "cupboard"));
});

test("catalogue ids, integer times and ingredient names stay intact after the final sweep", () => {
  const catalog = loadCatalog();
  assert.equal(catalog.recipes.length, 1277);
  const ids = new Set(catalog.recipes.map((recipe) => recipe.id));
  assert.equal(ids.size, 1277);
  const bad = [];
  for (const recipe of catalog.recipes) {
    const { prepTimeMins: prep, cookTimeMins: cook, totalTimeMins: total } = recipe;
    if (![prep, cook, total].every((n) => Number.isInteger(n) && n >= 0) || total !== prep + cook || total <= 0) {
      bad.push(`${recipe.id} times`);
    }
    for (const ingredient of recipe.ingredients || []) {
      const name = String(ingredient.name || "");
      if (/^[\-–—−]/.test(name) || /^(?:x|×)\s/i.test(name) || /\s,/.test(name) || /\s[à-ÿ]/.test(name)) {
        bad.push(`${recipe.id}: ${name}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test("recipe cards and detail sheets show multi-day ferments in days", () => {
  const cjs = read("c.js");
  assert.ok(cjs.includes("cookMins>=2880?`${Math.round(cookMins/1440)} days`"));
  assert.ok(cjs.includes("if(n>=2880){const days=Math.round(n/1440);return days===1?\"1 day\":`${days} days`}"));
});
