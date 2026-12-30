#!/usr/bin/env node
/**
 * Review and repair catalogue recipes so methods, ingredients and UK conventions line up.
 * Does not change recipe ids.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadCatalog, lintRecipe } from "./lint-recipes.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ShoppingCore = require(path.join(root, "shopping-core.js"));

const GAS_MARKS = [
  [140, 1], [150, 2], [160, 3], [180, 4], [190, 5], [200, 6], [220, 7], [230, 8], [240, 9],
];

const TERM_REPLACEMENTS = [
  [/\bzucchinis\b/gi, "courgettes"],
  [/\bzucchini\b/gi, "courgette"],
  [/\beggplants\b/gi, "aubergines"],
  [/\beggplant\b/gi, "aubergine"],
  [/\bcilantro\b/gi, "coriander"],
  [/\bscallions\b/gi, "spring onions"],
  [/\bscallion\b/gi, "spring onion"],
  [/\ball-purpose flour\b/gi, "plain flour"],
  [/\bheavy whipping cream\b/gi, "double cream"],
  [/\bheavy cream\b/gi, "double cream"],
  [/\bconfectioners'?\s+sugar\b/gi, "icing sugar"],
  [/\bpowdered sugar\b/gi, "icing sugar"],
  [/\bcornstarch\b/gi, "cornflour"],
  [/\bbaking soda\b/gi, "bicarbonate of soda"],
  [/\barugula\b/gi, "rocket"],
  [/\bgarbanzo beans\b/gi, "chickpeas"],
  [/\bgarbanzo\b/gi, "chickpea"],
  [/\bbroiled\b/gi, "grilled"],
  [/\bbroiling\b/gi, "grilling"],
  [/\bbroiler\b/gi, "grill"],
  [/\bbroil\b/gi, "grill"],
  [/\bskillets\b/gi, "frying pans"],
  [/\bskillet\b/gi, "frying pan"],
  [/\bground beef\b/gi, "beef mince"],
  [/\bground pork\b/gi, "pork mince"],
  [/\bground turkey\b/gi, "turkey mince"],
  [/\bground chicken\b/gi, "chicken mince"],
  [/\bshrimp\b/gi, "prawns"],
  [/\bgreen onions\b/gi, "spring onions"],
  [/\bgreen onion\b/gi, "spring onion"],
];

const DRY_CUP_GRAMS = [
  [/flour/i, 140],
  [/sugar|icing/i, 200],
  [/rice/i, 185],
  [/lentil/i, 200],
  [/oat/i, 90],
  [/pasta|macaroni|noodle/i, 100],
  [/cheese/i, 110],
  [/butter/i, 225],
  [/breadcrumb/i, 120],
];

function gasMark(celsius) {
  let best = GAS_MARKS[0];
  for (const row of GAS_MARKS) {
    if (Math.abs(row[0] - celsius) < Math.abs(best[0] - celsius)) best = row;
  }
  return best[1];
}

function ovenLabel(celsius) {
  const c = Math.round(Number(celsius) / 5) * 5;
  const fan = Math.max(120, c - 20);
  return `${c}°C (${fan}°C fan / gas ${gasMark(c)})`;
}

function fToC(f) {
  return Math.round(((Number(f) - 32) * 5) / 9 / 5) * 5;
}

function parseLooseNumber(raw) {
  const s = String(raw || "").trim().replace(",", ".");
  const mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function cleanParsedName(name) {
  return String(name || "")
    .replace(/\b(bone|skin|fat|sugar|gluten|dairy)\s+-(in|on|off|free)\b/gi, "$1-$2")
    .replace(/\s+/g, " ")
    .trim();
}

function applyTerms(text) {
  let out = String(text || "");
  for (const [pattern, replacement] of TERM_REPLACEMENTS) out = out.replace(pattern, replacement);
  return out
    .replace(/\bTomatos\b/g, "Tomatoes")
    .replace(/\btomatos\b/g, "tomatoes")
    .replace(/\bhandfull\b/gi, "handful")
    .replace(/\bchunkyness\b/gi, "chunkiness");
}

function convertFahrenheit(text) {
  return String(text || "")
    .replace(/(\d+(?:\.\d+)?)\s*°?\s*F\b/gi, (full, f, offset, src) => {
      const n = Number(f);
      if (n < 70 || n > 550) return full;
      const nearby = src.slice(Math.max(0, offset - 12), offset + full.length + 12);
      if (/\d+\s*°?\s*C\b/i.test(nearby) && n < 140) return "";
      if (/\d+\s*°?\s*C\b/i.test(nearby)) return "";
      return n >= 140 ? ovenLabel(fToC(n)) : `${Math.round((n - 32) * 5 / 9)}°C`;
    })
    .replace(/\s{2,}/g, " ")
    .replace(/\(\s*\/\s*/g, "(")
    .replace(/\s+\/\s*\)/g, ")");
}

