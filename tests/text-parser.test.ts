import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTextImportDraft, createTextImportPreview, editTextImportRow, parseShoppingText } from '../src/text';

test('parses Christmas aisle headings, amounts, units, comma names and original line numbers', () => {
  const input = [
    'Fruit & veg:',
    '2 potatoes, 500g carrots',
    'Meat & fish:',
    'a dozen sausages',
    'Food cupboard:',
    'Stuffing, big',
    'Frozen:',
    '2x Yorkshire puds',
  ].join('\n');

  const result = parseShoppingText(input);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.items.map(({ lineNumber, name, quantity, unit, aisleHint }) => ({
    lineNumber, name, quantity, unit, aisleHint,
  })), [
    { lineNumber: 2, name: 'potatoes', quantity: 2, unit: 'each', aisleHint: 'Fruit & veg' },
    { lineNumber: 2, name: 'carrots', quantity: 500, unit: 'g', aisleHint: 'Fruit & veg' },
    { lineNumber: 4, name: 'sausages', quantity: 12, unit: 'each', aisleHint: 'Meat & fish' },
    { lineNumber: 6, name: 'Stuffing, big', quantity: 1, unit: 'each', aisleHint: 'Food cupboard' },
    { lineNumber: 8, name: 'Yorkshire puds', quantity: 2, unit: 'each', aisleHint: 'Frozen' },
  ]);
});

test('supports quantity formats and normalizes common units', () => {
  const result = parseShoppingText('2x tins tomatoes\n3 eggs\n1/2 kg flour\n2 x 250ml cream\n4 tbsp oil\nmilk x2\nrice 2x\nx2 apples\n1 can tomatoes');
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.items.map(({ name, quantity, unit }) => ({ name, quantity, unit })), [
    { name: 'tomatoes', quantity: 2, unit: 'tin' },
    { name: 'eggs', quantity: 3, unit: 'each' },
    { name: 'flour', quantity: 500, unit: 'g' },
    { name: 'cream', quantity: 500, unit: 'ml' },
    { name: 'oil', quantity: 60, unit: 'ml' },
    { name: 'milk', quantity: 2, unit: 'each' },
    { name: 'rice', quantity: 2, unit: 'each' },
    { name: 'apples', quantity: 2, unit: 'each' },
    { name: 'tomatoes', quantity: 1, unit: 'can' },
  ]);
});

test('splits plain comma lists without splitting known comma-in-name qualifiers', () => {
  const result = parseShoppingText('Milk, eggs, bread\nStuffing, big');
  assert.deepEqual(result.items.map((item) => item.name), ['Milk', 'eggs', 'bread', 'Stuffing, big']);
});

test('parses the brief example, using imperial UK pints and base mass/volume units', () => {
  const parsed = parseShoppingText('turkey 5kg, 2 pints milk, eggs x12, Quality Street');
  assert.deepEqual(parsed.issues, []);
  assert.deepEqual(parsed.items.map(({ name, quantity, unit }) => ({ name, quantity, unit })), [
    { name: 'turkey', quantity: 5000, unit: 'g' },
    { name: 'milk', quantity: 1136.5225, unit: 'ml' },
    { name: 'eggs', quantity: 12, unit: 'each' },
    { name: 'Quality Street', quantity: 1, unit: 'each' },
  ]);
  assert.deepEqual(parseShoppingText('milk 1/2 pint\n0kg turkey').items.map(({ quantity, unit }) => ({ quantity, unit })),
    [{ quantity: 284.130625, unit: 'ml' }]);
  assert.equal(parseShoppingText('turkey 0kg').issues.length, 1);
});

test('keeps malformed rows visible as parse issues instead of dropping them', () => {
  const result = parseShoppingText('0 apples\n2\n- milk');
  assert.deepEqual(result.items.map(({ name, lineNumber }) => ({ name, lineNumber })), [
    { name: 'milk', lineNumber: 3 },
  ]);
  assert.deepEqual(result.issues.map(({ lineNumber, rawText }) => ({ lineNumber, rawText })), [
    { lineNumber: 1, rawText: '0 apples' },
    { lineNumber: 2, rawText: '2' },
  ]);
});

test('preview retains unmatched rows, suggests store products and flags only current-list duplicates', () => {
  const products = [
    { id: 1, name: 'Potato' },
    { id: 2, name: 'Carrot' },
  ];
  const preview = createTextImportPreview(
    '2 potatoes\nMoon cheese',
    products,
    [{ id: 'existing', name: 'potatoes' }],
  );
  assert.equal(preview.rows.length, 2);
  assert.equal(preview.rows[0].status, 'matched');
  assert.equal(preview.rows[0].match?.product.id, 1);
  assert.equal(preview.rows[0].duplicateOfExisting?.id, 'existing');
  assert.equal(preview.rows[1].status, 'unmatched');
  assert.equal(preview.rows[1].match, null);
});

test('edits update the preview row and rerun matching and validation', () => {
  const products = [{ id: 'p1', name: 'Pineapple juice' }];
  const preview = createTextImportPreview('juice', products);
  const edited = editTextImportRow(preview, preview.rows[0].id, {
    name: 'Pineapple juice',
    quantity: 2,
    unit: 'pack',
  }, products);
  assert.equal(edited.rows[0].name, 'Pineapple juice');
  assert.equal(edited.rows[0].quantity, 2);
  assert.equal(edited.rows[0].unit, 'pack');
  assert.equal(edited.rows[0].status, 'matched');

  const invalid = editTextImportRow(edited, edited.rows[0].id, { quantity: 0 }, products);
  assert.equal(invalid.rows[0].status, 'invalid');
  assert.equal(invalid.rows[0].validationError, 'Quantity must be a positive number.');
});

