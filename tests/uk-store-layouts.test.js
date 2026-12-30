const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");
const DATASET_PATH = path.join(root, "data/uk-supermarket-aisles.json");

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

const SUPPORTED_STORES = ["tesco", "sainsburys", "asda", "morrisons", "aldi", "lidl", "waitrose", "marks-and-spencer", "coop", "iceland", "supervalu", "centra"];
const TEMPLATE_IDS = AISLE_TEMPLATE.map((a) => a.id);
const TEMPLATE_TITLES = new Map(AISLE_TEMPLATE.map((a) => [a.id, a.title]));

const STORE_DATASET_NAMES = {
  tesco: "Tesco",
  sainsburys: "Sainsbury's",
  asda: "Asda",
  morrisons: "Morrisons",
  aldi: "Aldi (UK)",
  lidl: "Lidl (UK)",
  waitrose: "Waitrose",
  "marks-and-spencer": "M&S Food",
  coop: "Co-op",
  iceland: "Iceland",
};

const EXCLUDED_ROUTE_NAMES = new Set([
  "Halloween",
  "Christmas",
  "The Best Night In",
  "Marketplace",
  "Parties & Seasonal",
  "New",
  "Events, Inspiration & Ways To Save",
  "Specially Selected",
  "Groceries",
  "Best Of Scotland",
  "Best Of Wales",
  "Organic Shop",
  "Shop by Occasion",
  "Bulk & Bigger Packs",
  "First For Welfare",
  "Waitrose Brands",
  "BrandsNew",
  "Stock Up",
  "New Year's Eve",
  "New Years Eve",
  "New & Trending",
  "Deals",
  "Best of British",
  "M&S New In",
  "M&S Viral",
  "M&S Party Food",
  "M&S Clothing",
  "Loved by Customers",
  "Fresh",
  "Easter",
  "Summer",
  "Back to School",
  "Fresh Food",
  "Fresh Foods",
  "Fresh & Chilled",
  "Chilled Food",
  "Dairy, eggs & chilled",
  "Tea, Coffee & Soft Drinks",
  "Dietary & world foods",
  "Dietary & Lifestyle",
  "Dietary & Lifestyle Foods",
  "World Food",
  "World Foods",
  "Food To Order",
  "Meat-Free",
  "Fish & Seafood",
  "Charcuterie",
  "Cheese, Dairy & Eggs",
  "Cereals & Spreads",
  "Coffee, Tea & Cocoa",
  "Ready meals",
]);

const FOOD_AISLE_IDS = new Set([
  "fruit", "meat", "dairy", "chilled", "bakery", "cupboard",
  "breakfast", "hotdrinks", "treats", "drinks", "alcohol", "frozen",
]);

function aisleName(entry) {
  return typeof entry === "string" ? entry : entry && entry.name;
}

function verifiedNamesForStore(dataset, storeId) {
  const row = dataset.supermarkets.find((s) => s.supermarket === STORE_DATASET_NAMES[storeId]);
  assert.ok(row, `dataset missing ${STORE_DATASET_NAMES[storeId]}`);
  const names = new Set((row.aisles || []).map(aisleName).filter(Boolean));
  for (const name of row.alternate_menu?.names || []) names.add(name);
  return names;
}

test("verified UK supermarket dataset lives in data/ and stays out of the web bundle", () => {
  assert.equal(fs.existsSync(DATASET_PATH), true);
  assert.equal(fs.existsSync(path.join(root, "public/uk-supermarket-aisles.json")), false);
  assert.equal(fs.existsSync(path.join(root, "public/data/uk-supermarket-aisles.json")), false);
  const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  assert.equal(dataset.supermarkets.length, 10);
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.equal(sw.includes("uk-supermarket-aisles.json"), false);
  const gradle = fs.readFileSync(path.join(root, "shopguide-android/app/build.gradle"), "utf8");
  assert.equal(gradle.includes("uk-supermarket-aisles.json"), false);
  assert.equal(gradle.includes("data/"), false);
});

