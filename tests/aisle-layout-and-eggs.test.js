const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

const EXPECTED_TESCO_ORDER = [
  "cupboard",
  "breakfast",
  "chilled",
  "fruit",
  "meat",
  "dairy",
  "hotdrinks",
  "bakery",
  "treats",
  "drinks",
  "alcohol",
  "frozen",
  "health",
  "baby",
  "pets",
  "house",
  "home",
  "garden",
  "electronics",
  "toys",
  "clothing",
  "sports",
  "hobbies",
  "kiosk",
  "other",
];

const AISLE_TEMPLATE = [
  { id: "health", title: "Health & beauty", tip: "Toiletries and medicines." },
  { id: "baby", title: "Baby & toddler", tip: "Nappies, wipes and baby food." },
  { id: "cupboard", title: "World foods, tins & pasta", tip: "World foods, tins, rice and sauces." },
  { id: "breakfast", title: "Jam, sugar, baking & eggs", tip: "Jam, spreads, sugar, flour and eggs." },
  { id: "fruit", title: "Fruit & veg", tip: "Fresh fruit, veg & salad." },
  { id: "meat", title: "Meat & fish", tip: "Fresh and chilled counters." },
  { id: "dairy", title: "Cheese, milk & dairy", tip: "Chilled cabinets." },
  { id: "chilled", title: "Deli, ready meals & pizza", tip: "Dips, coleslaw, ready meals and desserts." },
  { id: "bakery", title: "Bakery, bread & cakes", tip: "Back wall, bread and cake aisles." },
  { id: "hotdrinks", title: "Cereal, tea & coffee", tip: "Next to the chocolate aisle." },
  { id: "treats", title: "Crisps, biscuits & chocolate", tip: "Snacks and sweets." },
  { id: "alcohol", title: "Beer, wine & spirits", tip: "ID may be needed." },
  { id: "drinks", title: "Soft drinks & juice", tip: "Fizzy drinks, squash, water and juice." },
  { id: "frozen", title: "Frozen", tip: "Last stop so nothing thaws." },
  { id: "house", title: "Household", tip: "Cleaning, laundry, foil and toilet roll." },
  { id: "pets", title: "Pets", tip: "Pet food and litter." },
  { id: "other", title: "Other", tip: "Products that need an aisle correction." },
];

test("Tesco default aisle layout walks food first, then non-food departments", () => {
  const layout = ShoppingCore.getDefaultStoreAisles("tesco", AISLE_TEMPLATE);
  assert.deepEqual(
    layout.map((a) => a.id),
    EXPECTED_TESCO_ORDER
  );
  assert.equal(layout.find((a) => a.id === "dairy").title, "Cheese, milk & dairy");
  assert.equal(layout.find((a) => a.id === "breakfast").title, "Jam, sugar, baking & eggs");
  assert.equal(layout.find((a) => a.id === "cupboard").title, "Food Cupboard");
  assert.equal(layout.find((a) => a.id === "fruit").title, "Fruit & veg");
  assert.notEqual(layout.find((a) => a.id === "fruit").title, "Fresh Food");
  assert.equal(layout.find((a) => a.id === "home").title, "Home & Furniture");
  assert.equal(layout.find((a) => a.id === "kiosk").title, "Kiosk");
  assert.ok(layout.findIndex((a) => a.id === "frozen") < layout.findIndex((a) => a.id === "health"));
  assert.equal(layout.at(-1).id, "other");
  assert.ok(!layout.some((a) => /Halloween|Christmas|Marketplace|Best Night In/i.test(a.title)));
  assert.ok(!/between jam and meat/i.test(layout.find((a) => a.id === "fruit").tip));
});

