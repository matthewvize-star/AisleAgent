import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const ShoppingCore = require(path.join(root, "shopping-core.js"));

function parseCSV(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let val = "";
  let inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inQ) {
      if (c === '"' && clean[i + 1] === '"') {
        val += '"';
        i++;
      } else if (c === '"') {
        inQ = false;
      } else {
        val += c;
      }
    } else {
      if (c === '"') inQ = true;
      else if (c === ",") {
        row.push(val);
        val = "";
      } else if (c === "\n") {
        row.push(val);
        rows.push(row);
        row = [];
        val = "";
      } else if (c !== "\r") {
        val += c;
      }
    }
  }
  if (val || row.length) {
    row.push(val);
    rows.push(row);
  }
  const hdr = rows[0];
  return rows
    .slice(1)
    .filter((r) => r.some((x) => x !== ""))
    .map((r) => {
      const obj = {};
      hdr.forEach((h, i) => {
        obj[h] = r[i] ?? "";
      });
      return obj;
    });
}

const SAFE_CSV_SOURCES = new Set([
  "AisleAgent Chef-Style (original)",
  "AisleAgent Kitchen (original)",
  "Original Dataset (Generated)",
  "AisleAgent World Kitchen (original)",
  "Supermarket Quick / Dataset Extension",
  "Supermarket Freezer / Dataset Extension",
  "Supermarket 50/50 / Dataset Extension",
  "AisleAgent Original",
  "Original (written by Claude, untested)",
]);

const VERIFIED_PEXELS_IMAGES = {
  "401": {
    url: "https://images.pexels.com/photos/5014596/pexels-photo-5014596.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
  "402": {
    url: "https://images.pexels.com/photos/4589138/pexels-photo-4589138.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
  "403": {
    url: "https://images.pexels.com/photos/35325869/pexels-photo-35325869.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
  "404": {
    url: "https://images.pexels.com/photos/8751405/pexels-photo-8751405.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
  "405": {
    url: "https://images.pexels.com/photos/28908099/pexels-photo-28908099.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
  "458": {
    url: "https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg",
    source: "Pexels",
    license: "Pexels License (commercial use permitted)",
    credit: "Photo via Pexels",
  },
};

const CUISINE_CATEGORIES = new Set([
  "Chinese",
  "Japanese",
  "Korean",
  "Thai",
  "Vietnamese",
  "Indian",
  "Turkish",
  "Moroccan",
  "Greek",
  "Caribbean",
  "African",
  "Middle Eastern",
  "Mexican",
  "Italian",
  "French",
  "Spanish",
]);

function cleanCategory(cat) {
  const s = String(cat || "").trim();
  if (s === "Mumsnet-Style" || s === "Mumsnet Community") return "Family Classics";
  if (s === "Reddit-Style") return "Trending Comfort";
  if (s === "Retro-Style") return "Classic Comfort";
  return s || "Everyday Meals";
}

function splitMethodSteps(methodText) {
  const raw = String(methodText || "").trim();
  if (!raw) return "";
  // Put each numbered step ("1. ... 2. ...") on its own line and strip redundant number prefix since <ol> renders numbers.
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\s+(?=\d+\.\s+[A-Z0-9])/g, "\n")
    .split(/\n+/)
    .map((line) => line.replace(/^\d+\.\s*/, "").trim())
    .filter(Boolean);
  return normalized.join("\n");
}

function parseMins(value) {
  if (value === 0 || value === "0") return 0;
  if (value == null || value === "") return null;
  const n = parseInt(value, 10);
  return Number.isInteger(n) ? n : null;
}

function minuteMentions(step) {
  const found = [];
  const text = String(step || "")
    .replace(/½/g, ".5")
    .replace(/(\d)\s*\.5/g, "$1.5")
    .replace(/\b(?:within|up to)\s+\d+(?:\s*[–-]\s*\d+)?\s*(?:hours?|days?|weeks?|months?)\b/gi, " ")
    .replace(/\b(?:taste|check|try)\s+after\s+\d+\s*(?:hours?|days?)\b/gi, " ");
  for (const match of text.matchAll(/(?:(\d+(?:\.\d+)?)\s*[–-]\s*)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)\b/gi)) {
    const high = Number(match[2]);
    const unit = match[3].toLowerCase();
    found.push(unit.startsWith("h") ? high * 60 : high);
  }
  for (const match of text.matchAll(/(?:(\d+)\s*[–-]\s*)?(\d+)\s*(days?)\b/gi)) {
    found.push(Number(match[2]) * 24 * 60);
  }
  if (!found.length && /\b\d+\s*(?:–|-)?\s*\d*\s*seconds?\b/i.test(text)) found.push(1);
  return found;
}

function estimateTimes(instructions, name) {
  const steps = String(instructions || "")
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=\.)\s+(?=[A-Z])/))
    .map((s) => s.trim())
    .filter(Boolean);
  const title = String(name || "");
  const noCookDish = /\b(?:salsa|za'?atar|zaatar|trifle)\b/i.test(title);
  let prep = 0;
  let cook = 0;
  for (const step of steps) {
    const mins = minuteMentions(step);
    if (!mins.length) continue;
    const longest = Math.max(...mins);
    const waiting = /\b(?:chill|rest|marinate|prove|rise|soak|cool|stand|refrigerat\w*|leave (?:to|for|at)|ferment)\b/i.test(step);
    const cooking = /\b(?:cook|bake|roast|fry|simmer|boil|grill|griddle|barbecue|oven|air-fry|stew|braise|poach|steam|reduce|toast)\b/i.test(step);
    const activeCook = /\b(?:bake|roast|fry|simmer|boil|grill|griddle)\b/i.test(step);
    if (waiting && longest >= 30 && !activeCook) prep += longest;
    else if (cooking && !noCookDish) cook += longest;
    else prep += longest;
  }
  if (prep <= 0) prep = Math.min(30, Math.max(5, steps.length * 3));
  if (noCookDish) cook = 0;
  if (cook <= 0 && !noCookDish && steps.some((s) => /\b(?:cook|bake|roast|fry|frying pan|simmer|boil|grill|oven|air-fry|toast)\b/i.test(s))) {
    const cookedMins = steps.flatMap((s) => minuteMentions(s)).filter((n) => n > 0 && n < 30);
    cook = cookedMins.length ? Math.max(...cookedMins) : 10;
  }
  return { prep, cook };
}

function recipeTimes(prepRaw, cookRaw, totalRaw, instructions, name) {
  let prep = parseMins(prepRaw);
  let cook = parseMins(cookRaw);
  const total = parseMins(totalRaw);
  if (prep == null || cook == null) {
    const est = estimateTimes(instructions, name);
    if (prep == null) prep = est.prep;
    if (cook == null) cook = est.cook;
  }
  if (total != null && total > prep + cook) prep += total - (prep + cook);
  prep = Math.round(prep);
  cook = Math.round(cook);
  let sum = prep + cook;
  if (sum <= 0) {
    prep = 5;
    sum = 5;
  }
  return { prepTimeMins: prep, cookTimeMins: cook, totalTimeMins: sum };
}

function parseBool(v) {
  return String(v || "").trim().toLowerCase() === "true";
}

function normTitle(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bchili\b/g, "chilli")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bs\b/g, "")
    .trim();
}

