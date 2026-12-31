const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Didn't have lives only inside the Shop item modal, never as a row pill or List/end-of-shop toggle", () => {
  const features = read("aislemate-features.js");
  const cjs = read("c.js");

  // Modal gates Didn't have / Put back strictly to active Shop view (not List or end-of-shop).
  assert.match(features, /const onShop = !viewTour\.hidden && !document\.body\.classList\.contains\("in-end-of-shop"\);/);
  assert.match(features, /if \(allowMissing && onShop\) \{\s*actionBtns\.push\(btn\(missing \? "Put back" : "Didn't have it"/);

  // Shop-only modal gate; no clickable row toggle button for Didn't have.
  assert.match(features, /attachItemLongPress\(row, sec, it, \{ allowMissing: Boolean\(opts\?\.missingInModal\) \}\);/);
  assert.match(features, /missingInModal:\s*true/);
  assert.ok(!features.includes('btn("Didn\'t have"'));
  assert.ok(!cjs.includes("Didn't have"));

  // Counts and basket totals exclude missing items.
  assert.match(cjs, /function remainingIn\(sec\)/);
  assert.match(features, /filter\(\(it\) => !isItemMissing\(s, it\)\)/);
  assert.match(features, /remainingIn = \(sec\) => baseRemainingIn\(sec\)\.filter\(\(it\) => !isItemMissing\(sec, it\)\);/);

  // Toast with Undo & end-of-shop summary section with Put back / Add to new list.
  assert.ok(features.includes("Didn't have — ${it.name} (saved for later)"));
  assert.ok(features.includes("missingSet(list).delete(key);"));
  assert.ok(features.includes("`Didn't have (${missingEntries.length})`"));
  assert.ok(features.includes("Put back"));
  assert.match(features, /to a new list/);
});

test("Long-press item modal clears text selection and blocks selection handles outside inputs", () => {
  const features = read("aislemate-features.js");

  assert.match(features, /label\.item,\.am-dialog,\.am-dialog button,\.am-dialog h3\{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important/);
  assert.match(features, /\.am-dialog input,\.am-dialog textarea,\.am-dialog select\{-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important/);
  assert.ok(features.includes("function clearTextSelection()"));
  assert.match(features, /function openItemActionMenu\([^)]*\)\s*\{\s*clearTextSelection\(\);/);
  assert.ok(features.includes('row.addEventListener("selectstart"'));
  assert.ok(features.includes('cancelBtn.style.minHeight = "48px";'));
});

test("appBack closes change log, Recipes leave warning (Stay), and first-recipe-add dialogs", () => {
  const features = read("aislemate-features.js");

  assert.ok(features.includes("if (listLogDialog.open) { listLogDialog.close(); return true; }"));
  assert.ok(features.includes('if (recipeLeaveDialog.open) { recipeLeaveDialogPendingDest = ""; recipeLeaveDialog.close(); return true; }'));
  assert.ok(features.includes("if (firstRecipeAddDialog.open) { firstRecipeAddDialog.close(); return true; }"));

  // Escape/cancel on leave warning dialog also keeps user browsing Recipes.
  assert.match(features, /recipeLeaveDialog\.addEventListener\("cancel", \(e\) => \{\s*e\.preventDefault\(\);\s*recipeLeaveDialogPendingDest = "";\s*recipeLeaveDialog\.close\(\);/);
});