test("UK eggs go in ambient baking (breakfast) while compound items stay accurately sorted", () => {
  // Eggs belong in UK unrefrigerated baking aisle (breakfast), not chilled dairy or meat
  assert.equal(ShoppingCore.assignAisle("Eggs"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("6 Free range eggs"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Baking eggs"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Free range baking eggs"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Eggs for baking"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Egg (baking)"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Duck eggs"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Egg whites"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Egg yolks"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Plain product", ["en:dairy", "en:eggs"]), "breakfast");

  // Eggs shelf spot is ambient baking bay, never Chiller Bay
  const eggSpot = ShoppingCore.estimateItemShelfSpot("Eggs", "breakfast", "tesco", {});
  assert.notEqual(eggSpot.bayLabel, "Chiller Bay");
  assert.equal(eggSpot.bayLabel, "Baking Bay");

  // Chilled dairy still stays in Cheese, milk & dairy
  assert.equal(ShoppingCore.assignAisle("Whole baking Camembert"), "dairy");
  assert.equal(ShoppingCore.assignAisle("Cheese spread"), "dairy");
  assert.equal(ShoppingCore.assignAisle("Milk"), "dairy");
  assert.equal(ShoppingCore.assignAisle("Plain product", ["en:dairy-products"]), "dairy");

  // Non-baking egg exceptions
  assert.equal(ShoppingCore.assignAisle("Chocolate eggs"), "treats");
  assert.equal(ShoppingCore.assignAisle("Easter eggs"), "treats");
  assert.equal(ShoppingCore.assignAisle("Scotch eggs"), "chilled");
  assert.equal(ShoppingCore.assignAisle("Egg noodles"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Egg fried rice"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Eggplant"), "fruit");

  // Produce not hijacked by baking / sweet / squash / crisp / sugar
  assert.equal(ShoppingCore.assignAisle("Baking potatoes"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Sweet potatoes"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Sweet peppers"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Sugar snap peas"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Butternut squash"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Crisp iceberg lettuce"), "fruit");

  // Cupboard / bakery / meat / chilled / house / breakfast / category fallback checks
  assert.equal(ShoppingCore.assignAisle("Sweet paprika"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Sweet chilli sauce"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Honey mustard"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Tinned tuna in spring water"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Flour tortillas"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Jam doughnuts"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Honey roast ham"), "meat");
  assert.equal(ShoppingCore.assignAisle("Meatballs"), "meat");
  assert.equal(ShoppingCore.assignAisle("Frozen meatballs"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Chilli con carne"), "chilled");
  assert.equal(ShoppingCore.assignAisle("Baking paper"), "house");
  assert.equal(ShoppingCore.assignAisle("Lemon curd"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Nutella"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Cake mix"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Baking powder"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Plain flour"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Caster sugar"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Mystery product", ["en:hot-beverages"]), "hotdrinks");
  assert.equal(ShoppingCore.assignAisle("Mystery product", ["en:sodas"]), "drinks");
  assert.equal(ShoppingCore.assignAisle("Mystery product", ["en:crisps"]), "treats");
  assert.equal(ShoppingCore.assignAisle("Mystery product", ["en:sandwiches"]), "chilled");
});

test("AISLE_VERSION bumped to 6, template puts Eggs in baking, and titles match UK layout", () => {
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  assert.match(cjs, /const AISLE_VERSION=6;/);
  assert.ok(cjs.includes('title:"Jam, sugar, baking & eggs"'));
  assert.ok(cjs.includes('title:"Cheese, milk & dairy"'));
  assert.ok(cjs.includes('breakfast:[{name:"Eggs",qty:6}]'));
  assert.ok(cjs.includes("item.aisleVerified&&sections.some(a=>a.id===section.id)"));
});

test("added products dispatch accurately (potato wedges, frozen, canned, bakery, treats, dried fruit)", () => {
  // Frozen potato & prepared items (with and without OFF tags)
  assert.equal(ShoppingCore.assignAisle("Potato wedges"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Potato wedges", ["en:frozen-foods"]), "frozen");
  assert.equal(ShoppingCore.assignAisle("McCain Potato Wedges", "Frozen foods, Potato wedges"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Birds Eye Potato Waffles"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Potato smiles"), "frozen");
  assert.equal(ShoppingCore.assignAisle("French fries"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Sweet potato fries"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Curly fries"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Skin on fries"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Crinkle cut chips"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Onion rings"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Potato croquettes"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Chicken nuggets"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Chicken dippers"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Chicken goujons"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Chicken kiev"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Scampi"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Fishcakes"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Fish cakes"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Prawn toast"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Spring rolls"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Samosas"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Mozzarella sticks"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Garlic dough balls"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Sorbet"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Gelato"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Frozen yoghurt"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Frozen pizza", ["en:vegetables"]), "frozen");
  assert.equal(ShoppingCore.estimateItemShelfSpot("Potato wedges", "frozen", "tesco", {}).bayLabel, "Freezer Door");

  // Authoritative OFF storage-state categories beat generic ingredient words
  assert.equal(ShoppingCore.assignAisle("Birds Eye Garden Peas", ["en:frozen-foods", "en:frozen-vegetables"]), "frozen");
  assert.equal(ShoppingCore.assignAisle("Broccoli florets", ["en:frozen-foods"]), "frozen");
  assert.equal(ShoppingCore.assignAisle("Del Monte Peach Slices", ["en:canned-foods"]), "cupboard");
  assert.equal(ShoppingCore.assignAisle("John West Tuna Chunks", ["en:canned-tunas"]), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Strawberry jam", ["en:jams"]), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Apple juice", ["en:fruit-juices"]), "drinks");
  assert.equal(ShoppingCore.assignAisle("Cheese & onion crisps", ["en:crisps"]), "treats");
  assert.equal(ShoppingCore.assignAisle("Cornflakes", ["en:breakfast-cereals"]), "hotdrinks");

  // Bakery, chilled, treats, and dried fruit exceptions
  assert.equal(ShoppingCore.assignAisle("Carrot cake"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Banana bread"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Apple pie"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Cherry pie"), "bakery");
  assert.equal(ShoppingCore.assignAisle("Apple crumble"), "chilled");
  assert.equal(ShoppingCore.assignAisle("Potato salad"), "chilled");
  assert.equal(ShoppingCore.assignAisle("Banana chips"), "treats");
  assert.equal(ShoppingCore.assignAisle("Apple crisps"), "treats");
  assert.equal(ShoppingCore.assignAisle("Crinkle cut crisps"), "treats");
  assert.equal(ShoppingCore.assignAisle("Chocolate chips"), "breakfast");
  assert.equal(ShoppingCore.assignAisle("Dried mango"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Dried apricots"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Dried cranberries"), "cupboard");

  // Fresh produce, dairy & meat stay accurate (no over-matching on wedges/potato/chicken)
  assert.equal(ShoppingCore.assignAisle("Potatoes"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Sweet potatoes"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Baking potatoes"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Lemon wedges"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Lime wedges"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Lemon, cut into wedges"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Red onion, cut into wedges"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Cheese wedges"), "dairy");
  assert.equal(ShoppingCore.assignAisle("Prepared garlic sauce (check for eggs and milk)"), "cupboard");
  assert.equal(ShoppingCore.assignAisle("Wedges"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Spicy wedges"), "frozen");
  assert.equal(ShoppingCore.assignAisle("Green beans"), "fruit");
  assert.equal(ShoppingCore.assignAisle("Chicken breast"), "meat");
  assert.equal(ShoppingCore.assignAisle("Onions"), "fruit");
});

test("Shop map drawer supports hold-and-drag reorder with confirmation and preserves hidden store aisles", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  assert.ok(features.includes("am-map-step-row"));
  assert.ok(features.includes("attachAisleDragHandlers(stepsWrap, sid, listToRender"));
  assert.ok(features.includes("longPressRow: true"));
  assert.ok(features.includes("Save new ${sName} order?"));
  assert.ok(features.includes("Save for ${sName}"));
  assert.ok(features.includes("applyAislesChange(sid, nextAll)"));
  assert.ok(features.includes("Hold and drag an aisle to reorder"));

  // Reordering active aisles shown on the map preserves all hidden aisles in the full store layout
  const fullTesco = ShoppingCore.getDefaultStoreAisles("tesco", AISLE_TEMPLATE);
  const movedUp = ShoppingCore.reorderAisles(
    fullTesco,
    fullTesco.findIndex((a) => a.id === "breakfast"),
    fullTesco.findIndex((a) => a.id === "cupboard")
  );
  assert.equal(movedUp.length, fullTesco.length);
  assert.ok(movedUp.findIndex((a) => a.id === "breakfast") < movedUp.findIndex((a) => a.id === "cupboard"));
  assert.equal(movedUp.findIndex((a) => a.id === "home"), fullTesco.findIndex((a) => a.id === "home"));
  assert.equal(movedUp.findIndex((a) => a.id === "kiosk"), fullTesco.findIndex((a) => a.id === "kiosk"));

  const movedDown = ShoppingCore.reorderAisles(
    fullTesco,
    fullTesco.findIndex((a) => a.id === "breakfast"),
    fullTesco.findIndex((a) => a.id === "meat")
  );
  assert.equal(movedDown.length, fullTesco.length);
  assert.ok(movedDown.findIndex((a) => a.id === "breakfast") > movedDown.findIndex((a) => a.id === "meat"));
  assert.ok(movedDown.findIndex((a) => a.id === "breakfast") < movedDown.findIndex((a) => a.id === "dairy"));
});