function deriveEmoji(cat, mealType, name) {
  const s = `${cat} ${mealType} ${name}`.toLowerCase();
  if (/pizza/.test(s)) return "🍕";
  if (/burger/.test(s)) return "🍔";
  if (/taco|fajita|burrito|quesadilla|nachos/.test(s)) return "🌮";
  if (/pasta|spaghetti|lasagne|mac|risotto|noodle|ramen|gnocchi/.test(s)) return "🍝";
  if (/curry|dhal|dal|tikka|korma|masala|laksa/.test(s)) return "🍛";
  if (/fish|cod|salmon|prawn|tuna|scampi|mackerel/.test(s)) return "🐟";
  if (/soup|stew|chilli|chili|casserole/.test(s)) return "🍲";
  if (/salad/.test(s)) return "🥗";
  if (/breakfast|egg|porridge|pancake|toast|bagel|oats|bircher/.test(s)) return "🍳";
  if (/cake|crumble|pudding|brownie|cookie|muffin|tart|dessert|mousse/.test(s)) return "🍰";
  if (/bread|loaf|bun|roll|focaccia|sourdough/.test(s)) return "🍞";
  if (/chicken|roast|turkey|duck/.test(s)) return "🍗";
  return "🍽️";
}

function parseIngredientsList(rawPipe) {
  return String(rawPipe || "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((display) => {
      const p = ShoppingCore.parseIngredient(display);
      const name = String(p.name || display)
        .replace(/\b(bone|skin|fat|sugar|gluten|dairy)\s+-(in|on|off|free)\b/gi, "$1-$2")
        .replace(/\s+,/g, ",")
        .trim();
      return {
        name: name || display,
        qty: p.qty || 1,
        unit: p.unit || "each",
        display,
      };
    });
}