test('draft merges only matching target/import names and compatible units without mutation', () => {
  const products = [{ id: 1, name: 'Milk' }, { id: 2, name: 'Eggs' }];
  const target = [
    { id: 'existing', name: 'Milk', quantity: 1, unit: 'l', note: 'keep' },
    { id: 'eggs', name: 'Eggs', quantity: 1, unit: 'pack' },
  ];
  const otherList = [{ id: 'other', name: 'Milk', quantity: 8, unit: 'l' }];
  const preview = createTextImportPreview('500ml milk\n1 litre milk\n2 eggs\n3 eggs', products, target);
  const result = buildTextImportDraft(preview, target);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.items, [
    { id: 'existing', name: 'Milk', quantity: 2500, unit: 'ml', note: 'keep' },
    { id: 'eggs', name: 'Eggs', quantity: 1, unit: 'pack' },
    { name: 'eggs', quantity: 5, unit: 'each', productId: 2, aisleId: null },
  ]);
  assert.equal(target[0].quantity, 1);
  assert.equal(target[0].unit, 'l');
  assert.equal(otherList[0].quantity, 8);
});

test('draft rejects unresolved issues, unmatched items, and invalid edited units', () => {
  const products = [{ id: 1, name: 'Milk' }];
  const preview = createTextImportPreview('0 eggs\nUnknown product\nMilk', products);
  assert.equal(buildTextImportDraft(preview, []).ok, false);
  const milk = preview.rows.find((row) => row.name === 'Milk')!;
  const invalid = editTextImportRow({ rows: [milk], issues: [] }, milk.id, { unit: ' ' }, products);
  assert.equal(buildTextImportDraft(invalid, []).ok, false);
  const resolved = editTextImportRow({ rows: [milk], issues: [] }, milk.id, { unit: 'pints' }, products);
  const result = buildTextImportDraft(resolved, []);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.items[0].quantity, 568.26125);
});

test('unmatched items require explicit manual confirmation, preserved by refresh but cleared by name changes', () => {
  const products = [{ id: 1, name: 'Milk' }];
  const aisles = [{ id: 7, label: 'Bakery' }];
  let preview = createTextImportPreview('Custom loaf', products, [], aisles);
  const id = preview.rows[0].id;
  assert.equal(buildTextImportDraft(preview, []).ok, false);
  preview = editTextImportRow(preview, id, { manualConfirmed: true, selectedAisleId: 7 }, products, [], aisles);
  preview = editTextImportRow(preview, id, {}, products, [], aisles);
  assert.equal(preview.rows[0].manualConfirmed, true);
  const result = buildTextImportDraft(preview, []);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.items, [
    { name: 'Custom loaf', quantity: 1, unit: 'each', productId: null, aisleId: 7 },
  ]);
  preview = editTextImportRow(preview, id, { quantity: 0 }, products, [], aisles);
  assert.equal(buildTextImportDraft(preview, []).ok, false);
  preview = editTextImportRow(preview, id, { quantity: 2 }, products, [], aisles);
  assert.equal(preview.rows[0].manualConfirmed, true);
  preview = editTextImportRow(preview, id, { name: 'Other loaf' }, products, [], aisles);
  assert.equal(preview.rows[0].manualConfirmed, false);
  assert.equal(buildTextImportDraft(preview, []).ok, false);
});

test('only selected-store aisles can be selected and heading aliases provide a suggestion', () => {
  const aisles = [{ id: 2, label: 'Bakery', aliases: ['Bread'] }, { id: 3, label: 'Frozen' }];
  const products = [{ id: 1, name: 'Cake', aisleId: 3 }];
  let preview = createTextImportPreview('Bread:\nCake\nCustom loaf', products, [], aisles);
  const [cake, custom] = preview.rows;
  assert.equal(cake.suggestedAisleId, 3);
  assert.equal(custom.suggestedAisleId, 2);
  preview = editTextImportRow(preview, custom.id, { manualConfirmed: true, selectedAisleId: 3 }, products, [], aisles);
  let result = buildTextImportDraft(preview, []);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.items[1].aisleId, 3);
  preview = editTextImportRow(preview, custom.id, { useSuggestedAisle: true }, products, [], aisles);
  result = buildTextImportDraft(preview, []);
  if (result.ok) assert.equal(result.items[1].aisleId, 2);
  else assert.fail('Manual confirmation should persist');
  preview = editTextImportRow(preview, custom.id, { selectedAisleId: 999 }, products, [], aisles);
  assert.equal(preview.rows[1].selectedAisleId, undefined);
  preview = editTextImportRow(preview, custom.id, { selectedAisleId: null }, products, [], aisles);
  result = buildTextImportDraft(preview, []);
  if (result.ok) assert.equal(result.items[1].aisleId, null);
  else assert.fail('Manual confirmation should persist');
});

test('fuzzy matches require a score strictly below 0.35', () => {
  const query = 'aaaaaaaaaaaaaaaaaaaa';
  const boundary = createTextImportPreview(query, [{ id: 1, name: 'aaaaaaaaaaaaabbbbbbb' }]);
  const below = createTextImportPreview(query, [{ id: 2, name: 'aaaaaaaaaaaaaabbbbbb' }]);
  assert.equal(boundary.rows[0].status, 'unmatched');
  assert.equal(below.rows[0].status, 'matched');
  assert.ok(below.rows[0].match!.score < 0.35);
});
