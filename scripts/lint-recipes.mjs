#!/usr/bin/env node
/**
 * Catalogue lint for AisleAgent recipes.
 * Errors fail CI; warnings are counted but allowed.
 *
 * Usage:
 *   node scripts/lint-recipes.mjs
 *   node scripts/lint-recipes.mjs --json
 *   node scripts/lint-recipes.mjs --catalog recipe-catalog.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const PLACEHOLDER =
  /\b(?:TODO|TBD|FIXME|lorem ipsum|placeholder|\[insert|xxx+|coming soon|method goes here)\b/i;
const PARSE_ARTEFACT =
  /\b(?:bone\s+-in|skin\s+-on|skin\s+-off|fat\s+-free|sugar\s+-free|gluten\s+-free|dairy\s+-free)\b/i;
const US_UNITS =
  /(?:\d+(?:\.\d+)?\s*°?\s*F\b|\b\d+(?:\.\d+)?\s*(?:cups?|ounces?|oz|pounds?|lbs?|quarts?)\b|\b\d+\s*fluid ounces?\b|[¾½¼⅔⅓]\s*(?:lb|cup))/i;
const US_TERMS =
  /\b(?:zucchini|eggplant|cilantro|scallions?|all-purpose flour|heavy cream|heavy whipping cream|confectioners'? sugar|powdered sugar|cornstarch|baking soda|broil(?:er|ed|ing)?|arugula|garbanzo beans?)\b/i;
const US_SPELLING =
  /\b(?:aluminum|color|colors|colored|flavor|flavors|flavored|yogurt|favorite|favorites|center|centers)\b/i;
const UNIT_ARTEFACT = /\(~|~\s*\d+\s*centimet|\b\d+\s*cm\s*\(~/i;
const INFORMAL = /\b(?:whatever you desire|as you desire|if you desire|enjoy!)\b/i;
const BOILERPLATE_SAFETY =
  /^(?:Cook the poultry until no pink remains|Cook the chicken until no pink remains|Cook until the meat is browned with no pink remaining|Cook until piping hot all the way through)/i;
const UK_TERMS_OK_IF_ALSO = {
  zucchini: /courgette/i,
  eggplant: /aubergine/i,
  cilantro: /coriander/i,
};

const CHICKEN =
  /\b(?:chicken|turkey|duck|poultry|poussin)\b/i;
const COOKED_POULTRY =
  /\b(?:cooked|ready[- ]cooked|leftover|rotisserie|sliced cooked|supermarket chicken)\b/i;
const PORK = /\b(?:pork|bacon|ham|gammon|sausage|chorizo|pancetta|lardons?)\b/i;
const MINCE = /\b(?:(?<!meat-free )(?<!vegetarian )(?<!meat free )mince|minced beef|minced lamb|minced pork|ground beef|ground pork|ground turkey)\b/i;
const RICE = /\b(?:rice|risotto)\b/i;
const DONENESS =
  /(?:75\s*°?\s*C|70\s*°?\s*C|no pink|juices? run clear|cooked through|thoroughly cooked|fully cooked|piping hot|steaming hot|until cooked|cooked until|no longer pink|internal temperature|core temperature|fork[- ]tender)/i;
const RICE_SAFETY =
  /(?:cool(?:ed)? (?:cooked )?rice|refrigerat(?:e|ed).{0,40}rice|reheat(?:ed)? (?:only )?once|do not reheat.{0,20}rice|leftover rice)/i;

const OVEN_COOK = /\b(?:bake|roast|air[- ]fry|preheat|heat (?:the )?oven|oven to)\b/i;
const PREHEAT = /\b(?:preheat|heat (?:the )?(?:oven|air fryer)|oven heats? to|oven to|fan oven|packet)\b/i;
const CELSIUS = /\d+\s*°?\s*C\b/i;
const FAN = /\bfan\b/i;
const GAS = /\bgas(?:\s*mark)?\s*\d|\bgas\s*\d/i;

const STOP = new Set([
  "and", "or", "the", "a", "an", "of", "to", "for", "with", "in", "on", "plus",
  "optional", "fresh", "dried", "large", "small", "medium", "about", "roughly",
  "finely", "chopped", "sliced", "diced", "grated", "minced", "crushed", "peeled",
  "cooked", "raw", "whole", "plain", "low", "salt", "pepper", "black", "white",
  "ground", "extra", "virgin", "olive", "vegetable", "sunflower", "rapeseed",
  "neutral", "cooking", "water", "ice", "cold", "hot", "warm", "boiling",
  "taste", "serve", "serving", "garnish", "to", "as", "needed", "pinch",
  "handful", "splash", "dash", "few", "some", "more", "if", "you", "like",
]);

export function loadCatalog(catalogPath) {
  const abs = path.isAbsolute(catalogPath) ? catalogPath : path.join(root, catalogPath);
  if (abs.endsWith(".js")) {
    const src = fs.readFileSync(abs, "utf8");
    const w = {};
    new Function("window", src)(w);
    return w.RECIPE_CATALOG;
  }
  return JSON.parse(fs.readFileSync(abs, "utf8"));
}

function stepsOf(recipe) {
  return String(recipe.instructions || "")
    .split(/\r?\n+/)
    .map((s) => s.replace(/^\d+[.)]\s*/, "").trim())
    .filter(Boolean);
}

