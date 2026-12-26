const assert = require("node:assert/strict");
const test = require("node:test");
const ShoppingCore = require("../shopping-core.js");

test("parseVoiceInput converts natural spoken list into structured items", () => {
  const items = ShoppingCore.parseVoiceInput(
    "Two bottles of milk, a loaf of bread, six eggs and a bag of potatoes."
  );
  assert.equal(items.length, 4);
  assert.deepEqual(
    items.map(({ name, qty, unit, aisleId }) => ({ name, qty, unit, aisleId })),
    [
      { name: "Milk", qty: 2, unit: "bottle", aisleId: "dairy" },
      { name: "Bread", qty: 1, unit: "loaf", aisleId: "bakery" },
      { name: "Eggs", qty: 6, unit: "each", aisleId: "breakfast" },
      { name: "Potatoes", qty: 1, unit: "bag", aisleId: "fruit" },
    ]
  );
});

test("parseVoiceInput handles fractions, weights, dozen, and lead-in phrases", () => {
  const items = ShoppingCore.parseVoiceInput(
    "Please add half a dozen bananas, 1.5l orange juice and 500g pasta to my shopping list"
  );
  assert.equal(items.length, 3);
  assert.deepEqual(
    items.map(({ name, qty, unit }) => ({ name, qty, unit })),
    [
      { name: "Bananas", qty: 6, unit: "each" },
      { name: "Orange juice", qty: 1500, unit: "ml" },
      { name: "Pasta", qty: 500, unit: "g" },
    ]
  );
});

test("parseVoiceInput splits unseparated spoken items without breaking multi-word products", () => {
  const chickenBanana = ShoppingCore.parseVoiceInput("chicken banana");
  assert.deepEqual(
    chickenBanana.map((i) => ({ name: i.name, aisleId: i.aisleId })),
    [
      { name: "Chicken", aisleId: "meat" },
      { name: "Banana", aisleId: "fruit" },
    ]
  );

  const milkBreadEggs = ShoppingCore.parseVoiceInput("milk bread eggs");
  assert.deepEqual(
    milkBreadEggs.map((i) => i.name),
    ["Milk", "Bread", "Eggs"]
  );

  const mixedQty = ShoppingCore.parseVoiceInput("2 pints of milk chicken breast bananas");
  assert.deepEqual(
    mixedQty.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit })),
    [
      { name: "Milk", qty: 2, unit: "pint" },
      { name: "Chicken breast", qty: 1, unit: "each" },
      { name: "Bananas", qty: 1, unit: "each" },
    ]
  );

  const spokenRun = ShoppingCore.parseVoiceInput("two bottles of milk six eggs a loaf of bread");
  assert.deepEqual(
    spokenRun.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit })),
    [
      { name: "Milk", qty: 2, unit: "bottle" },
      { name: "Eggs", qty: 6, unit: "each" },
      { name: "Bread", qty: 1, unit: "loaf" },
    ]
  );

  const compounds = ShoppingCore.parseVoiceInput("garlic bread butter fish fingers oven chips peas salt and vinegar crisps");
  assert.deepEqual(
    compounds.map((i) => i.name),
    ["Garlic bread", "Butter", "Fish fingers", "Oven chips", "Peas", "Salt and vinegar crisps"]
  );
});

test("parseHandwritingLines parses quantities, bullets, and flags uncertain lines", () => {
  const lines = ShoppingCore.parseHandwritingLines(
    "- Milk x2\n2 bottles lemonade\n??\n1 loaf bread\n3. Apples"
  );
  assert.equal(lines.length, 5);
  assert.equal(lines[0].name, "Milk");
  assert.equal(lines[0].qty, 2);
  assert.equal(lines[1].name, "lemonade");
  assert.equal(lines[1].qty, 2);
  assert.equal(lines[1].unit, "bottle");
  assert.equal(lines[2].uncertain, true);
  assert.equal(lines[3].unit, "loaf");
  assert.equal(lines[4].name, "Apples");
});

test("resolveAisleForStore separates store layouts and distinguishes verified vs estimated", () => {
  const overrides = {
    tesco: { milk: "dairy" },
    aldi: { milk: "chilled" },
  };
  assert.deepEqual(ShoppingCore.resolveAisleForStore("Milk", [], "tesco", overrides), {
    aisleId: "dairy",
    verified: true,
  });
  assert.deepEqual(ShoppingCore.resolveAisleForStore("Milk", [], "aldi", overrides), {
    aisleId: "chilled",
    verified: true,
  });
  assert.deepEqual(ShoppingCore.resolveAisleForStore("Milk", [], "lidl", overrides), {
    aisleId: "dairy",
    verified: false,
  });
});

test("normalizeUnit supports common UK shopping units", () => {
  assert.equal(ShoppingCore.normalizeUnit("bottles").unit, "bottle");
  assert.equal(ShoppingCore.normalizeUnit("bags").unit, "bag");
  assert.equal(ShoppingCore.normalizeUnit("cartons").unit, "carton");
  assert.equal(ShoppingCore.normalizeUnit("dozen").factor, 12);
  assert.equal(ShoppingCore.normalizeUnit("pints").unit, "pint");
});
