const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("Add items search is visible, labelled and prominent on List", () => {
  assert.match(features, /＋ Add items/);
  assert.doesNotMatch(features, /Search for an item below, then tap \+ to add it/);
  assert.match(features, /productSearch\.placeholder = "Search or add an item…"/);
  assert.match(index, /placeholder="Search or add an item…"/);
  assert.match(features, /#amBrowseWrap\{border:2px solid var\(--primary\)/);
  assert.match(features, /min-height:56px!important/);
  // Latest design: Add items is a labelled List/Add subtab with a prominent
  // search panel (owner decision pending: earlier spec was always-visible).
  assert.match(features, /switchListSubtab\("add", \{ focusSearch: true \}\)/);
  assert.match(features, /listSubtabsBar,/);
});

test("first-time hint is dismissible and remembered", () => {
  assert.match(features, /aislemate-add-items-hint-v1/);
  assert.match(features, /New here\? This is where you add things/);
  assert.match(features, /btn\("Got it"/);
});

test("empty list and Shop tab have obvious add entry points", () => {
  assert.match(features, /＋ Add items to list/);
  assert.match(features, /btn\("＋ Add items"/);
  assert.match(features, /productSearch\?\.focus\(\)/);
});

test("one supermarket selector in add panel, search before selector", () => {
  assert.match(features, /controls\.replaceChildren\(\s*productSearch,\s*supermarketSelect\s*\)/);
});