function ingredientTokens(ing) {
  const raw = `${ing.display || ""} ${ing.name || ""}`.toLowerCase();
  return raw
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t));
}

function methodMentions(method, tokens) {
  const hay = method.toLowerCase();
  if (!tokens.length) return true;
  const hits = tokens.filter((t) => hay.includes(t));
  if (hits.length) return true;
  // Allow common UK/US swaps and plurals
  return tokens.some((t) => {
    const stem = t.replace(/s$/, "");
    return stem.length > 3 && hay.includes(stem);
  });
}

function ingTextSafe(ingredients, recipeName) {
  return `${recipeName || ""} ${ingredients.map((i) => `${i.name} ${i.display}`).join(" ")}`;
}

function veganAnimalHit(ingText) {
  const cleaned = ingText
    .replace(/\b(?:coconut|almond|oat|soya|soy|rice|cashew|hazelnut|pea|hemp)\s+milk\b/g, " ")
    .replace(/\b(?:peanut|almond|cashew|hazelnut|cookie|cocoa|shea)\s+butter\b/g, " ")
    .replace(/\b(?:optionally\s+)?substitute butter\b/g, " ")
    .replace(/\bbutter or regular olive oil\b/g, " ")
    .replace(/\bbutter beans?\b/g, " ")
    .replace(/\bcream(?:ed)? coconut\b/g, " ")
    .replace(/\bcoconut cream\b/g, " ")
    .replace(/\bcream of tartar\b/g, " ");
  const hit = cleaned.match(/\b(?:chicken|beef|pork|lamb|bacon|ham|mince|turkey|fish|prawn|egg|milk|cheese|butter|cream|honey|yoghurt|yogurt)\b/);
  return hit ? hit[0] : "";
}

function hasQuantity(ing) {
  const display = String(ing.display || "");
  if (/\d/.test(display) || /\b(?:pinch|handful|splash|to taste|as needed)\b/i.test(display)) {
    return true;
  }
  return Number(ing.qty) > 0 && String(ing.unit || "") !== "";
}

function issue(level, code, message, extra = {}) {
  return { level, code, message, ...extra };
}