test("every supported store layout keeps the 17 allocation IDs and non-empty labels", () => {
  const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  for (const sid of SUPPORTED_STORES) {
    const layout = core.getDefaultStoreAisles(sid, AISLE_TEMPLATE);
    const ids = layout.map((a) => a.id);
    assert.ok(layout.length >= 17, `${sid} should keep the 17 allocation aisles`);
    for (const id of TEMPLATE_IDS) {
      assert.ok(ids.includes(id), `${sid} must keep allocation aisle ${id}`);
    }
    const titles = layout.map((a) => a.title);
    assert.equal(new Set(ids).size, ids.length, `${sid} has duplicate aisle IDs`);
    for (const aisle of layout) {
      assert.equal(typeof aisle.title, "string");
      assert.ok(aisle.title.trim().length > 0, `${sid} ${aisle.id} has an empty label`);
      assert.equal(EXCLUDED_ROUTE_NAMES.has(aisle.title), false, `${sid} routed shoppers through ${aisle.title}`);
    }
    assert.equal(new Set(titles).size, titles.length, `${sid} collapsed distinct aisles onto one label`);

    const lastFood = Math.max(...layout.map((a, i) => (FOOD_AISLE_IDS.has(a.id) ? i : -1)));
    const firstNonFood = layout.findIndex((a) => !FOOD_AISLE_IDS.has(a.id) && a.id !== "other");
    assert.ok(firstNonFood > lastFood, `${sid} should walk non-food sections after the food aisles`);
    assert.equal(layout.at(-1).id, "other", `${sid} should keep Other last, before the tills`);

    const preset = core.STORE_DEFAULT_LAYOUTS[sid];
    if (!STORE_DATASET_NAMES[sid]) continue;
    const verified = verifiedNamesForStore(dataset, sid);
    const presetTitles = preset.titles || {};
    for (const [aisleId, title] of Object.entries(presetTitles)) {
      assert.ok(TEMPLATE_IDS.includes(aisleId), `${sid} title override used unknown aisle ${aisleId}`);
      assert.ok(verified.has(title), `${sid} ${aisleId} label "${title}" is not a verified grocery name`);
      assert.equal(layout.find((a) => a.id === aisleId).title, title);
    }
    for (const extra of preset.extras || []) {
      assert.ok(extra.id && extra.title && extra.title.trim(), `${sid} extra aisle needs an id and label`);
      assert.ok(verified.has(extra.title), `${sid} extra label "${extra.title}" is not a verified department name`);
      assert.equal(layout.find((a) => a.id === extra.id).title, extra.title);
    }
  }
});

test("broader online categories do not collapse distinct in-store grocery aisles", () => {
  const tesco = core.getDefaultStoreAisles("tesco", AISLE_TEMPLATE);
  const tescoFresh = ["fruit", "meat", "dairy", "chilled"].map((id) => tesco.find((a) => a.id === id).title);
  assert.equal(new Set(tescoFresh).size, 4);
  assert.equal(tescoFresh.includes("Fresh Food"), false);
  assert.equal(tesco.find((a) => a.id === "cupboard").title, "Food Cupboard");
  assert.notEqual(tesco.find((a) => a.id === "breakfast").title, "Food Cupboard");
  assert.notEqual(tesco.find((a) => a.id === "hotdrinks").title, "Food Cupboard");
  assert.equal(tesco.find((a) => a.id === "breakfast").title, "Jam, sugar, baking & eggs");

  const sainsburys = core.getDefaultStoreAisles("sainsburys", AISLE_TEMPLATE);
  assert.equal(sainsburys.find((a) => a.id === "fruit").title, "Fruit & vegetables");
  assert.notEqual(sainsburys.find((a) => a.id === "dairy").title, "Dairy, eggs & chilled");
  assert.notEqual(sainsburys.find((a) => a.id === "chilled").title, "Dairy, eggs & chilled");
  assert.equal(sainsburys.find((a) => a.id === "breakfast").title, "Jam, sugar, baking & eggs");

  const waitrose = core.getDefaultStoreAisles("waitrose", AISLE_TEMPLATE);
  assert.notEqual(waitrose.find((a) => a.id === "fruit").title, "Fresh & Chilled");
  assert.notEqual(waitrose.find((a) => a.id === "hotdrinks").title, waitrose.find((a) => a.id === "drinks").title);
  assert.equal(waitrose.find((a) => a.id === "alcohol").title, "Beer, Wine & Spirits");

  const asda = core.getDefaultStoreAisles("asda", AISLE_TEMPLATE);
  assert.equal(asda.find((a) => a.id === "fruit").title, "Fruit, Veg & Flowers");
  assert.notEqual(asda.find((a) => a.id === "dairy").title, "Chilled Food");
  assert.equal(asda.find((a) => a.id === "alcohol").title, "Beer, Wine & Alcoholic Spirits");
});

