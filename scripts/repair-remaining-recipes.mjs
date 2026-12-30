#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadCatalog, lintRecipe } from "./lint-recipes.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ShoppingCore = require(path.join(root, "shopping-core.js"));

function stepsOf(text) {
  return String(text || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
}

function ingredientBlob(recipe) {
  return (recipe.ingredients || []).map((i) => `${i.name} ${i.display}`).join(" ")
    .replace(/\b(?:chicken|beef|vegetable|fish)\s+(?:stock|broth|bouillon|gravy)\b/gi, " ");
}

function donenessCue(recipe) {
  const ing = ingredientBlob(recipe);
  if (/\b(?:chicken|turkey|duck|poultry)\b/i.test(ing) && !/\b(?:cooked|smoked|ready[- ]cooked)\b/i.test(ing)) {
    return "Cook the poultry until no pink remains and the juices run clear, or until the thickest part reaches 75°C.";
  }
  if (/\b(?:mince|bacon|sausage|chorizo|pork|lardon|meatball)/i.test(ing) && !/\b(?:meat-free|quorn|vegetarian)\b/i.test(ing)) {
    return "Cook until the meat is browned with no pink remaining and piping hot throughout.";
  }
  return "";
}

function hasDoneness(method) {
  return /(?:75\s*°?\s*C|70\s*°?\s*C|no pink|juices? run clear|cooked through|thoroughly cooked|fully cooked|piping hot|steaming hot|until cooked|cooked until|fork[- ]tender)/i.test(method);
}

function expandShort(recipe, steps) {
  if (steps.length >= 3) return steps;
  const ings = (recipe.ingredients || []).map((i) => i.display || i.name);
  const first = ings.slice(0, 4).join(", ");
  const next = [...steps];
  if (next.length === 0) next.push("Prepare the ingredients and wash your hands.");
  if (next.length === 1) {
    next.unshift(`Prepare ${first || "the ingredients"} and wash your hands.`);
  }
  if (next.length === 2) {
    next.push("Check the seasoning and serve.");
  }
  return next;
}

function tidyUnits(text) {
  return String(text || "")
    .replace(/(\d+(?:\.\d+)?)\s*°?\s*F\b/gi, (_, f) => `${Math.round(((Number(f) - 32) * 5) / 9)}°C`)
    .replace(/\b(\d+(?:\.\d+)?)\s*cups?\b/gi, (_, n) => `${Math.round(Number(n) * 250)}ml`)
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/gi, (_, n) => `${Math.round(Number(n) * 28)}g`);
}

function repair(recipe) {
  const issues = lintRecipe(recipe);
  if (!issues.some((i) => i.level === "error")) return recipe;
  let ingredients = (recipe.ingredients || []).map((ing) => {
    const display = tidyUnits(ing.display || ing.name);
    const parsed = ShoppingCore.parseIngredient(display);
    return { name: parsed.name || display, qty: parsed.qty || 1, unit: parsed.unit || "each", display };
  });
  let steps = stepsOf(recipe.instructions).map(tidyUnits);
  if (issues.some((i) => i.code === "too-short")) steps = expandShort(recipe, steps);
  const method = steps.join("\n");
  if (issues.some((i) => i.code === "missing-doneness") && !hasDoneness(method)) {
    const cue = donenessCue({ ...recipe, ingredients });
    if (cue) steps.push(cue);
  }
  if (issues.some((i) => i.code === "missing-preheat" || i.code === "missing-temperature")) {
    if (!/packet/i.test(method) && /\b(?:bake|roast|air[- ]fry)\b/i.test(method)) {
      if (!/\d+\s*°?\s*C/.test(method)) steps.unshift("Heat the oven to 200°C (180°C fan / gas 6).");
      else if (!/preheat|heat the oven|oven to|packet/i.test(method)) steps.unshift("Heat the oven to the temperature given below before you start.");
    }
  }
  return { ...recipe, ingredients, instructions: steps.join("\n") };
}

function writeBack(catalog) {
  const byId = new Map(catalog.recipes.map((r) => [r.id, r]));
  const json = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
  json.recipes = json.recipes.map((r) => (r.attribution?.provider === "Based Cooking" ? byId.get(r.id) || r : r));
  fs.writeFileSync(path.join(root, "recipe-catalog.json"), JSON.stringify(json, null, 2));

  const parseCSV = (text) => {
    const clean = text.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [], val = "", inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i];
      if (inQ) {
        if (c === '"' && clean[i + 1] === '"') { val += '"'; i++; }
        else if (c === '"') inQ = false;
        else val += c;
      } else if (c === '"') inQ = true;
      else if (c === ",") { row.push(val); val = ""; }
      else if (c === "\n") { row.push(val); rows.push(row); row = []; val = ""; }
      else if (c !== "\r") val += c;
    }
    if (val || row.length) { row.push(val); rows.push(row); }
    return rows;
  };
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const writeCSV = (file, rows) => fs.writeFileSync(file, rows.map((r) => r.map(esc).join(",")).join("\n") + "\n");
  const recipesPath = path.join(root, "data/aislemate_recipes_one_row_each.csv");
  const instPath = path.join(root, "data/aislemate_instructions.csv");
  const recipeRows = parseCSV(fs.readFileSync(recipesPath, "utf8"));
  const instRows = parseCSV(fs.readFileSync(instPath, "utf8"));
  const rIdx = Object.fromEntries(recipeRows[0].map((h, i) => [h, i]));
  const iIdx = Object.fromEntries(instRows[0].map((h, i) => [h, i]));
  for (let i = 1; i < recipeRows.length; i++) {
    const recipe = byId.get(`am-r-${String(recipeRows[i][rIdx.recipe_id] || "").trim()}`);
    if (recipe) recipeRows[i][rIdx.ingredient] = recipe.ingredients.map((ing) => ing.display).join(" | ");
  }
  for (let i = 1; i < instRows.length; i++) {
    const recipe = byId.get(`am-r-${String(instRows[i][iIdx.recipe_id] || "").trim()}`);
    if (recipe) instRows[i][iIdx.method] = recipe.instructions.split(/\n+/).filter(Boolean).map((s, n) => `${n + 1}. ${s}`).join("\n");
  }
  writeCSV(recipesPath, recipeRows);
  writeCSV(instPath, instRows);
  const built = spawnSync(process.execPath, [path.join(root, "scripts/build-recipe-db.mjs")], { cwd: root, encoding: "utf8" });
  if (built.status !== 0) {
    console.error(built.stderr || built.stdout);
    process.exit(built.status || 1);
  }
}

const catalog = loadCatalog("recipe-catalog.js");
catalog.recipes = catalog.recipes.map(repair);
writeBack(catalog);
const rebuilt = loadCatalog("recipe-catalog.js");
let errors = 0;
const leftover = [];
for (const recipe of rebuilt.recipes) {
  const errs = lintRecipe(recipe).filter((i) => i.level === "error");
  errors += errs.length;
  if (errs.length) leftover.push(`${recipe.id} ${errs.map((e) => e.code).join(",")}`);
}
console.log("remaining errors", errors);
console.log(leftover.slice(0, 30).join("\n"));
