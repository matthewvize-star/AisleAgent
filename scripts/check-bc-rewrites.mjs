#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const srcDir = process.argv[2] || "/tmp/bc-src";
const outDir = process.argv[3] || "/tmp/bc-out";
const problems = [];
let total = 0;

for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith(".json")).sort()) {
  const src = JSON.parse(fs.readFileSync(path.join(srcDir, file), "utf8"));
  const outPath = path.join(outDir, file);
  if (!fs.existsSync(outPath)) {
    problems.push(`${file}: missing output`);
    continue;
  }
  let out;
  try {
    out = JSON.parse(fs.readFileSync(outPath, "utf8"));
  } catch (error) {
    problems.push(`${file}: invalid JSON (${error.message})`);
    continue;
  }
  const byId = new Map(out.map((r) => [r.id, r]));
  for (const recipe of src) {
    total += 1;
    const row = byId.get(recipe.id);
    if (!row) {
      problems.push(`${recipe.id}: missing`);
      continue;
    }
    const steps = String(row.instructions || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (steps.length < 4 || steps.length > 10) problems.push(`${recipe.id}: ${steps.length} steps`);
    const hay = `${row.instructions}\n${(row.ingredients || []).join("\n")}`;
    if (/\b(?:cups?|ounces?|oz|lbs?|pounds?|°\s*F|aluminum|yogurt|flavor|color|saut[eé]|whatever you desire)\b/i.test(hay) || /\(~/.test(hay)) {
      problems.push(`${recipe.id}: leftover US wording or unit artefact`);
    }
    if (/Cook the poultry until no pink remains|Cook until the meat is browned with no pink remaining/.test(steps.at(-1) || "")) {
      problems.push(`${recipe.id}: appended safety line`);
    }
    if (/\b(?:bake|roast|oven)\b/i.test(row.instructions) && !/\d+\s*°\s*C/.test(row.instructions) && !/packet/i.test(row.instructions)) {
      problems.push(`${recipe.id}: oven method missing °C`);
    }
  }
}

console.log(JSON.stringify({ total, problems: problems.length, sample: problems.slice(0, 40) }, null, 2));
if (problems.length) process.exitCode = 1;
