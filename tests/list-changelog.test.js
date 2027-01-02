const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ShoppingCore = require("../shopping-core.js");

const root = path.resolve(__dirname, "..");

test("diffListForChangeLog records add, remove, tick, qty-untick without duplicate, move, and rename", () => {
  const base = {
    id: "l1",
    name: "Weekly",
    sections: [
      { id: "dairy", title: "Dairy", items: [{ name: "Milk", qty: 1, unit: "each", productCode: "p1" }] },
      { id: "fruit", title: "Fruit", items: [{ name: "Apples", qty: 2, unit: "each" }] },
    ],
    done: ["dairy|Milk"],
  };
  const snap = ShoppingCore.snapshotListForChangeLog(base);
  const next = {
    id: "l1",
    name: "Sunday shop",
    sections: [
      { id: "dairy", title: "Dairy", items: [{ name: "Milk", qty: 2, unit: "each", productCode: "p1" }] },
      { id: "bakery", title: "Bakery", items: [{ name: "Apples", qty: 2, unit: "each" }, { name: "Bread", qty: 1, unit: "each" }] },
    ],
    done: [],
  };
  const diffs = ShoppingCore.diffListForChangeLog(snap, next, { actor: "Sam", now: 1000 });
  const types = diffs.map((d) => d.type);
  assert.ok(types.includes("list_renamed"));
  assert.ok(types.includes("added"));
  assert.ok(types.includes("moved"));
  assert.ok(types.includes("qty"));
  assert.equal(types.includes("unticked"), false, "Quantity increase untick should not log duplicate unticked line");
});

test("diffListForChangeLog collapses bulk changes > 8 items into one summary entry", () => {
  const prev = ShoppingCore.snapshotListForChangeLog({ id: "l1", name: "Big", sections: [], done: [] });
  const items = Array.from({ length: 10 }, (_, i) => ({ name: `Item ${i}`, qty: 1, unit: "each" }));
  const diffs = ShoppingCore.diffListForChangeLog(prev, { id: "l1", name: "Big", sections: [{ id: "other", title: "Other", items }], done: [] }, { actor: "You", now: 2000 });
  assert.equal(diffs.length, 1);
  assert.equal(diffs[0].type, "bulk");
  assert.match(diffs[0].text, /10 items/);
});

test("normalizeChangeLog and mergeChangeLogs cap, dedupe, sanitise email actors, and handle old lists", () => {
  assert.deepEqual(ShoppingCore.normalizeChangeLog(undefined), []);
  const a = [{ id: "e1", type: "added", text: "Added Milk", actor: "alex@example.com", at: 100 }];
  const b = [
    { id: "e1", type: "added", text: "Added Milk", actor: "alex@example.com", at: 100 },
    ...Array.from({ length: 110 }, (_, i) => ({ id: `x${i}`, type: "added", text: `Added ${i}`, actor: "Sam", at: 200 + i })),
  ];
  const merged = ShoppingCore.mergeChangeLogs(a, b, 100);
  assert.equal(merged.length, 100);
  assert.ok(merged[0].at >= merged[merged.length - 1].at);
  assert.equal(merged.some((e) => e.actor.includes("@")), false);
});

test("household-sync merges changeLogs and trims oldest entries when approaching MAX_DOC_BYTES", () => {
  const sync = fs.readFileSync(path.join(root, "household-sync.js"), "utf8");
  assert.ok(sync.includes("mergeChangeLogs"));
  assert.ok(sync.includes("MAX_DOC_BYTES && Array.isArray(cleanPayload.changeLog)"));
  assert.ok(sync.includes("Math.floor(cleanPayload.changeLog.length / 2)"));
});

test("shared-list change-log button uses a history clock SVG instead of the info symbol", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  const start = features.indexOf('id: "amListLogBtn"');
  assert.ok(start !== -1);
  const block = features.slice(start, start + 1100);
  assert.ok(block.includes("M3 12a9 9 0 1 0 3-6.7L3 8"));
  assert.ok(!block.includes('textContent: "ⓘ"'));
});

test("diffListForChangeLog formats qty/units cleanly without [object Object] and avoids spurious diffs on tick", () => {
  const base = {
    id: "l1",
    name: "New Year's Shop",
    sections: [
      {
        id: "cupboard",
        title: "Food Cupboard",
        items: [
          { name: "GOLDEN VEGETABLE RICE", qty: 2, unit: "each" },
          { name: "Flour", qty: 250, unit: "g" },
        ],
      },
    ],
    done: [],
  };
  const snap = ShoppingCore.snapshotListForChangeLog(base);
  assert.equal(snap.items.get("golden vegetable rice").unit, "each");
  assert.equal(snap.items.get("flour").unit, "g");

  const next = {
    ...base,
    sections: [
      {
        id: "cupboard",
        title: "Food Cupboard",
        items: [
          { name: "GOLDEN VEGETABLE RICE", qty: 1, unit: "each" },
          { name: "Flour", qty: 500, unit: "g" },
        ],
      },
    ],
    done: ["cupboard|Flour"],
  };
  const diffs = ShoppingCore.diffListForChangeLog(snap, next, { actor: "You", now: 3000 });
  assert.ok(diffs.some((d) => d.text === "Changed GOLDEN VEGETABLE RICE from 2 to 1"));
  assert.ok(diffs.some((d) => d.text === "Changed Flour from 250 g to 500 g"));
  assert.equal(diffs.some((d) => d.text.includes("[object Object]")), false);

  // Ticking an item without changing qty/unit must not produce a fake qty diff.
  const tickOnlyNext = { ...base, done: ["cupboard|GOLDEN VEGETABLE RICE"] };
  const tickDiffs = ShoppingCore.diffListForChangeLog(snap, tickOnlyNext, { actor: "You", now: 4000 });
  assert.equal(tickDiffs.some((d) => d.type === "qty"), false);

  // Legacy entries saved with [object Object] are scrubbed on normalize.
  const cleaned = ShoppingCore.normalizeChangeLog([
    { id: "old1", type: "qty", text: "Changed GOLDEN VEGETABLE RICE from 2 [object Object] to 1 [object Object]", actor: "You", at: 5000 },
  ]);
  assert.equal(cleaned[0].text, "Changed GOLDEN VEGETABLE RICE from 2 to 1");
});

