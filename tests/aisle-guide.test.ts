import assert from 'node:assert/strict';
import test from 'node:test';
import { groupItems, inferAisle, reminder } from '../src/shopping/aisleGuide';

test('groups familiar products in aisle order, keeping checked items last', () => {
  assert.equal(inferAisle('Quality Street'), 'Treats & snacks');
  assert.equal(inferAisle('frozen fish'), 'Frozen');
  assert.equal(inferAisle('unfamiliar product'), 'Unassigned');
  const groups = groupItems([
    { name: 'milk', checked: true },
    { name: 'carrots', checked: false },
    { name: 'cheese', checked: false },
    { name: 'unknown', checked: false },
  ]);
  assert.deepEqual(groups.map((group) => group.name), ['Fruit & veg', 'Dairy & chilled', 'Unassigned']);
  assert.deepEqual(groups[1].items.map((item) => item.name), ['cheese', 'milk']);
});

test('reminders name up to three missing items and summarise longer lists', () => {
  assert.match(reminder(['milk', 'eggs']), /milk, eggs/);
  assert.match(reminder(['a', 'b', 'c', 'd']), /4 items/);
  assert.match(reminder([]), /complete/);
});