export function lintRecipe(recipe) {
  const issues = [];
  const steps = stepsOf(recipe);
  const method = steps.join("\n");
  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  const blob = `${recipe.name || ""}\n${method}\n${ingredients.map((i) => i.display || i.name).join("\n")}`;

  if (!method.trim()) {
    issues.push(issue("error", "empty-method", "Method is empty"));
  }
  if (PLACEHOLDER.test(method) || PLACEHOLDER.test(recipe.description || "")) {
    issues.push(issue("error", "placeholder", "Placeholder or truncated text in method/description"));
  }
  if (steps.length > 0 && steps.length < 3) {
    issues.push(issue("error", "too-short", `Method has only ${steps.length} step(s)`));
  }
  if (steps.length > 14) {
    issues.push(issue("warning", "too-long", `Method has ${steps.length} steps`));
  }
  if (steps.some((s) => s.length < 12)) {
    issues.push(issue("warning", "tiny-step", "A method step is extremely short"));
  }
  if (steps.some((s) => s.length > 420)) {
    issues.push(issue("warning", "huge-step", "A method step is very long"));
  }

  const dup = new Set();
  for (const s of steps) {
    const key = s.toLowerCase();
    if (dup.has(key)) issues.push(issue("error", "duplicate-step", `Duplicated step: ${s.slice(0, 80)}`));
    dup.add(key);
  }

  if (PARSE_ARTEFACT.test(blob) || ingredients.some((i) => PARSE_ARTEFACT.test(i.name || ""))) {
    issues.push(issue("error", "parse-artefact", "Ingredient parsing artefact such as 'bone -in'"));
  }
  const garbled = ingredients.find((i) => {
    const name = String(i.name || "");
    return /^[\-–—−]/.test(name) || /\s,/.test(name) || /\s[à-ÿ]/.test(name);
  });
  if (garbled) {
    issues.push(issue("error", "garbled-ingredient", `Garbled ingredient name: ${garbled.name}`));
  }
  const leadingX = ingredients.find((i) => /^(?:x|×)\s/i.test(String(i.name || "")));
  if (leadingX) {
    issues.push(issue("error", "multipack-x", `Ingredient name starts with a multipack x: ${leadingX.name}`));
  }

  const unitHay = `${method}\n${ingredients.map((i) => i.display || i.name || "").join("\n")}`.replace(/\(\s*\d+\s*lb\s*\)/gi, "");
  if (US_UNITS.test(unitHay)) {
    issues.push(issue("error", "non-uk-units", "Non-UK units or Fahrenheit temperatures"));
  }
  const termHay = `${method}\n${ingredients.map((i) => `${i.display || ""} ${i.name || ""}`).join("\n")}`;
  if (US_TERMS.test(termHay)) {
    const term = termHay.match(US_TERMS)?.[0] || "US term";
    const allow = UK_TERMS_OK_IF_ALSO[term.toLowerCase()];
    if (!allow || !allow.test(termHay)) {
      issues.push(issue("error", "non-uk-terms", `Non-UK ingredient term: ${term}`));
    }
  }
  if (US_SPELLING.test(termHay) || /\bsaut[eé]/i.test(termHay) || /\baluminum foil\b/i.test(termHay)) {
    const hit = termHay.match(US_SPELLING)?.[0] || termHay.match(/\bsaut[eé]\w*/i)?.[0] || "aluminum foil";
    issues.push(issue("error", "us-spelling", `US spelling or term: ${hit}`));
  }
  if (UNIT_ARTEFACT.test(blob)) {
    issues.push(issue("error", "unit-artefact", "Duplicate or leftover unit conversion artefact"));
  }
  if (INFORMAL.test(method)) {
    issues.push(issue("error", "informal-method", "Method still uses informal blog wording"));
  }
  if (steps.length && BOILERPLATE_SAFETY.test(steps[steps.length - 1])) {
    issues.push(issue("error", "late-safety-line", "Safety cue is appended after the final step"));
  }
  const serveIndex = steps.findIndex((s) => /\b(?:serve|serving)\b/i.test(s));
  const lateCue = steps.findIndex((s, i) => i > 0 && BOILERPLATE_SAFETY.test(s));
  if (serveIndex >= 0 && lateCue > serveIndex) {
    issues.push(issue("error", "late-safety-line", "Safety cue appears after the serving step"));
  }

  const ovenHay = method.replace(/\bno-bake\b/gi, " ").replace(/\bbaking (?:parchment|paper|tin|tray|powder|soda)\b/gi, " ");
  if (OVEN_COOK.test(ovenHay) && !PREHEAT.test(method)) {
    issues.push(issue("error", "missing-preheat", "Oven method does not say to preheat or heat the oven"));
  }
  if (OVEN_COOK.test(ovenHay) && !CELSIUS.test(method) && !/packet/i.test(method)) {
    issues.push(issue("error", "missing-temperature", "Oven/air-fryer method is missing a °C temperature"));
  }
  if (CELSIUS.test(method) && /oven|bake|roast/i.test(method) && !FAN.test(method)) {
    issues.push(issue("warning", "missing-fan", "Oven temperature has no fan equivalent"));
  }
  const ovenTemp = /(?:1[3-9]\d|2[0-4]\d)\s*°C/.test(method);
  if (ovenTemp && /oven|bake|roast/i.test(method) && !GAS.test(method)) {
    issues.push(issue("error", "missing-gas", "Oven temperature has no gas mark"));
  }
  if (/\d+\s*°C\s*\(\d+\s*°C\s*fan\)(?!\s*\/\s*gas)/i.test(method)) {
    issues.push(issue("error", "missing-gas", "Oven temperature with a fan equivalent has no gas mark"));
  }
  const prepMins = Number(recipe.prepTimeMins);
  const cookMins = Number(recipe.cookTimeMins);
  const totalMins = Number(recipe.totalTimeMins);
  if (![prepMins, cookMins, totalMins].every((n) => Number.isInteger(n) && n >= 0) || totalMins !== prepMins + cookMins || totalMins <= 0) {
    issues.push(issue("error", "missing-times", "Recipe is missing valid prep, cook, or total times"));
  }
  const riceListed = ingredients.some((i) => /\brice\b/i.test(`${i.name || ""} ${i.display || ""}`));
  if (!riceListed && /If you have rice left over/i.test(method)) {
    issues.push(issue("error", "misplaced-rice-note", "Leftover-rice note on a recipe that does not list rice"));
  }

  const ingBlob = ingredients.map((i) => `${i.name} ${i.display}`).join(" ")
    .replace(/\b(?:chicken|beef|vegetable|fish)(?:\s+or\s+(?:chicken|beef|vegetable|fish))?\s+(?:stock|broth|bouillon|gravy|seasoning)\b/gi, " ");
  const poultryRaw = CHICKEN.test(ingBlob) && !COOKED_POULTRY.test(ingBlob);
  const minceIngredient = MINCE.test(ingBlob) && !/\b(?:meat-free|vegetarian|quorn)\b/i.test(ingBlob);
  const porkHay = ingBlob.replace(/\b(?:cooked|ready[- ]cooked)\b[^|]{0,40}\b(?:bacon|ham|sausages?)\b|\b(?:bacon|ham|sausages?)[^|]{0,40}\b(?:cooked|ready[- ]cooked)\b/gi, " ");
  const rawPork = /\b(?:pork|bacon|gammon|sausages?|chorizo|pancetta|lardons?)\b/i.test(porkHay);
  const needsDoneness = poultryRaw || minceIngredient || rawPork;
  if (needsDoneness && !DONENESS.test(method)) {
    issues.push(issue("error", "missing-doneness", "Chicken, pork or mince without a safe cooking cue"));
  }
  if (RICE.test(blob) && /leftover|reheat|fridge|refrigerat/i.test(method) && !RICE_SAFETY.test(method)) {
    issues.push(issue("warning", "rice-safety", "Rice leftovers mentioned without a cooling/reheat cue"));
  }
  if (/\braw chicken\b/i.test(method) && /\bwash(?:ing)? (?:the )?chicken\b/i.test(method)) {
    issues.push(issue("error", "unsafe-wash-chicken", "Method tells the cook to wash raw chicken"));
  }

  for (const ing of ingredients) {
    if (!hasQuantity(ing) && !/\b(?:salt|pepper|water|oil)\b/i.test(ing.name || ing.display || "")) {
      issues.push(issue("warning", "missing-qty", `Ingredient missing a clear quantity: ${ing.display || ing.name}`));
    }
    const tokens = ingredientTokens(ing);
    if (tokens.length && !methodMentions(method, tokens) && !/\b(?:salt|pepper|water)\b/i.test(ing.name || "")) {
      issues.push(issue("warning", "unused-ingredient", `Listed ingredient may be unused: ${ing.display || ing.name}`));
    }
  }

  const servings = Number(recipe.servings);
  const baking = /\b(?:biscuits?|cookies?|cakes?|breads?|muffins?|traybakes?|brownies?)\b/i.test(recipe.name || "");
  if (!Number.isFinite(servings) || servings < 1 || servings > (baking ? 36 : 16)) {
    issues.push(issue("error", "bad-servings", `Implausible servings: ${recipe.servings}`));
  }

  const prep = Number(recipe.prepTimeMins);
  const cook = Number(recipe.cookTimeMins);
  const total = Number(recipe.totalTimeMins);
  if (Number.isFinite(prep) && Number.isFinite(cook) && Number.isFinite(total)) {
    if (Math.abs(prep + cook - total) > 15 && total < prep + cook - 5) {
      issues.push(issue("warning", "time-mismatch", `Times do not add up: prep ${prep} + cook ${cook} vs total ${total}`));
    }
  }

  const dietary = recipe.dietary || {};
  const ingText = ingredients.map((i) => `${i.name} ${i.display}`).join(" ").toLowerCase();
  const meatFish = /\b(?:chicken|beef|pork|lamb|bacon|ham|turkey|duck|fish|prawn|salmon|cod|anchov|gelatine|gelatin)\b/.test(ingText)
    || (/\bmince\b/.test(ingText) && !/\b(?:meat-free|vegetarian|meat free|quorn)\b/.test(ingText));
  if (dietary.vegetarian && meatFish) {
    issues.push(issue("error", "bad-veg-tag", "Tagged vegetarian but ingredients include meat or fish"));
  }
  const animal = veganAnimalHit(ingText);
  if (dietary.vegan && animal) {
    issues.push(issue("error", "bad-vegan-tag", `Tagged vegan but ingredients include ${animal}`));
  }

  return issues;
}

