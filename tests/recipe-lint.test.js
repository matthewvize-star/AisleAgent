const test = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

test("catalogue lint reports zero errors across every recipe", async () => {
  const lint = await import(pathToFileURL(path.join(root, "scripts/lint-recipes.mjs")).href);
  const catalog = lint.loadCatalog("recipe-catalog.js");
  assert.equal(catalog.recipes.length, 1277);
  const report = lint.lintCatalog(catalog);
  const errorRecipes = report.results.filter((r) => r.errors.length);
  assert.equal(
    report.counts.errors,
    0,
    errorRecipes.slice(0, 8).map((r) => `${r.id} ${r.errors.map((e) => e.code).join(",")}`).join(" | ")
  );
  assert.ok(report.counts.warnings >= 0);
  console.log(`recipe lint warnings: ${report.counts.warnings} across ${report.counts.flagged} flagged recipes`);
});
