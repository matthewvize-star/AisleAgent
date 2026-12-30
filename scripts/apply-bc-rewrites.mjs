#!/usr/bin/env node
/**
 * Apply genuine bc-* method rewrites, then rebuild the catalogue.
 * Recipe ids stay unchanged.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ShoppingCore = require(path.join(root, "shopping-core.js"));

function parseIngredient(display) {
  const parsed = ShoppingCore.parseIngredient(display);
  const name = String(parsed.name || display)
    .replace(/\b(bone|skin|fat|sugar|gluten|dairy)\s+-(in|on|off|free)\b/gi, "$1-$2")
    .trim();
  return {
    name: name || display,
    qty: parsed.qty || 1,
    unit: parsed.unit || "each",
    display,
  };
}

function loadRewrites(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const map = new Map();
  for (const file of files) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    for (const row of rows) {
      if (!row?.id || !row.instructions) throw new Error(`Bad rewrite in ${file}`);
      map.set(row.id, row);
    }
  }
  return map;
}

const rewriteDir = process.argv[2] || path.join(root, "data/bc-rewrites");
const rewrites = loadRewrites(rewriteDir);
const catalog = JSON.parse(fs.readFileSync(path.join(root, "recipe-catalog.json"), "utf8"));
let applied = 0;
catalog.recipes = catalog.recipes.map((recipe) => {
  const rewrite = rewrites.get(recipe.id);
  if (!rewrite) return recipe;
  applied += 1;
  return {
    ...recipe,
    ingredients: (rewrite.ingredients || recipe.ingredients.map((i) => i.display)).map(parseIngredient),
    instructions: String(rewrite.instructions).trim(),
  };
});
fs.writeFileSync(path.join(root, "recipe-catalog.json"), JSON.stringify(catalog, null, 2));

const built = spawnSync(process.execPath, [path.join(root, "scripts/build-recipe-db.mjs")], {
  cwd: root,
  encoding: "utf8",
});
if (built.status !== 0) {
  console.error(built.stderr || built.stdout);
  process.exit(built.status || 1);
}
console.log(JSON.stringify({ rewrites: rewrites.size, applied }, null, 2));