test("real non-food departments stay walkable and seasonal or online-only categories stay off the route", () => {
  const tesco = core.getDefaultStoreAisles("tesco", AISLE_TEMPLATE);
  for (const title of [
    "Household",
    "Health & Beauty",
    "Baby & Toddler",
    "Pets",
    "Home & Furniture",
    "Garden, DIY & Car Care",
    "Electronics & Gaming",
    "Toys & Games",
    "Clothing & Accessories",
    "Sports & Leisure",
    "Hobbies & Stationery",
    "Kiosk",
  ]) {
    assert.ok(tesco.some((a) => a.title === title), `Tesco should keep ${title}`);
  }
  for (const banned of ["Halloween", "Christmas", "The Best Night In", "Marketplace", "Parties & Seasonal"]) {
    assert.equal(tesco.some((a) => a.title === banned), false, `Tesco should drop ${banned}`);
  }

  const sainsburys = core.getDefaultStoreAisles("sainsburys", AISLE_TEMPLATE);
  assert.equal(sainsburys.find((a) => a.id === "home").title, "Home, Garden, Flowers & Toys");

  const morrisons = core.getDefaultStoreAisles("morrisons", AISLE_TEMPLATE);
  assert.equal(morrisons.find((a) => a.id === "kiosk").title, "Kiosk");
  assert.equal(morrisons.find((a) => a.id === "home").title, "Home & Garden");
  assert.equal(morrisons.some((a) => a.title === "New"), false);

  const waitrose = core.getDefaultStoreAisles("waitrose", AISLE_TEMPLATE);
  assert.equal(waitrose.find((a) => a.id === "home").title, "Home");
  assert.equal(waitrose.some((a) => /Christmas|New Year/i.test(a.title)), false);
});