function computeVerifiedDietary(ingredients, csvRow, overridesLog) {
  const mapCols = [
    ["vegetarian", "actual_vegetarian", "vegetarian"],
    ["vegan", "actual_vegan", "vegan"],
    ["glutenFree", "actual_gluten_free", "gluten-free"],
    ["dairyFree", "actual_dairy_free", "dairy-free"],
  ];
  const out = {};
  for (const [prop, col, coreReq] of mapCols) {
    const csvVal = parseBool(csvRow[col]);
    const res = ShoppingCore.applyDietaryRestrictions({ name: csvRow.recipe_name, ingredients }, [coreReq]);
    if (csvVal && !res.allowed) {
      out[prop] = false;
      overridesLog.push({
        recipeId: csvRow.recipe_id,
        recipeName: csvRow.recipe_name,
        flag: coreReq,
        from: true,
        to: false,
        reason: res.violations.length
          ? `Ingredient violation: ${res.violations.join(", ")}`
          : `Unknown ingredients: ${res.unknownIngredients.join(", ")}`,
      });
    } else {
      out[prop] = csvVal;
    }
  }
  // Vegan strictly implies vegetarian & dairyFree
  if (out.vegan) {
    out.vegetarian = true;
    out.dairyFree = true;
  }
  return out;
}

function deriveBasedCookingDietary(recipe) {
  const out = {};
  for (const [prop, coreReq] of [
    ["vegetarian", "vegetarian"],
    ["vegan", "vegan"],
    ["glutenFree", "gluten-free"],
    ["dairyFree", "dairy-free"],
  ]) {
    const res = ShoppingCore.applyDietaryRestrictions({ name: recipe.name, ingredients: recipe.ingredients }, [coreReq]);
    out[prop] = res.allowed;
  }
  return out;
}