test("header puts list switcher left (order:0) and change-log button right (order:1)", () => {
  const features = fs.readFileSync(path.join(root, "aislemate-features.js"), "utf8");
  assert.match(features, /#listName,\.list-switch\{[^}]*order:0!important/);
  assert.match(features, /#amListLogBtn\{[^}]*order:1!important/);
});

test("change log records ticks using the app's list item keys", () => {
  const list = { id: "l1", name: "Weekly", sections: [{ id: "dairy", items: [{ name: "Milk", qty: 1 }] }], done: [] };
  const snapshot = ShoppingCore.snapshotListForChangeLog(list);
  list.done = ["dairy::Milk"];
  const changes = ShoppingCore.diffListForChangeLog(snapshot, list, { now: 1000 });
  assert.ok(changes.some((entry) => entry.type === "ticked" && entry.text === "Ticked Milk"));
});

test("change log records note, price and unavailable-item changes", () => {
  const list = { id: "l1", sections: [{ id: "dairy", items: [{ name: "Milk", qty: 1 }] }], done: [], missing: [] };
  const snapshot = ShoppingCore.snapshotListForChangeLog(list);
  Object.assign(list.sections[0].items[0], { note: "Semi-skimmed", price: 1.5 });
  list.missing = ["dairy::Milk"];
  const changes = ShoppingCore.diffListForChangeLog(snapshot, list, { now: 1000 });
  assert.deepEqual(changes.map((entry) => entry.type), ["note", "price", "missing"]);
});

test("change log preserves quantity and note changes made while renaming an item", () => {
  const list = { id: "l1", sections: [{ id: "dairy", items: [{ name: "Milk", qty: 1, productCode: "1" }] }], done: [] };
  const snapshot = ShoppingCore.snapshotListForChangeLog(list);
  Object.assign(list.sections[0].items[0], { name: "Oat milk", qty: 2, note: "Unsweetened" });
  const changes = ShoppingCore.diffListForChangeLog(snapshot, list, { now: 1000 });
  assert.deepEqual(changes.map((entry) => entry.type), ["item_renamed", "qty", "note"]);
});

test("Add Items session tracks added and changed items, including replacement lists", () => {
  const list = {
    id: "l1",
    sections: [{ id: "dairy", items: [{ name: "Milk", qty: 1, unit: "each" }, { name: "Cheese", qty: 1 }] }],
    done: [],
  };
  const session = ShoppingCore.createAddItemsSession(list);
  assert.deepEqual(session.sync(list), []);
  list.sections[0].items.push({ name: "Eggs", qty: 1 });
  assert.deepEqual(session.sync(list).map(({ item }) => item.name), ["Eggs"]);
  list.sections[0].items[0].qty = 2;
  assert.deepEqual(session.sync(list).map(({ item }) => item.name), ["Milk", "Eggs"]);
  const replacement = JSON.parse(JSON.stringify(list));
  replacement.sections[0].items[0].qty = 3;
  const rows = session.sync(replacement);
  assert.equal(rows[0].item, replacement.sections[0].items[0]);
  assert.equal(rows[0].item.qty, 3);
  replacement.sections[0].items.splice(2, 1);
  assert.deepEqual(session.sync(replacement).map(({ item }) => item.name), ["Milk"]);
  assert.deepEqual(ShoppingCore.createAddItemsSession(replacement).sync(replacement), []);
  assert.throws(() => session.sync({ ...replacement, id: "l2" }), /another list/);
});

test("Add Items session tracks ticks and notes without treating reordered object fields as changes", () => {
  const list = { id: "l1", sections: [{ id: "dairy", items: [{ name: "Milk", qty: 1, unit: "each" }] }], done: [] };
  const session = ShoppingCore.createAddItemsSession(list);
  const reordered = { id: "l1", done: [], sections: [{ id: "dairy", items: [{ unit: "each", qty: 1, name: "Milk" }] }] };
  assert.deepEqual(session.sync(reordered), []);
  reordered.sections[0].items[0].canonicalMigrationStatus = "mapped";
  reordered.sections[0].items[0].sources = [{ type: "manual", qty: 1 }];
  assert.deepEqual(session.sync(reordered), [], "internal metadata changes do not count as item edits");
  reordered.done = ["dairy::Milk"];
  assert.equal(session.sync(reordered)[0].item.name, "Milk");
  const nextSession = ShoppingCore.createAddItemsSession(reordered);
  reordered.sections[0].items[0].note = "Semi-skimmed";
  assert.equal(nextSession.sync(reordered)[0].item.note, "Semi-skimmed");
  const missingSession = ShoppingCore.createAddItemsSession(reordered);
  reordered.missing = ["dairy::Milk"];
  assert.equal(missingSession.sync(reordered)[0].item.name, "Milk");
});