test("M&S Food, Co-op and Iceland layouts keep valid aisle IDs and non-empty labels", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  for (const [sid, label] of [
    ["marks-and-spencer", "M&S Food"],
    ["coop", "Co-op"],
    ["iceland", "Iceland"],
  ]) {
    assert.ok(html.includes(`value="${sid}"`), `${label} should be in the supermarket picker`);
    assert.ok(features.includes(`id: "${sid}"`), `${label} should be a built-in store`);
    assert.ok(cjs.includes(`${sid.includes("-") ? `"${sid}"` : sid}:`), `${label} should be a known retailer`);

    const layout = core.getDefaultStoreAisles(sid, AISLE_TEMPLATE);
    const ids = layout.map((a) => a.id);
    for (const id of TEMPLATE_IDS) {
      assert.ok(ids.includes(id), `${sid} must keep allocation aisle ${id}`);
    }
    assert.equal(new Set(ids).size, ids.length, `${sid} has duplicate aisle IDs`);
    for (const aisle of layout) {
      assert.ok(String(aisle.id || "").trim(), `${sid} has an empty aisle ID`);
      assert.ok(String(aisle.title || "").trim(), `${sid} ${aisle.id} has an empty label`);
      assert.equal(EXCLUDED_ROUTE_NAMES.has(aisle.title), false, `${sid} routed shoppers through ${aisle.title}`);
    }
    const lastFood = Math.max(...layout.map((a, i) => (FOOD_AISLE_IDS.has(a.id) ? i : -1)));
    const firstNonFood = layout.findIndex((a) => !FOOD_AISLE_IDS.has(a.id) && a.id !== "other");
    assert.ok(firstNonFood > lastFood, `${sid} should walk non-food sections after the food aisles`);
  }

  const marks = core.getDefaultStoreAisles("marks-and-spencer", AISLE_TEMPLATE);
  assert.equal(marks.find((a) => a.id === "fruit").title, "Fruit & Vegetables");
  assert.equal(marks.find((a) => a.id === "treats").title, "Picky Bits");
  assert.equal(marks.find((a) => a.id === "breakfast").title, "Jam, sugar, baking & eggs");
  assert.equal(marks.some((a) => /Viral|Party Food|Clothing/i.test(a.title)), false);

  const coop = core.getDefaultStoreAisles("coop", AISLE_TEMPLATE);
  assert.equal(coop.find((a) => a.id === "fruit").title, "Fruit & veg");
  assert.equal(coop.find((a) => a.id === "house").title, "Household");
  assert.equal(coop.some((a) => a.title === "Deals" || a.title === "Best of British"), false);

  const iceland = core.getDefaultStoreAisles("iceland", AISLE_TEMPLATE);
  assert.equal(iceland.find((a) => a.id === "fruit").title, "Fruit, Veg & Salads");
  assert.equal(iceland.find((a) => a.id === "house").title, "Home & Household");
  assert.notEqual(iceland.find((a) => a.id === "meat").title, "Fresh");
  assert.equal(iceland.some((a) => /New & Trending|New Years Eve/i.test(a.title)), false);

  assert.equal(features.includes('LOYALTY_SCHEMES[activeStoreKey]'), true);
  assert.equal(features.includes("if (loyalty)"), true);
  const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
  assert.ok(server.includes('"marks-and-spencer"'));
  assert.ok(server.includes("coop:"));
  assert.ok(server.includes("iceland:"));
});

