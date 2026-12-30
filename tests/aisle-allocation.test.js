const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

test("specific exception rules beat broad aisle keywords", () => {
  for (const name of ["oat milk", "almond milk", "rice milk", "soya milk", "soy milk", "vanilla yoghurt", "coconut yoghurt"]) {
    assert.equal(core.assignAisle(name), "dairy", name);
  }
  assert.equal(core.assignAisle("soured cream"), "chilled");
  assert.equal(core.assignAisle("sour cream"), "chilled");

  assert.equal(core.assignAisle("wine vinegar"), "cupboard");
  assert.equal(core.assignAisle("cider vinegar"), "cupboard");
  assert.equal(core.assignAisle("balsamic vinegar"), "cupboard");
  assert.equal(core.assignAisle("wine"), "alcohol");
  assert.equal(core.assignAisle("cider"), "alcohol");

  assert.equal(core.assignAisle("garlic cloves"), "fruit");
  assert.equal(core.assignAisle("cloves"), "cupboard");
  assert.equal(core.assignAisle("whole cloves"), "cupboard");

  assert.equal(core.assignAisle("sponge cake"), "bakery");
  assert.equal(core.assignAisle("jam sponge"), "bakery");
  assert.equal(core.assignAisle("victoria sponge"), "bakery");
  assert.equal(core.assignAisle("washing up sponge"), "house");
  assert.equal(core.assignAisle("sponge"), "house");

  assert.equal(core.assignAisle("tuna"), "cupboard");
  assert.equal(core.assignAisle("tuna chunks"), "cupboard");
  assert.equal(core.assignAisle("tinned tuna"), "cupboard");
  assert.equal(core.assignAisle("tuna steak"), "meat");

  assert.equal(core.assignAisle("sweet & sour"), "cupboard");
  assert.equal(core.assignAisle("sweet & sour sauce"), "cupboard");
  assert.equal(core.assignAisle("sweet and sour"), "cupboard");
  assert.equal(core.assignAisle("sweets"), "treats");

  assert.equal(core.assignAisle("tea towels"), "house");
  assert.equal(core.assignAisle("tea towel"), "house");
  assert.equal(core.assignAisle("rich tea"), "treats");
  assert.equal(core.assignAisle("tea cake"), "bakery");
  assert.equal(core.assignAisle("teacake"), "bakery");
  assert.equal(core.assignAisle("tea"), "hotdrinks");
  assert.equal(core.assignAisle("tea bags"), "hotdrinks");

  assert.equal(core.assignAisle("cadbury dairy milk"), "treats");
  assert.equal(core.assignAisle("dairy milk"), "treats");
  assert.equal(core.assignAisle("milk"), "dairy");

  assert.equal(core.assignAisle("sun cream"), "health");
  assert.equal(core.assignAisle("suncream"), "health");
  assert.equal(core.assignAisle("cream of tartar"), "breakfast");
  assert.equal(core.assignAisle("cream soda"), "drinks");
  assert.equal(core.assignAisle("double cream"), "dairy");

  assert.equal(core.assignAisle("jelly beans"), "treats");
  assert.equal(core.assignAisle("heinz beans"), "cupboard");
  assert.equal(core.assignAisle("baked beans"), "cupboard");
  assert.equal(core.assignAisle("green beans"), "fruit");

  assert.equal(core.assignAisle("sun-dried tomatoes"), "cupboard");
  assert.equal(core.assignAisle("mixed herbs"), "cupboard");
  assert.equal(core.assignAisle("dried mint"), "cupboard");
  assert.equal(core.assignAisle("lime pickle"), "cupboard");
  assert.equal(core.assignAisle("tomatoes"), "fruit");
  assert.equal(core.assignAisle("mint"), "fruit");
  assert.equal(core.assignAisle("lime"), "fruit");

  assert.equal(core.assignAisle("water chestnut"), "cupboard");
  assert.equal(core.assignAisle("lemon juice"), "cupboard");
  assert.equal(core.assignAisle("lime juice"), "cupboard");
  assert.equal(core.assignAisle("vegetable suet"), "breakfast");
  assert.equal(core.assignAisle("water"), "drinks");
  assert.equal(core.assignAisle("orange juice"), "drinks");
  assert.equal(core.assignAisle("orange squash"), "drinks");
});

