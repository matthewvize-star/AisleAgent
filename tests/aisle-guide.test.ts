import assert from 'node:assert/strict';
import test from 'node:test';
import { almostDone, groupItems, praise, reminder } from '../src/shopping/aisleGuide';

const item = (name: string, aisleId: number | null, quantity = 1, checked = false, unit = 'each') => ({ name, aisleId, quantity, checked, unit });

test('uses store walk order and saved aisle IDs, retaining empty aisles and unassigned last', () => {
  const aisles = [{ id: 8, label: 'Frozen', walkOrder: 3 }, { id: 4, label: 'Produce', walkOrder: 1 }, { id: 5, label: 'Custom', walkOrder: 1 }];
  const groups = groupItems([item('milk', 8), item('ice cream', 4), item('other', null), item('stale', 99)], aisles);
  assert.deepEqual(groups.map((group) => group.label), ['Produce', 'Custom', 'Frozen', 'Unassigned']);
  assert.deepEqual(groups.map((group) => group.items.map((entry) => entry.name)), [['ice cream'], [], ['milk'], ['other', 'stale']]);
  assert.deepEqual(aisles.map((aisle) => aisle.id), [8, 4, 5]);
  assert.deepEqual(groupItems([item('orphan', 4)], []).map((group) => group.label), ['Unassigned']);
  assert.deepEqual(groupItems([], []), []);
});

test('random reminders include every missing quantity and unit', () => {
  const missing = [item('milk', 1, 2, false, 'litres'), item('eggs', 1), item('bread', 1, 3), item('rice', 1)];
  assert.match(reminder(missing, () => 0), /^Hold on.*milk ×2 litres, eggs ×1, bread ×3, rice ×1/);
  assert.match(reminder(missing, () => 0.99), /^Not yet/);
  assert.match(reminder([], () => 0), /complete/);
  assert.match(almostDone(missing.slice(0, 2)), /milk ×2 litres, eggs ×1/);
  assert.notEqual(praise(() => 0), praise(() => 0.99));
});
