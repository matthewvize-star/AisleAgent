const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

function loadCatalogJs() {
  const src = fs.readFileSync(path.join(root, "recipe-catalog.js"), "utf8");
  const w = {};
  new Function("window", src)(w);
  return w.RECIPE_CATALOG;
}

test("legacy image importer refuses to overwrite the verified pack", () => {
  const result = spawnSync(process.execPath, ["scripts/import-recipe-images-pack.mjs"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /legacy image importer cannot apply the v2 verified pack safely/);
});

test("verified replacement images have correct credits and placeholders have none", () => {
  const json = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
  for (const catalog of [json, loadCatalogJs()]) {
    const recipes = new Map(catalog.recipes.map((recipe) => [recipe.id, recipe]));
    for (const [id, photo] of [
      ["am-r-263", "9951852"],
      ["am-r-842", "37417602"],
      ["am-r-301", "14930760"],
      ["am-r-175", "6419570"],
      ["am-r-507", "3026801"],
    ]) {
      const recipe = recipes.get(id);
      assert.match(recipe.thumbnail, new RegExp(`/photos/${photo}/`));
      assert.equal(recipe.imageAttribution.url, `https://www.pexels.com/photo/${photo}/`);
    }
    for (const id of ["am-r-883", "bc-cheddar-crusted-chicken"]) {
      assert.equal(recipes.get(id).thumbnail, "");
      assert.equal(recipes.get(id).imageAttribution, null);
    }
    assert.match(recipes.get("bc-maque-choux").imageAttribution.credit, /stu_spivack/);
  }
});

function loadHouseData() {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const attrStart = cjs.indexOf("const HOUSE_MEAL_IMAGE_ATTRIBUTION=");
  const houseEnd = cjs.indexOf("\nconst HOUSE_MEALS_BY_ID", attrStart);
  assert.ok(attrStart >= 0 && houseEnd > attrStart, "Could not locate HOUSE_MEALS block in c.js");
  const slice = cjs.slice(attrStart, houseEnd);
  return new Function(
    "ShoppingCore",
    `${slice}; return { HOUSE_MEAL_IMAGE_ATTRIBUTION, HOUSE_MEAL_PHOTOS, HOUSE_MEALS };`
  )(core);
}

test("Recipe catalog JSON and JS load cleanly and exact source counts add up to 1,277", () => {
  const catalogJson = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
  const catalogJs = loadCatalogJs();

  assert.equal(catalogJson.recipeCount, 1277);
  assert.equal(catalogJson.recipes.length, 1277);
  assert.equal(catalogJs.recipeCount, 1277);
  assert.equal(catalogJs.recipes.length, 1277);

  const csvEditorial = catalogJs.recipes.filter(
    (r) => r.attribution?.provider === "AisleAgent" && r.untested === false
  );
  const csvUntested = catalogJs.recipes.filter(
    (r) => r.attribution?.provider === "AisleAgent" && r.untested === true
  );
  const basedCooking = catalogJs.recipes.filter((r) => r.attribution?.provider === "Based Cooking");

  assert.equal(csvEditorial.length, 840);
  assert.equal(csvUntested.length, 54);
  assert.equal(basedCooking.length, 383);
  assert.equal(csvEditorial.length + csvUntested.length + basedCooking.length, catalogJs.recipeCount);

  // Every untested recipe is explicitly marked untested: true
  for (const r of [...csvUntested, ...basedCooking]) {
    assert.equal(r.untested, true, `Expected untested: true on ${r.id} (${r.name})`);
  }
});

test("Zero duplicate IDs, zero duplicate titles, zero prohibited third-party sources, and verified image licenses only", () => {
  const catalog = loadCatalogJs();
  const { HOUSE_MEAL_IMAGE_ATTRIBUTION, HOUSE_MEAL_PHOTOS, HOUSE_MEALS } = loadHouseData();

  const ids = new Set();
  const normNames = new Set();
  const normTitle = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/\bchili\b/g, "chilli")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\bs\b/g, "")
      .trim();

  const forbidden = /bbcgoodfood|tesco\.com|mumsnet|reddit|tiktok|lemon8|themealdb|allrecipes|recipetineats|jamieoliver|boredoflunch|\.\/assets\/meals\//i;

  for (const r of catalog.recipes) {
    assert.equal(ids.has(r.id), false, `Duplicate recipe id: ${r.id}`);
    ids.add(r.id);

    const nn = normTitle(r.name);
    assert.equal(normNames.has(nn), false, `Duplicate recipe title: ${r.name}`);
    normNames.add(nn);

    const sourceMeta = JSON.stringify({
      id: r.id,
      name: r.name,
      category: r.category,
      thumbnail: r.thumbnail,
      video: r.video,
      sourceUrl: r.sourceUrl,
      attribution: r.attribution,
    });
    assert.equal(forbidden.test(sourceMeta), false, `Forbidden source or unknown image found in ${r.id}: ${r.name}`);

    if (r.thumbnail) {
      assert.match(
        r.thumbnail,
        /^(https:\/\/(images\.pexels\.com\/photos\/|thumb\.wikimedia\.org\/wikipedia\/commons\/|upload\.wikimedia\.org\/wikipedia\/commons\/|cdn\.prod\.website-files\.com\/|burst\.shopifycdn\.com\/photos\/|images\.unsplash\.com\/photo-)|\.\/assets\/food\/[a-z0-9-]+\.jpg$)/
      );
      assert.ok(
        r.imageAttribution &&
          ["Pexels", "Wikimedia Commons", "Foodiesfeed", "Burst", "Unsplash", "AisleAgent"].includes(r.imageAttribution.source),
        `Missing or invalid imageAttribution on ${r.id}`
      );
      assert.ok(r.imageAttribution.license && r.imageAttribution.credit, `Incomplete imageAttribution on ${r.id}`);
      assert.equal(
        /806363|5848742|5410411|1435735|1583884|1234535|5949887|5737241|6210747|209406/.test(r.thumbnail),
        false,
        `Banned mismatched stock photo found on ${r.id}: ${r.thumbnail}`
      );
      if (r.thumbnail.startsWith("./assets/food/")) {
        assert.ok(fs.existsSync(path.join(root, r.thumbnail.slice(2))), `Missing local food image: ${r.thumbnail}`);
      }
    }
  }

  for (const url of Object.values(HOUSE_MEAL_PHOTOS)) {
    assert.match(url, /^(https:\/\/(images\.pexels\.com\/photos\/\d+\/|images\.unsplash\.com\/photo-)|\.\/assets\/food\/[a-z0-9-]+\.jpg$)/);
    assert.equal(/\.\/assets\/meals\/|themealdb/i.test(url), false);
    assert.equal(
      /806363|5848742|5410411|1435735|1583884|1234535|5949887|5737241|539451|262959|6210747|6210876|209406/.test(url),
      false,
      `Banned mismatched stock photo found in HOUSE_MEAL_PHOTOS: ${url}`
    );
    if (url.startsWith("./assets/food/")) {
      assert.ok(fs.existsSync(path.join(root, url.slice(2))), `Missing local house meal photo: ${url}`);
    }
  }
  assert.equal(Object.keys(HOUSE_MEAL_PHOTOS).length, Object.keys(HOUSE_MEAL_IMAGE_ATTRIBUTION).length);

  assert.equal(HOUSE_MEALS.length, 26);
  for (let i = 1; i <= 26; i++) {
    assert.ok(HOUSE_MEALS.some((m) => m.id === `am-${i}`), `Missing built-in ID am-${i}`);
  }
  for (const m of HOUSE_MEALS) {
    const serialized = JSON.stringify(m);
    assert.equal(forbidden.test(serialized), false, `Forbidden source or unknown image found in house meal ${m.id}`);
    assert.ok(m.allergenNotes && m.allergenNotes.length > 0, `Missing allergenNotes on ${m.id}`);
    assert.ok(m.verificationStatus, `Missing verificationStatus on ${m.id}`);
    assert.ok(m.dietary && typeof m.dietary.vegan === "boolean", `Missing dietary flags on ${m.id}`);
    for (const ing of m.ingredients) {
      assert.equal(core.getIngredientAllergens(ing.name).known, true, `Unknown house ingredient ${ing.name} in ${m.id}`);
    }
  }

  // Runtime TheMealDB provider disabled and zero live TheMealDB fetch endpoints remain
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  assert.match(cjs, /theMealDb:\{\s*name:"TheMealDB",\s*enabled:false/);
  assert.equal(/https:\/\/[^"'`\s]*themealdb\.com/i.test(cjs), false, "No live themealdb.com endpoints should remain in c.js");
  // Never surface "Untested" or internal review notes in the user-facing recipe UI
  assert.equal(/metaParts\.push\("Untested"\)/.test(cjs), false, "Card metadata must not display Untested label");
  assert.equal(/flags\.push\(\[meal\.verificationNote/.test(cjs), false, "Modal flags must not display internal verificationNote");
});

test("Dietary and allergen filters accurately reject non-compliant dishes without false positives on plant milk or nut butter", () => {
  const catalog = loadCatalogJs();
  const { HOUSE_MEALS } = loadHouseData();
  const findCat = (sourceId) => catalog.recipes.find((r) => r.sourceId === sourceId);

  const pizza = findCat("173"); // Easy Pizza Night with Salad
  assert.equal(core.applyDietaryRestrictions(pizza, ["gluten-free"]).allowed, false);
  assert.equal(core.applyDietaryRestrictions(pizza, ["dairy-free"]).allowed, false);
  assert.equal(core.applyDietaryRestrictions(pizza, ["vegan"]).allowed, false);

  const yorkshire = findCat("189"); // Frozen Yorkshire Pudding Roast Bowl
  assert.equal(core.applyDietaryRestrictions(yorkshire, ["vegetarian"]).allowed, false);
  assert.equal(core.applyDietaryRestrictions(yorkshire, ["gluten-free"]).allowed, false);

  const mac = HOUSE_MEALS.find((m) => m.id === "am-10");
  assert.equal(core.applyDietaryRestrictions(mac, ["vegetarian"]).allowed, true);
  assert.equal(core.applyDietaryRestrictions(mac, ["dairy-free"]).allowed, false);
  assert.equal(core.applyDietaryRestrictions(mac, ["gluten-free"]).allowed, false);

  const bananaToast = findCat("1052"); // Banana Peanut Butter Toast (peanut butter & plant milk/toast)
  assert.equal(core.applyDietaryRestrictions(bananaToast, ["vegan"]).allowed, true);
  assert.equal(core.applyDietaryRestrictions(bananaToast, ["dairy-free"]).allowed, true);

  const veganStrog = findCat("619"); // Reviewed CSV sets actual_vegan=False; conservative flag must take precedence
  assert.equal(veganStrog.dietary.vegan, false);
  assert.equal(core.applyDietaryRestrictions(veganStrog, ["vegan"]).allowed, false);
  assert.equal(core.applyDietaryRestrictions(veganStrog, ["dairy-free"]).allowed, true);

  const gfBread = findCat("620"); // Gluten-Free Banana Bread
  assert.equal(core.applyDietaryRestrictions(gfBread, ["gluten-free"]).allowed, true);

  const gfPizza = findCat("625"); // Gluten-Free Pizza Base
  assert.equal(core.applyDietaryRestrictions(gfPizza, ["gluten-free"]).allowed, true);

  const peanutNoodles = findCat("737"); // Creamy Peanut & Edamame Noodles
  assert.equal(core.applyDietaryRestrictions(peanutNoodles, ["vegan"]).allowed, true);
  assert.equal(core.applyDietaryRestrictions(peanutNoodles, ["dairy-free"]).allowed, true);

  const slowCurry = findCat("539"); // Slow Cooker Chicken Curry (coconut milk)
  assert.equal(core.applyDietaryRestrictions(slowCurry, ["dairy-free"]).allowed, true);
  assert.equal(core.applyDietaryRestrictions(slowCurry, ["gluten-free"]).allowed, true);
});

test("Picky-eater catalogue remains robustly stocked after removing unverified sources", () => {
  const catalog = loadCatalogJs();
  const pickyCategories = new Set([
    "Kid-Friendly",
    "Family Classics",
    "50/50 Family",
    "Freezer Aisle",
    "Supermarket Quick",
    "One-Pan Family",
  ]);
  const picky = catalog.recipes.filter((r) => pickyCategories.has(r.category));
  const kidFriendly = catalog.recipes.filter((r) => r.category === "Kid-Friendly");

  assert.ok(kidFriendly.length >= 25, `Expected robust Kid-Friendly count, got ${kidFriendly.length}`);
  assert.ok(picky.length >= 200, `Expected >=200 picky-eater friendly recipes, got ${picky.length}`);
});
