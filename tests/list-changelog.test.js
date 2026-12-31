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