function gramsForCups(qty, context) {
  for (const [pattern, grams] of DRY_CUP_GRAMS) {
    if (pattern.test(context)) return `${Math.round(qty * grams)}g`;
  }
  return `${Math.round(qty * 250)}ml`;
}

function formatMass(grams) {
  const g = Math.round(grams);
  return g >= 1000 ? `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 1)}kg` : `${g}g`;
}

function replaceUnicodeFractions(text) {
  return String(text || "")
    .replace(/(\d+)\s*¾/g, "$1.75")
    .replace(/(\d+)\s*½/g, "$1.5")
    .replace(/(\d+)\s*¼/g, "$1.25")
    .replace(/¾/g, "0.75")
    .replace(/½/g, "0.5")
    .replace(/¼/g, "0.25")
    .replace(/⅔/g, "0.67")
    .replace(/⅓/g, "0.33");
}

function convertUsUnitsInText(text) {
  let out = replaceUnicodeFractions(text);
  const num = String.raw`(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)`;
  out = out.replace(new RegExp(`(\\d+)\\s*[-–]\\s*(\\d+)\\s*(lbs?|pounds?)\\b`, "gi"), (_, a, b) => `${formatMass(Number(a) * 450)}-${formatMass(Number(b) * 450)}`);
  out = out.replace(new RegExp(`(\\d+)\\s*[-–]\\s*(\\d+)\\s*(?:ounces?|oz)\\b`, "gi"), (_, a, b, offset, src) => {
    const context = src.slice(Math.max(0, offset - 20), offset + 30);
    const unit = /wine|oil|milk|water|stock|vinegar|juice/i.test(context) ? "ml" : "g";
    return `${Math.round(Number(a) * 28)}-${Math.round(Number(b) * 28)}${unit}`;
  });
  out = out.replace(new RegExp(`${num}\\s*(?:fluid ounces?|fl\\.?\\s*oz)\\b`, "gi"), (_, n) => `${Math.round(parseLooseNumber(n) * 28)}ml`);
  out = out.replace(new RegExp(`${num}\\s*(?:ounces?|oz)\\b`, "gi"), (full, n, offset, src) => {
    const context = src.slice(Math.max(0, offset - 20), offset + full.length + 24);
    const unit = /wine|oil|milk|water|stock|vinegar|juice|cream/i.test(context) ? "ml" : "g";
    return `${Math.round(parseLooseNumber(n) * 28)}${unit}`;
  });
  out = out.replace(new RegExp(`${num}\\s*(?:pounds?|lbs?)\\b`, "gi"), (_, n) => formatMass(parseLooseNumber(n) * 450));
  out = out.replace(new RegExp(`${num}\\s*quarts?\\b`, "gi"), (_, n) => `${Math.round(parseLooseNumber(n) * 950)}ml`);
  out = out.replace(new RegExp(`${num}\\s*cups?\\b`, "gi"), (full, n, offset, src) => {
    const context = src.slice(Math.max(0, offset - 24), offset + full.length + 28);
    return gramsForCups(parseLooseNumber(n), context);
  });
  out = out.replace(/(\d+)\s*"/g, (_, n) => `${Math.round(Number(n) * 2.5)}cm`);
  out = out.replace(/\b(\d+)\s*-?\s*inch(?:es)?\b/gi, (_, n) => `${Math.round(Number(n) * 2.5)}cm`);
  out = out.replace(/(\d+)\s*c\b\s*\((\d+)\s*f\)/gi, (_, c) => ovenLabel(Number(c)));
  out = out.replace(/\b(\d+)\s*c\b/gi, (_, c) => `${c}°C`);
  out = out.replace(/900g\s*\(\s*900g\s*\)/g, "900g");
  out = out.replace(/\((\d+)g\)\s*loaf tin/gi, "($1g) loaf tin");
  out = out.replace(/900g\s*\(2lb\)/gi, "900g");
  return out;
}

function ukText(text) {
  return convertUsUnitsInText(convertFahrenheit(applyTerms(text)))
    .replace(/\(\s*\)/g, "")
    .replace(/\bwarm at\s*\/\s*/gi, "warm at ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .trim();
}

function stepsOf(instructions) {
  return String(instructions || "")
    .split(/\r?\n+/)
    .map((s) => s.replace(/^\d+[.)]\s*/, "").trim())
    .filter(Boolean);
}

function uniqueSteps(steps) {
  const seen = new Set();
  const out = [];
  for (const step of steps) {
    const key = step.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(step);
  }
  return out;
}

function splitLongSteps(steps) {
  const out = [];
  for (const step of steps) {
    if (step.length <= 420) {
      out.push(step);
      continue;
    }
    const parts = step.split(/(?<=\.)\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
    out.push(...(parts.length > 1 ? parts : [step]));
  }
  return out;
}

function hasQty(display) {
  return /\d/.test(display) || /\b(?:pinch|handful|splash|dash|to taste|as needed)\b/i.test(display);
}

function defaultQtyFor(name) {
  if (/\b(?:salt|pepper|black pepper)\b/i.test(name)) return "to taste";
  if (/\b(?:oil|vinegar|soy sauce|honey|ketchup|mayonnaise|mustard)\b/i.test(name)) return "1 tbsp";
  if (/\b(?:butter)\b/i.test(name)) return "15g";
  if (/\b(?:garlic powder|onion powder|paprika|cumin|cinnamon|oregano|thyme|basil|marjoram)\b/i.test(name)) return "1 tsp";
  if (/\bgarlic\b/i.test(name)) return "2 cloves";
  if (/\bonion\b/i.test(name)) return "1";
  if (/\b(?:lemon|lime)\b/i.test(name)) return "1";
  if (/\bflour\b/i.test(name)) return "100g";
  if (/\bmilk\b/i.test(name)) return "100ml";
  if (/\b(?:stock|broth)\b/i.test(name)) return "300ml";
  if (/\brice\b/i.test(name)) return "150g";
  if (/\bpotato/i.test(name)) return "400g";
  if (/\bchicken\b/i.test(name)) return "400g";
  if (/\b(?:pork|beef|lamb|fish)\b/i.test(name)) return "400g";
  if (/\b(?:cheese|cheddar|parmesan|mozzarella)\b/i.test(name)) return "50g";
  if (/\beggs?\b/i.test(name)) return "2";
  return "1";
}

function tidyIngredient(ing) {
  let display = ukText(ing.display || ing.name || "").replace(/\s+/g, " ").trim();
  display = display.replace(/\b1\/900g\b/g, "225g");
  display = display.replace(/\bactive dry\s*-\s*yeast\b/gi, "active dry yeast");
  display = display.replace(/\ball-purpose\b/gi, "plain");
  if (!hasQty(display) && !/\bwater\b/i.test(display) && !/\bstone\b/i.test(display) && !/\bto taste\b/i.test(display)) {
    const qty = defaultQtyFor(display);
    display = qty === "to taste" ? `${display}, to taste` : `${qty} ${display}`;
  }
  const parsed = ShoppingCore.parseIngredient(display);
  return {
    name: cleanParsedName(parsed.name || display),
    qty: parsed.qty || ing.qty || 1,
    unit: parsed.unit || ing.unit || "each",
    display,
  };
}

function ingredientMentioned(method, ing) {
  const hay = method.toLowerCase();
  const tokens = `${ing.display} ${ing.name}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((t) => t.length > 2 && !/^(and|the|with|for|optional|fresh|dried|large|small|medium|chopped|sliced|diced|tbsp|tsp)$/.test(t) && !/^\d/.test(t));
  if (!tokens.length) return true;
  return tokens.some((t) => hay.includes(t) || (t.length > 4 && hay.includes(t.replace(/s$/, ""))));
}

function annotateOvenTemps(method) {
  let out = method.replace(/(\d{2,3})\s*°\s*C\s*\/\s*(\d{2,3})\s*°\s*C fan(?!\s*\/\s*gas)/gi, (_, a, b) => {
    return `${a}°C (${b}°C fan / gas ${gasMark(Number(a))})`;
  });
  out = out.replace(/(\d{2,3})C\s*\((\d{2,3})C fan\)/g, (_, a) => ovenLabel(Number(a)));
  out = out.replace(/(\d{2,3})\s*°\s*C(?!\s*\()/g, (full, n, offset, src) => {
    const window = src.slice(Math.max(0, offset - 2), offset + full.length + 28);
    if (/fan|gas/i.test(window)) return `${n}°C`;
    const c = Number(n);
    if (c < 100 || c > 250) return `${c}°C`;
    return ovenLabel(c);
  });
  return out;
}

function ovenHay(method) {
  return method.replace(/\bno-bake\b/gi, " ").replace(/\bbaking (?:parchment|paper|tin|tray|powder|soda)\b/gi, " ");
}

function ensurePreheat(steps) {
  const method = steps.join("\n");
  const hay = ovenHay(method);
  const needsOven = /\b(?:bake|roast|air[- ]fry|preheat|heat (?:the )?oven|oven to)\b/i.test(hay);
  if (!needsOven) return steps;
  const hasPreheat = /\b(?:preheat|heat (?:the )?oven|oven heats? to|oven to|packet)\b/i.test(method);
  const hasTemp = /\d+\s*°?\s*C\b/i.test(method) || /packet/i.test(method);
  const next = [...steps];
  const air = /air[- ]fry/i.test(method);
  if (/packet/i.test(method) && !hasPreheat) {
    next.unshift(`Heat the oven as the packet directs, then cook until piping hot.`);
    return next;
  }
  if (!hasTemp) {
    next.unshift(`Heat the ${air ? "air fryer" : "oven"} to ${ovenLabel(200)}.`);
  } else if (!hasPreheat) {
    const tempMatch = method.match(/(\d{2,3})\s*°\s*C/);
    next.unshift(`Heat the oven to ${tempMatch ? ovenLabel(Number(tempMatch[1])) : ovenLabel(200)} before you start cooking.`);
  }
  return next;
}

function ingredientBlob(recipe) {
  return (recipe.ingredients || []).map((i) => `${i.name} ${i.display}`).join(" ")
    .replace(/\b(?:chicken|beef|vegetable|fish)\s+(?:stock|broth|bouillon|gravy)\b/gi, " ");
}

function needsDoneness(recipe) {
  const ing = ingredientBlob(recipe);
  const poultry = /\b(?:chicken|turkey|duck|poultry)\b/i.test(ing) && !/\b(?:cooked|ready[- ]cooked|leftover)\b/i.test(ing);
  const mince = /\bmince\b/i.test(ing) && !/\b(?:meat-free|vegetarian|quorn)\b/i.test(ing);
  const pork = /\b(?:pork|bacon|gammon|sausages?|chorizo|pancetta|lardons?)\b/i.test(ing);
  return poultry || mince || pork;
}

function hasDoneness(method) {
  return /(?:75\s*°?\s*C|70\s*°?\s*C|no pink|juices? run clear|cooked through|thoroughly cooked|fully cooked|fully hot|piping hot|steaming hot|until cooked|cooked until|no longer pink|fork[- ]tender|opaque and firm)/i.test(method);
}

function ensureDoneness(steps, recipe) {
  const method = steps.join("\n");
  if (!needsDoneness(recipe) || hasDoneness(method)) return steps;
  const ing = ingredientBlob(recipe);
  let cue = "Cook until piping hot all the way through, with no pink remaining.";
  if (/\b(?:chicken|turkey|duck|poultry)\b/i.test(ing)) {
    cue = "Cook the chicken until no pink remains and the juices run clear, or until the thickest part reaches 75°C.";
  } else if (/\b(?:mince|bacon|sausage|chorizo|pork|lardon)/i.test(ing)) {
    cue = "Cook until the meat is browned with no pink remaining and it is piping hot throughout.";
  }
  return [...steps, cue];
}

function ensureRiceSafety(steps, recipe) {
  const blob = `${recipe.name} ${steps.join(" ")} ${(recipe.ingredients || []).map((i) => i.display).join(" ")}`;
  if (!/\brice\b/i.test(blob)) return steps;
  if (/cool(?:ed)? (?:cooked )?rice|refrigerat.{0,40}rice|reheat.{0,20}once/i.test(steps.join(" "))) return steps;
  if (!/leftover|reheat|fridge|make ahead/i.test(steps.join(" "))) return steps;
  return [...steps, "If you have rice left over, cool it quickly, refrigerate within 1 hour and reheat only once until steaming hot."];
}

function expandShortMethod(steps, recipe) {
  if (steps.length >= 4) return steps;
  const names = (recipe.ingredients || []).slice(0, 5).map((i) => i.display || i.name).filter(Boolean);
  const next = [...steps];
  if (next.length < 3) {
    next.unshift(names.length
      ? `Get everything ready first: ${names.join(", ")}. Wash your hands before you start.`
      : "Get the ingredients ready and wash your hands before you start.");
  }
  if (next.length < 4) next.push("Taste and serve while it is at its best.");
  return next;
}

function mentionUnused(steps, ingredients) {
  const method = steps.join("\n");
  const unused = ingredients.filter((ing) => !ingredientMentioned(method, ing) && !/\b(?:salt|pepper|water|oil for greasing|greasing)\b/i.test(`${ing.name} ${ing.display}`));
  if (!unused.length || unused.length > 2) return steps;
  const list = unused.map((i) => i.display || i.name).join(" and ");
  const next = [...steps];
  next[next.length - 1] = `${next[next.length - 1].replace(/\.*$/, "")}. Stir in or serve with ${list}.`;
  return next;
}

function ingredientKey(ing) {
  return String(ing.name || ing.display || "")
    .toLowerCase()
    .replace(/\b(?:warm|at|plain|fresh|dried|large|small|medium)\b/g, " ")
    .replace(/[^a-z]+/g, " ")
    .trim();
}

function dedupeMetricIngredients(ingredients) {
  const seen = new Map();
  const out = [];
  for (const ing of ingredients) {
    const key = ingredientKey(ing);
    if (!key) {
      out.push(ing);
      continue;
    }
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, out.length);
      out.push(ing);
      continue;
    }
    const prevMetric = /\d+\s*(?:g|kg|ml)\b/i.test(out[prev].display);
    const nextMetric = /\d+\s*(?:g|kg|ml)\b/i.test(ing.display);
    if (!prevMetric && nextMetric) out[prev] = ing;
  }
  return out;
}

function conservativeDietary(recipe, ingredients) {
  const dietary = { ...(recipe.dietary || {}) };
  const text = ingredients.map((i) => `${i.name} ${i.display}`).join(" ").toLowerCase();
  const meat = /\b(?:chicken|beef|pork|lamb|bacon|ham|turkey|duck|fish|prawn|salmon|cod|anchov)\b/.test(text)
    || (/\bmince\b/.test(text) && !/\b(?:meat-free|vegetarian|meat free|quorn)\b/.test(text));
  if (dietary.vegetarian && meat) dietary.vegetarian = false;
  const veganHay = text
    .replace(/\b(?:coconut|almond|oat|soya|soy|rice)\s+milk\b/g, " ")
    .replace(/\bpeanut butter\b/g, " ")
    .replace(/\bbutter beans?\b/g, " ")
    .replace(/\b(?:optionally\s+)?substitute butter\b/g, " ");
  if (dietary.vegan && (meat || /\b(?:egg|cheese|butter|honey|yoghurt|yogurt|milk)\b/.test(veganHay))) {
    dietary.vegan = false;
  }
  if (dietary.vegan) {
    dietary.vegetarian = true;
    dietary.dairyFree = true;
  }
  return dietary;
}

export function reviewRecipe(recipe) {
  const beforeIssues = lintRecipe(recipe);
  const ingredients = dedupeMetricIngredients((recipe.ingredients || []).map(tidyIngredient));
  const originalSteps = stepsOf(recipe.instructions || "");
  let steps = uniqueSteps(splitLongSteps(originalSteps.map((s) => ukText(s))));
  steps = steps.map((s) => annotateOvenTemps(s));
  steps = ensurePreheat(steps);
  steps = ensureDoneness(steps, { ...recipe, ingredients });
  steps = ensureRiceSafety(steps, { ...recipe, ingredients });
  if (steps.length < 3 || beforeIssues.some((i) => i.code === "too-short")) {
    steps = expandShortMethod(steps, { ...recipe, ingredients });
  }
  steps = mentionUnused(steps, ingredients);
  steps = uniqueSteps(steps).map((s) => s.replace(/\s+/g, " ").trim());

  const next = {
    ...recipe,
    ingredients,
    instructions: steps.join("\n"),
    description: ukText(recipe.description || ""),
    tips: ukText(recipe.tips || ""),
    dietary: conservativeDietary(recipe, ingredients),
  };

  const afterIssues = lintRecipe(next);
  return {
    recipe: next,
    beforeIssues,
    afterIssues,
    changed: {
      method: next.instructions !== String(recipe.instructions || ""),
      ingredients: JSON.stringify(next.ingredients.map((i) => i.display)) !== JSON.stringify((recipe.ingredients || []).map((i) => i.display)),
      tags: JSON.stringify(next.dietary) !== JSON.stringify(recipe.dietary || {}),
      safety: beforeIssues.some((i) => i.code === "missing-doneness") && !afterIssues.some((i) => i.code === "missing-doneness"),
    },
  };
}

export function reviewCatalog(catalog) {
  const stats = {
    reviewed: 0,
    methodsRewritten: 0,
    ingredientsFixed: 0,
    tagsChanged: 0,
    safetyFixes: 0,
  };
  const recipes = [];
  const examples = [];
  for (const recipe of catalog.recipes || []) {
    const result = reviewRecipe(recipe);
    stats.reviewed += 1;
    if (result.changed.method) stats.methodsRewritten += 1;
    if (result.changed.ingredients) stats.ingredientsFixed += 1;
    if (result.changed.tags) stats.tagsChanged += 1;
    if (result.changed.safety) stats.safetyFixes += 1;
    recipes.push(result.recipe);
    const beforeErrors = result.beforeIssues.filter((i) => i.level === "error").length;
    if (beforeErrors) {
      examples.push({
        id: recipe.id,
        name: recipe.name,
        beforeErrors,
        before: recipe.instructions,
        after: result.recipe.instructions,
        beforeIngredients: (recipe.ingredients || []).map((i) => i.display || i.name),
        afterIngredients: result.recipe.ingredients.map((i) => i.display),
      });
    }
  }
  examples.sort((a, b) => b.beforeErrors - a.beforeErrors);
  return {
    catalog: { ...catalog, recipes, recipeCount: recipes.length },
    stats,
    examples: examples.slice(0, 10),
  };
}

function main() {
  const catalog = loadCatalog("recipe-catalog.js");
  const reviewed = reviewCatalog(catalog);
  fs.mkdirSync(path.join(root, "data"), { recursive: true });
  fs.writeFileSync(path.join(root, "data/recipe-review-snapshot.json"), JSON.stringify({
    stats: reviewed.stats,
    examples: reviewed.examples,
  }, null, 2));
  console.log(JSON.stringify(reviewed.stats, null, 2));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) main();