test("tightened broad tokens keep working staples and stop false matches", () => {
  assert.equal(core.assignAisle("tea-spoonful"), "other");
  assert.equal(core.assignAisle("tea-spoonful of sugar"), "breakfast");
  assert.equal(core.assignAisle("1 tea-spoonful"), "other");
  assert.equal(core.assignAisle("porridge oats"), "hotdrinks");
  assert.equal(core.assignAisle("oats"), "hotdrinks");
  assert.equal(core.assignAisle("sparkling water"), "drinks");
  assert.equal(core.assignAisle("coconut water"), "drinks");
  assert.equal(core.assignAisle("apple juice"), "drinks");
  assert.equal(core.assignAisle("butternut squash"), "fruit");
  assert.equal(core.assignAisle("coconut milk"), "cupboard");
  assert.equal(core.assignAisle("black pepper"), "cupboard");
  assert.equal(core.assignAisle("peppers"), "fruit");
  assert.equal(core.assignAisle("red pepper"), "fruit");
  assert.equal(core.assignAisle("fresh herbs"), "fruit");
  assert.equal(core.assignAisle("mixed vegetables"), "fruit");
  assert.equal(core.assignAisle("vegetable oil"), "cupboard");

  assert.equal(core.assignAisle("peanut butter"), "breakfast");
  assert.equal(core.assignAisle("chicken stock"), "cupboard");
  assert.equal(core.assignAisle("gravy"), "cupboard");
  assert.equal(core.assignAisle("fish sauce"), "cupboard");
  assert.equal(core.assignAisle("garlic bread"), "bakery");
  assert.equal(core.assignAisle("chicken nuggets"), "frozen");
  assert.equal(core.assignAisle("frozen peas"), "frozen");
  assert.equal(core.assignAisle("tinned tomatoes"), "cupboard");
  assert.equal(core.assignAisle("crisps"), "treats");
  assert.equal(core.assignAisle("biscuits"), "treats");
  assert.equal(core.assignAisle("chocolate"), "treats");
});

test("missing UK staples and brand names map to the expected aisles", () => {
  assert.equal(core.assignAisle("tofu"), "chilled");
  assert.equal(core.assignAisle("paneer"), "dairy");
  assert.equal(core.assignAisle("tzatziki"), "chilled");
  assert.equal(core.assignAisle("suet"), "breakfast");
  assert.equal(core.assignAisle("fajita seasoning"), "cupboard");
  assert.equal(core.assignAisle("filo pastry"), "chilled");
  assert.equal(core.assignAisle("sourdough"), "bakery");
  assert.equal(core.assignAisle("quinoa"), "cupboard");
  assert.equal(core.assignAisle("gnocchi"), "cupboard");
  assert.equal(core.assignAisle("fresh gnocchi"), "chilled");
  assert.equal(core.assignAisle("shrimp"), "meat");
  assert.equal(core.assignAisle("sage"), "fruit");
  assert.equal(core.assignAisle("dried sage"), "cupboard");
  assert.equal(core.assignAisle("salami"), "chilled");
  assert.equal(core.assignAisle("pepperoni"), "chilled");
  assert.equal(core.assignAisle("digestives"), "treats");
  assert.equal(core.assignAisle("warburtons"), "bakery");
  assert.equal(core.assignAisle("fairy"), "house");
  assert.equal(core.assignAisle("andrex"), "house");
  assert.equal(core.assignAisle("mystery item"), "other");
});

test("shoppingIngredient keeps bone-in skin-on chicken thighs instead of truncating at the comma", () => {
  const parsed = core.shoppingIngredient({
    display: "8 bone-in, skin-on chicken thighs (about 1.2kg)",
    name: "bone -in, skin-on chicken thighs (about 1.2kg)",
  });
  assert.match(parsed.name, /chicken thighs/i);
  assert.equal(core.assignAisle(parsed.name), "meat");
  assert.notEqual(parsed.name.toLowerCase(), "bone-in");

  const fromName = core.shoppingIngredient({ name: "bone -in, skin-on chicken thighs" });
  assert.match(fromName.name, /chicken thighs/i);
  assert.equal(core.assignAisle(fromName.name), "meat");

  const garlic = core.shoppingIngredient({ display: "4 garlic cloves, crushed", name: "garlic cloves, crushed" });
  assert.equal(garlic.name, "garlic cloves");
  assert.equal(core.assignAisle(garlic.name), "fruit");

  const lemon = core.shoppingIngredient({ display: "1 lemon, zest and juice", name: "lemon, zest and juice" });
  assert.equal(lemon.name, "lemon");
});

test("Christmas template and bacon pairing use the corrected static aisles", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  assert.match(cjs, /chilled:\[\{name:"Cheesecake",qty:2\}\]/);
  assert.match(cjs, /breakfast:\[\{name:"Honey",qty:1,note:"For the ham glaze"\}\]/);
  assert.match(cjs, /alcohol:\[\{name:"Spiced rum",qty:1\}\]/);
  assert.doesNotMatch(cjs, /dairy:\[\{name:"Butter",qty:1\},\{name:"Cheesecake",qty:2\}\]/);
  assert.doesNotMatch(cjs, /drinks:\[\{name:"Pineapple juice \(cartons\)",qty:2\},\{name:"Spiced rum",qty:1\}\]/);
  assert.match(cjs, /\[\/bacon\/,"Eggs:breakfast\|Bread:bakery\|Brown sauce:cupboard"\]/);
  assert.equal(core.assignAisle("Cheesecake"), "chilled");
  assert.equal(core.assignAisle("Honey"), "breakfast");
  assert.equal(core.assignAisle("Spiced rum"), "alcohol");
  assert.equal(core.assignAisle("Eggs"), "breakfast");
});
