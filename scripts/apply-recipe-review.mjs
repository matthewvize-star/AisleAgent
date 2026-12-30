#!/usr/bin/env node
/**
 * Apply recipe review to the CSV sources and Based Cooking catalogue entries,
 * then regenerate recipe-catalog.json / recipe-catalog.js.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadCatalog } from "./lint-recipes.mjs";
import { reviewCatalog } from "./review-recipes.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
      } else if (c === '"') inQ = false;
      else val += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") {
      row.push(val);
      val = "";
    } else if (c === "\n") {
      row.push(val);
      rows.push(row);
      row = [];
      val = "";
    } else if (c !== "\r") val += c;
  }
  if (val || row.length) {
    row.push(val);
    rows.push(row);
  }
  return rows;
}

function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCSV(filePath, rows) {
  const text = rows.map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
  fs.writeFileSync(filePath, text);
}

function numberedMethod(instructions) {
  return String(instructions || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => `${i + 1}. ${s}`)
    .join("\n");
}

function boolStr(v) {
  return v ? "True" : "False";
}

function main() {
  const original = loadCatalog("recipe-catalog.js");
  fs.writeFileSync(path.join(root, "data/recipe-review-before.json"), JSON.stringify({
    recipes: original.recipes.map((r) => ({
      id: r.id,
      name: r.name,
      instructions: r.instructions,
      ingredients: (r.ingredients || []).map((i) => i.display || i.name),
    })),
  }));

  const reviewed = reviewCatalog(original);
  const byId = new Map(reviewed.catalog.recipes.map((r) => [r.id, r]));

  const recipesPath = path.join(root, "data/aislemate_recipes_one_row_each.csv");
  const instPath = path.join(root, "data/aislemate_instructions.csv");
  const recipeRows = parseCSV(fs.readFileSync(recipesPath, "utf8"));
  const instRows = parseCSV(fs.readFileSync(instPath, "utf8"));
  const recipeHdr = recipeRows[0];
  const instHdr = instRows[0];
  const rIdx = Object.fromEntries(recipeHdr.map((h, i) => [h, i]));
  const iIdx = Object.fromEntries(instHdr.map((h, i) => [h, i]));

  for (let i = 1; i < recipeRows.length; i++) {
    const id = `am-r-${String(recipeRows[i][rIdx.recipe_id] || "").trim()}`;
    const recipe = byId.get(id);
    if (!recipe) continue;
    recipeRows[i][rIdx.ingredient] = recipe.ingredients.map((ing) => ing.display).join(" | ");
    if (rIdx.actual_vegetarian != null) recipeRows[i][rIdx.actual_vegetarian] = boolStr(recipe.dietary?.vegetarian);
    if (rIdx.actual_vegan != null) recipeRows[i][rIdx.actual_vegan] = boolStr(recipe.dietary?.vegan);
    if (rIdx.actual_gluten_free != null) recipeRows[i][rIdx.actual_gluten_free] = boolStr(recipe.dietary?.glutenFree);
    if (rIdx.actual_dairy_free != null) recipeRows[i][rIdx.actual_dairy_free] = boolStr(recipe.dietary?.dairyFree);
    if (rIdx.servings != null) recipeRows[i][rIdx.servings] = String(recipe.servings);
  }

  for (let i = 1; i < instRows.length; i++) {
    const id = `am-r-${String(instRows[i][iIdx.recipe_id] || "").trim()}`;
    const recipe = byId.get(id);
    if (!recipe) continue;
    instRows[i][iIdx.method] = numberedMethod(recipe.instructions);
    if (recipe.tips) instRows[i][iIdx.tip] = recipe.tips;
    if (recipe.description) instRows[i][iIdx.description] = recipe.description;
  }

  writeCSV(recipesPath, recipeRows);
  writeCSV(instPath, instRows);

  const catalogJson = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
  catalogJson.recipes = catalogJson.recipes.map((recipe) => {
    if (recipe.attribution?.provider !== "Based Cooking") return recipe;
    return byId.get(recipe.id) || recipe;
  });
  fs.writeFileSync(path.join(root, "recipe-catalog.json"), JSON.stringify(catalogJson, null, 2));

  const built = spawnSync(process.execPath, [path.join(root, "scripts/build-recipe-db.mjs")], {
    cwd: root,
    encoding: "utf8",
  });
  if (built.status !== 0) {
    console.error(built.stdout);
    console.error(built.stderr);
    process.exit(built.status || 1);
  }

  fs.writeFileSync(path.join(root, "data/recipe-review-snapshot.json"), JSON.stringify({
    stats: reviewed.stats,
    examples: reviewed.examples,
  }, null, 2));
  console.log(JSON.stringify(reviewed.stats, null, 2));
}

main();
