const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Core = require("../shopping-core.js");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

function listWith(qty, unit = "each", done = ["dairy::Milk"]) {
  return {
    id: "l1",
    done: [...done],
    _done: new Set(done),
    sections: [{ id: "dairy", items: [{ name: "Milk", qty, unit }] }],
  };
}

test("qty increase unticks, decrease/unchanged preserves tick", () => {
  const up = listWith(1);
  assert.equal(Core.untickIfQtyIncreased(up, "dairy", "Milk", 1, "each", 2, "each"), true);
  assert.deepEqual(up.done, []);
  assert.equal(up._done.size, 0);

  const down = listWith(2);
  assert.equal(Core.untickIfQtyIncreased(down, "dairy", "Milk", 2, "each", 1, "each"), false);
  assert.deepEqual(down.done, ["dairy::Milk"]);

  const same = listWith(2);
  assert.equal(Core.untickIfQtyIncreased(same, "dairy", "Milk", 2, "each", 2, "each"), false);
  assert.deepEqual(same.done, ["dairy::Milk"]);
});

test("unit switch alone does not untick, real increase in base units does", () => {
  assert.equal(Core.qtyIncreased(500, "g", 0.5, "kg"), false);
  assert.equal(Core.qtyIncreased(500, "g", 1, "kg"), true);
  assert.equal(Core.qtyIncreased(1, "each", 1, "pack"), false);
});

test("remote qty increase on ticked item unticks even if sender left it ticked", () => {
  const prev = listWith(1);
  const next = listWith(2); // other person changed to two, still ticked in payload
  assert.deepEqual(Core.reconcileQtyIncreaseUnticks(prev, next), ["Milk"]);
  assert.deepEqual(next.done, []);
});

test("remote decrease or unchanged qty keeps tick", () => {
  assert.deepEqual(Core.reconcileQtyIncreaseUnticks(listWith(2), listWith(1)), []);
  const next = listWith(1);
  assert.deepEqual(Core.reconcileQtyIncreaseUnticks(listWith(1), next), []);
  assert.deepEqual(next.done, ["dairy::Milk"]);
});

test("remote increase on unticked item stays unticked, no false untick report", () => {
  const next = listWith(2, "each", []);
  assert.deepEqual(Core.reconcileQtyIncreaseUnticks(listWith(1, "each", []), next), []);
  assert.deepEqual(next.done, []);
});

test("local and remote paths are wired", () => {
  assert.match(read("household-sync.js"), /reconcileQtyIncreaseUnticks\(prevList, nextList\)/);
  assert.match(read("household-sync.js"), /needsCorrectionPush/);
  assert.match(read("aislemate-features.js"), /untickIfQtyIncreased/);
  assert.match(read("c.js"), /untickIfQtyIncreased/);
});