export function lintCatalog(catalog) {
  const recipes = catalog.recipes || [];
  const results = [];
  const counts = { recipes: recipes.length, errors: 0, warnings: 0, flagged: 0 };
  const byCode = {};
  for (const recipe of recipes) {
    const issues = lintRecipe(recipe);
    const errors = issues.filter((i) => i.level === "error");
    const warnings = issues.filter((i) => i.level === "warning");
    counts.errors += errors.length;
    counts.warnings += warnings.length;
    if (issues.length) counts.flagged += 1;
    for (const i of issues) byCode[i.code] = (byCode[i.code] || 0) + 1;
    if (issues.length) {
      results.push({
        id: recipe.id,
        name: recipe.name,
        provider: recipe.attribution?.provider || "",
        errors,
        warnings,
      });
    }
  }
  return { counts, byCode, results };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const catFlag = args.indexOf("--catalog");
  const catalogPath = catFlag >= 0 ? args[catFlag + 1] : "recipe-catalog.js";
  const catalog = loadCatalog(catalogPath);
  const report = lintCatalog(catalog);
  if (json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    console.log(`Recipes: ${report.counts.recipes}`);
    console.log(`Flagged: ${report.counts.flagged}`);
    console.log(`Errors: ${report.counts.errors}`);
    console.log(`Warnings: ${report.counts.warnings}`);
    console.log("By code:");
    for (const [code, n] of Object.entries(report.byCode).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${code}: ${n}`);
    }
    const worst = [...report.results]
      .sort((a, b) => b.errors.length - a.errors.length || b.warnings.length - a.warnings.length)
      .slice(0, 15);
    console.log("\nWorst flagged:");
    for (const r of worst) {
      console.log(`- ${r.id} ${r.name} [${r.errors.length}e/${r.warnings.length}w] ${r.errors.map((e) => e.code).join(",")}`);
    }
  }
  if (report.counts.errors > 0) process.exitCode = 1;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) main();