function main() {
  const recipesCsv = parseCSV(
    fs.readFileSync(path.join(root, "data/aislemate_recipes_one_row_each.csv"), "utf8")
  );
  const instCsv = parseCSV(
    fs.readFileSync(path.join(root, "data/aislemate_instructions.csv"), "utf8")
  );
  const instById = new Map(instCsv.map((r) => [String(r.recipe_id).trim(), r]));
  const oldCatalog = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));

  const safeCsvRows = recipesCsv.filter((r) => SAFE_CSV_SOURCES.has(r.source));
  const heldBackCsvRows = recipesCsv.filter((r) => !SAFE_CSV_SOURCES.has(r.source));

  const dietaryOverrides = [];
  const csvRecipes = [];
  const csvNormNames = new Set();

  for (const r of safeCsvRows) {
    const id = String(r.recipe_id).trim();
    const ir = instById.get(id) || {};
    const ingredients = parseIngredientsList(r.ingredient);
    const dietary = computeVerifiedDietary(ingredients, r, dietaryOverrides);
    const cleanedCat = cleanCategory(r.category);
    const cuisine = CUISINE_CATEGORIES.has(cleanedCat) ? cleanedCat : "";
    const pexels = VERIFIED_PEXELS_IMAGES[id] || null;
    const isUntestedWritten = r.source === "Original (written by Claude, untested)";

    const entry = {
      id: `am-r-${id}`,
      sourceId: id,
      name: r.recipe_name.trim(),
      thumbnail: pexels ? pexels.url : "",
      imageAttribution: pexels
        ? {
            source: pexels.source,
            license: pexels.license,
            credit: pexels.credit,
            url: pexels.url,
          }
        : null,
      emoji: deriveEmoji(cleanedCat, r.meal_type, r.recipe_name),
      ingredients,
      servings: Math.max(1, parseInt(r.servings, 10) || 4),
      cuisine,
      category: cleanedCat,
      mealType: String(r.meal_type || "").trim(),
      difficulty: String(r.difficulty || "").trim(),
      method: cleanedCat,
      description: String(ir.description || r.refined_description || "").trim(),
      instructions: splitMethodSteps(ir.method),
      ...recipeTimes(
        ir.preparation_time_mins,
        ir.cooking_time_mins,
        ir.total_time_mins || r.refined_total_time_mins || r.total_time_mins,
        splitMethodSteps(ir.method),
        r.recipe_name
      ),
      tips: String(ir.tip || "").trim(),
      storage: String(ir.storage || "").trim(),
      equipment: String(ir.equipment || "").trim(),
      dietary,
      allergenNotes: String(ir.allergen_notes || r.allergen_notes || "Always check product labels.").trim(),
      untested: isUntestedWritten,
      notTestCooked: true,
      verificationStatus: isUntestedWritten ? "untested" : "editorial-not-test-cooked",
      verificationNote: isUntestedWritten
        ? "Untested recipe (original draft; not test-cooked)"
        : "Editorially reviewed (AI perspectives; not physically test-cooked)",
      video: "",
      sourceUrl: "",
      attribution: {
        provider: "AisleAgent",
        source: r.source,
        license: "AisleAgent curated original",
      },
    };
    csvRecipes.push(entry);
    csvNormNames.add(normTitle(entry.name));
  }

  // Handle Based Cooking & TheMealDB from old catalog
  const removedTheMealDb = oldCatalog.recipes.filter((r) => r.attribution?.provider === "TheMealDB");
  const allBasedCooking = oldCatalog.recipes.filter((r) => r.attribution?.provider === "Based Cooking");
  const replacedBasedCooking = [];
  const keptBasedCooking = [];
  const seenBcNorm = new Set();
  const duplicateBcSkipped = [];

  for (const r of allBasedCooking) {
    const kn = normTitle(r.name);
    if (csvNormNames.has(kn)) {
      replacedBasedCooking.push(r);
      continue;
    }
    if (seenBcNorm.has(kn)) {
      duplicateBcSkipped.push(r);
      continue;
    }
    seenBcNorm.add(kn);
    const ingredients = parseIngredientsList(
      (r.ingredients || []).map((it) => it.display || it.name).join("|")
    );
    const dietary = deriveBasedCookingDietary({ ...r, ingredients });
    const times = recipeTimes(r.prepTimeMins, r.cookTimeMins, r.totalTimeMins, r.instructions, r.name);
    keptBasedCooking.push({
      ...r,
      ingredients,
      ...times,
      thumbnail: "",
      imageAttribution: null,
      emoji: deriveEmoji(r.method || "", "", r.name),
      category: r.cuisine || r.method || "Community Classics",
      mealType: "dinner",
      dietary,
      tips: r.tips || "",
      storage: r.storage || "",
      equipment: r.equipment || "",
      allergenNotes: "Always check product labels and declared allergens.",
      untested: true,
      notTestCooked: true,
      verificationStatus: "community-public-domain",
      verificationNote: "Public domain community recipe (untested by AisleAgent)",
    });
  }

  const allCatalogRecipes = [...csvRecipes, ...keptBasedCooking].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  // Verify zero unknown ingredients in csvRecipes
  const unknownInCsv = [];
  for (const r of csvRecipes) {
    for (const ing of r.ingredients) {
      const info = ShoppingCore.getIngredientAllergens(ing.name);
      if (!info.known) unknownInCsv.push(`${r.id}:${ing.name}`);
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    recipeCount: allCatalogRecipes.length,
    recipes: allCatalogRecipes,
  };

  fs.writeFileSync(path.join(root, "recipe-catalog.json"), JSON.stringify(payload, null, 2));
  fs.writeFileSync(path.join(root, "recipe-catalog.js"), `window.RECIPE_CATALOG=${JSON.stringify(payload)};\n`);

  // Write compact audit report to stdout + temporary json for HOUSE_MEALS update verification
  const report = {
    beforeCount: oldCatalog.recipes.length,
    removedTheMealDbCount: removedTheMealDb.length,
    replacedBasedCookingCount: replacedBasedCooking.length,
    duplicateBcSkipped: duplicateBcSkipped.map((x) => `${x.id}:${x.name}`),
    keptBasedCookingCount: keptBasedCooking.length,
    csvTotalCount: recipesCsv.length,
    heldBackCsvCount: heldBackCsvRows.length,
    safeCsvEditorialCount: csvRecipes.filter((r) => !r.untested).length,
    safeCsvUntestedCount: csvRecipes.filter((r) => r.untested).length,
    safeCsvTotalCount: csvRecipes.length,
    finalCatalogCount: allCatalogRecipes.length,
    unknownIngredientsInCsv: unknownInCsv.length,
    dietaryOverridesCount: dietaryOverrides.length,
    dietaryOverrides,
    imagesKeptCount: allCatalogRecipes.filter((r) => r.thumbnail).length,
    imagesBlankCount: allCatalogRecipes.filter((r) => !r.thumbnail).length,
    pickyEaterCategoryCounts: {
      "Kid-Friendly": csvRecipes.filter((r) => r.category === "Kid-Friendly").length,
      "Family Classics": csvRecipes.filter((r) => r.category === "Family Classics").length,
      "50/50 Family": csvRecipes.filter((r) => r.category === "50/50 Family").length,
      "Freezer Aisle": csvRecipes.filter((r) => r.category === "Freezer Aisle").length,
      "Supermarket Quick": csvRecipes.filter((r) => r.category === "Supermarket Quick").length,
      "One-Pan Family": csvRecipes.filter((r) => r.category === "One-Pan Family").length,
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main();
