const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

test("getUnitStepConfig returns dynamic steps and defaults per UOM", () => {
  assert.equal(ShoppingCore.getUnitStepConfig("each").step, 1);
  assert.equal(ShoppingCore.getUnitStepConfig("bottle").step, 1);
  assert.equal(ShoppingCore.getUnitStepConfig("pack").step, 1);
  assert.equal(ShoppingCore.getUnitStepConfig("g").step, 50);
  assert.equal(ShoppingCore.getUnitStepConfig("g").defaultQty, 100);
  assert.equal(ShoppingCore.getUnitStepConfig("kg").step, 0.5);
  assert.equal(ShoppingCore.getUnitStepConfig("kg").defaultQty, 1);
  assert.equal(ShoppingCore.getUnitStepConfig("ml").step, 50);
  assert.equal(ShoppingCore.getUnitStepConfig("ml").defaultQty, 250);
  assert.equal(ShoppingCore.getUnitStepConfig("l").step, 0.5);
  assert.equal(ShoppingCore.getUnitStepConfig("litres").unit, "ml");
});

test("stepItemQty steps dynamically by UOM and reaches 0 cleanly without negatives", () => {
  // Count units: step 1
  assert.equal(ShoppingCore.stepItemQty(1, "each", 1), 2);
  assert.equal(ShoppingCore.stepItemQty(1, "each", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(0, "each", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(2, "bottle", -1), 1);

  // Grams & ml: step 50
  assert.equal(ShoppingCore.stepItemQty(100, "g", 1), 150);
  assert.equal(ShoppingCore.stepItemQty(100, "g", -1), 50);
  assert.equal(ShoppingCore.stepItemQty(50, "g", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(25, "g", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(250, "ml", 1), 300);
  assert.equal(ShoppingCore.stepItemQty(50, "ml", -1), 0);

  // Kilograms & litres: step 0.5 without float drift
  assert.equal(ShoppingCore.stepItemQty(1, "kg", 1), 1.5);
  assert.equal(ShoppingCore.stepItemQty(1.5, "kg", -1), 1);
  assert.equal(ShoppingCore.stepItemQty(0.5, "kg", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(0.3, "l", -1), 0);
  assert.equal(ShoppingCore.stepItemQty(1, "l", 1), 1.5);
});

test("convertQtyForUnitChange converts metric pairs, preserves counts, and defaults across dimensions", () => {
  // Metric mass
  assert.equal(ShoppingCore.convertQtyForUnitChange(500, "g", "kg"), 0.5);
  assert.equal(ShoppingCore.convertQtyForUnitChange(1, "kg", "g"), 1000);
  assert.equal(ShoppingCore.convertQtyForUnitChange(1.5, "kg", "g"), 1500);

  // Metric volume
  assert.equal(ShoppingCore.convertQtyForUnitChange(250, "ml", "l"), 0.25);
  assert.equal(ShoppingCore.convertQtyForUnitChange(2, "l", "ml"), 2000);

  // Count/container <-> count/container preserves qty
  assert.equal(ShoppingCore.convertQtyForUnitChange(4, "each", "pack"), 4);
  assert.equal(ShoppingCore.convertQtyForUnitChange(3, "bottle", "tin"), 3);

  // Crossing between count and measure picks target default
  assert.equal(ShoppingCore.convertQtyForUnitChange(2, "each", "g"), 100);
  assert.equal(ShoppingCore.convertQtyForUnitChange(2, "each", "ml"), 250);
  assert.equal(ShoppingCore.convertQtyForUnitChange(2, "each", "kg"), 1);
  assert.equal(ShoppingCore.convertQtyForUnitChange(250, "ml", "bottle"), 1);
  assert.equal(ShoppingCore.convertQtyForUnitChange(500, "g", "each"), 1);
});

test("formatQtyValue strips trailing zeros cleanly", () => {
  assert.equal(ShoppingCore.formatQtyValue(0), "0");
  assert.equal(ShoppingCore.formatQtyValue(1), "1");
  assert.equal(ShoppingCore.formatQtyValue(1.5), "1.5");
  assert.equal(ShoppingCore.formatQtyValue(0.25), "0.25");
  assert.equal(ShoppingCore.formatQtyValue(250), "250");
});

test("UI wires inline UOM dropdown, dynamic +/- stepper, and zero-to-remove in search, list rows, and edit dialog", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");

  // renderItemRow allows stepping to 0 to remove instead of disabling at <= 1
  assert.ok(!cjs.includes("minus.disabled=it.qty<=1"));
  assert.ok(cjs.includes("ShoppingCore.stepItemQty(it.qty,uom,-1)"));

  // addProductToList deduplicates by productCode when available
  assert.ok(cjs.includes("String(item.productCode)===code"));

  // Global product search wires inline UOM select + dynamic stepper + undo removal
  assert.ok(features.includes("am-catalog-qtybar"));
  assert.ok(features.includes("am-uom-select"));
  assert.ok(features.includes("am-qty-stepper"));
  assert.ok(features.includes("am-qty-step-btn"));
  assert.ok(features.includes("is-remove"));
  assert.ok(features.includes("window._amSyncProductCards = syncAllProductCardControls"));

  // Edit dialog allows 0 to remove and converts qty on unit switch
  assert.ok(features.includes("Quantity (0 removes)"));
  assert.ok(features.includes("min: 0, step: String(initStepCfg.step)"));
});
