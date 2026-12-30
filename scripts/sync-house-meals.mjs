#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalog } from "./lint-recipes.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = loadCatalog("recipe-catalog.js");
const byId = new Map(catalog.recipes.map((r) => [r.id, r]));
const cjsPath = path.join(root, "c.js");
let cjs = fs.readFileSync(cjsPath, "utf8");
const start = cjs.indexOf("const HOUSE_MEALS=");
const marker = "].map(({ingredientsRaw";
const end = cjs.indexOf(marker, start);
if (start < 0 || end < 0) throw new Error("HOUSE_MEALS block not found");
const meals = JSON.parse(cjs.slice(start + "const HOUSE_MEALS=".length, end + 1));
let updated = 0;
for (const meal of meals) {
  const cat = meal.catalogRecipeId && byId.get(meal.catalogRecipeId);
  if (!cat) continue;
  if (meal.instructions !== cat.instructions) {
    meal.instructions = cat.instructions;
    updated += 1;
  }
  if (cat.tips) meal.tips = cat.tips;
  if (cat.description) meal.description = cat.description;
}
cjs = `${cjs.slice(0, start)}const HOUSE_MEALS=${JSON.stringify(meals)}${cjs.slice(end + 1)}`;
fs.writeFileSync(cjsPath, cjs);
console.log(JSON.stringify({ updated, total: meals.length }));