test("SuperValu and Centra layouts keep valid aisle IDs, non-empty labels, and a visible NI note", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const cjs = fs.readFileSync(path.join(root, "c.js"), "utf8");
  const server = fs.readFileSync(path.join(root, "server.js"), "utf8");

  for (const [sid, label] of [
    ["supervalu", "SuperValu"],
    ["centra", "Centra"],
  ]) {
    assert.ok(html.includes(`value="${sid}"`), `${label} should be in the supermarket picker`);
    assert.ok(html.includes(`${label} · Northern Ireland only`), `${label} picker option should show the NI note`);
    assert.ok(features.includes(`id: "${sid}"`), `${label} should be a built-in store`);
    assert.ok(cjs.includes(`${sid}:`), `${label} should be a known retailer`);
    assert.ok(server.includes(`${sid}:`), `${label} should have a price/search store key`);

    const layout = core.getDefaultStoreAisles(sid, AISLE_TEMPLATE);
    const ids = layout.map((a) => a.id);
    for (const id of TEMPLATE_IDS) {
      assert.ok(ids.includes(id), `${sid} must keep allocation aisle ${id}`);
    }
    assert.equal(new Set(ids).size, ids.length, `${sid} has duplicate aisle IDs`);
    for (const aisle of layout) {
      assert.ok(String(aisle.id || "").trim(), `${sid} has an empty aisle ID`);
      assert.ok(String(aisle.title || "").trim(), `${sid} ${aisle.id} has an empty label`);
      assert.equal(EXCLUDED_ROUTE_NAMES.has(aisle.title), false, `${sid} routed shoppers through ${aisle.title}`);
    }
    const lastFood = Math.max(...layout.map((a, i) => (FOOD_AISLE_IDS.has(a.id) ? i : -1)));
    const firstNonFood = layout.findIndex((a) => !FOOD_AISLE_IDS.has(a.id) && a.id !== "other");
    assert.ok(firstNonFood > lastFood, `${sid} should walk non-food sections after the food aisles`);
    assert.equal(layout.at(-1).id, "other");
  }

  const supervalu = core.getDefaultStoreAisles("supervalu", AISLE_TEMPLATE);
  assert.equal(supervalu.find((a) => a.id === "fruit").title, "Fresh Fruit and Veg");
  assert.equal(supervalu.find((a) => a.id === "meat").title, "Butchery");
  assert.equal(supervalu.find((a) => a.id === "alcohol").title, "Off Licence");
  assert.equal(supervalu.find((a) => a.id === "house").title, "Cleaning & Household");
  assert.equal(supervalu.find((a) => a.id === "kiosk").title, "News and Mags");
  assert.equal(supervalu.find((a) => a.id === "bakery").title, "Bakery, bread & cakes");

  const centra = core.getDefaultStoreAisles("centra", AISLE_TEMPLATE);
  assert.equal(centra[0].id, "bakery");
  assert.equal(centra.find((a) => a.id === "bakery").title, "Bakery");
  assert.equal(centra.find((a) => a.id === "chilled").title, "Deli");
  assert.equal(centra.find((a) => a.id === "alcohol").title, "Off Licence");
  assert.ok(centra.length < supervalu.length, "Centra convenience layout should be shorter than SuperValu");
  assert.equal(centra.some((a) => a.id === "kiosk"), false);

  assert.ok(features.includes('regionNote: "Northern Ireland only"'));
  assert.ok(features.includes("storePickerLabel"));
  assert.ok(features.includes("Northern Ireland only"));
  assert.equal(features.includes("supervalu:"), false);
  assert.equal(/LOYALTY_SCHEMES[\s\S]*supervalu:/.test(features), false);
  assert.equal(/LOYALTY_SCHEMES[\s\S]*centra:/.test(features), false);
  assert.equal(features.includes("if (loyalty)"), true);
});

test("custom shops keep template labels and saved store overrides still win", () => {
  const custom = core.getDefaultStoreAisles("custom-farm-shop", AISLE_TEMPLATE);
  assert.deepEqual(
    custom.map((a) => ({ id: a.id, title: a.title })),
    AISLE_TEMPLATE.map((a) => ({ id: a.id, title: a.title }))
  );

  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  assert.ok(features.includes("const saved = store.storeAisles?.[storeId];"));
  assert.ok(features.includes("if (Array.isArray(saved) && saved.length)"));
  assert.ok(features.includes("store.storeLayouts[storeId] = clean.map((a) => a.id);"));
  assert.equal(TEMPLATE_TITLES.get("fruit"), "Fruit & veg");
});

test("PR #10 allocation still lands staples in the same aisle IDs", () => {
  assert.equal(core.assignAisle("oat milk"), "dairy");
  assert.equal(core.assignAisle("tofu"), "chilled");
  assert.equal(core.assignAisle("Warburtons"), "bakery");
  assert.equal(core.assignAisle("Eggs"), "breakfast");
  assert.equal(core.assignAisle("Cheesecake"), "chilled");
  assert.equal(core.assignAisle("Fairy"), "house");
  assert.equal(core.assignAisle("Andrex"), "house");

  const validIds = new Set(TEMPLATE_IDS);
  for (const sid of SUPPORTED_STORES) {
    const layoutIds = new Set(core.getDefaultStoreAisles(sid, AISLE_TEMPLATE).map((a) => a.id));
    for (const name of ["oat milk", "tofu", "Warburtons", "Eggs", "Cheesecake", "Fairy", "Andrex"]) {
      const aisleId = core.assignAisle(name);
      assert.ok(validIds.has(aisleId), `${name} mapped to unknown aisle ${aisleId}`);
      assert.ok(layoutIds.has(aisleId), `${sid} layout is missing ${aisleId} for ${name}`);
      assert.notEqual(aisleId, "other", `${name} should not be orphaned in Other`);
    }
  }
});
