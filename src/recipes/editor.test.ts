import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmRecipeProduct, createRecipeImportPreview, editRecipeImportRow, prepareReviewedRecipe } from './import';
import type { Recipe } from './providers';

const recipe: Recipe = { provider: 'themealdb', id: '42', title: 'Meal', imageUrl: null, sourceUrl: null, servings: 2,
  ingredients: [{ name: 'egg', measure: '2' }, { name: 'flour', measure: '1 cup' }] };
const products = [{ id: 1, name: 'egg', aisleId: 1 }, { id: 2, name: 'flour', aisleId: 2 }];
const aisles = [{ id: 1, label: 'Dairy' }, { id: 2, label: 'Baking' }];

test('apply refreshes target list and store, skipping new duplicates without changing inputs', () => {
  const preview = createRecipeImportPreview(recipe, 2, products, [], aisles);
  const target = [{ id: 'existing', name: 'egg' }];
  const next = prepareReviewedRecipe(preview, products, target, aisles);
  assert.equal(next.preview.rows[0].row.duplicateOfExisting?.id, 'existing');
  assert.equal(next.draft.ok, true);
  if (!next.draft.ok) return;
  assert.deepEqual(next.draft.items, [{ name: 'flour', quantity: 240, unit: 'ml', productId: 2, aisleId: 2, source: 'recipe', recipeId: 'themealdb:42' }]);
  assert.equal(next.draft.duplicates.length, 1);
  assert.equal(preview.rows[0].row.duplicateOfExisting, null);
  assert.deepEqual(target, [{ id: 'existing', name: 'egg' }]);
});

test('apply refuses a lost product match until manually confirmed and clears stale aisle selections', () => {
  let preview = createRecipeImportPreview(recipe, 2, products, [], aisles);
  preview = editRecipeImportRow(preview, 'ingredient-1', { selectedAisleId: 1 }, products, [], aisles);
  let next = prepareReviewedRecipe(preview, [products[1]], [], [aisles[1]]);
  assert.equal(next.draft.ok, false);
  assert.equal(next.preview.rows[0].row.status, 'unmatched');
  assert.equal(next.preview.rows[0].row.selectedAisleId, undefined);
  preview = editRecipeImportRow(next.preview, 'ingredient-1', { manualConfirmed: true }, [products[1]], [], [aisles[1]]);
  next = prepareReviewedRecipe(preview, [products[1]], [], [aisles[1]]);
  assert.equal(next.draft.ok, true);
  if (next.draft.ok) assert.deepEqual(next.draft.items[0], {
    name: 'egg', quantity: 2, unit: 'each', productId: null, aisleId: null, source: 'recipe', recipeId: 'themealdb:42',
  });
});

test('compatible repeated ingredients merge within additions while incompatible units stay separate', () => {
  const repeated: Recipe = { ...recipe, ingredients: [
    { name: 'flour', measure: '1 kg' }, { name: ' FLOUR ', measure: '250 g' },
    { name: 'flour', measure: '2 cups' }, { name: 'egg', measure: '1' },
  ] };
  const currentList = [{ name: 'egg' }];
  const otherList = [{ name: 'flour' }];
  const preview = createRecipeImportPreview(repeated, 2, products, currentList, aisles);
  const result = prepareReviewedRecipe(preview, products, currentList, aisles).draft;
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.items.map(({ name, quantity, unit }) => ({ name, quantity, unit })), [
    { name: 'flour', quantity: 1250, unit: 'g' }, { name: 'flour', quantity: 480, unit: 'ml' },
  ]);
  assert.equal(result.duplicates.length, 1);
  assert.deepEqual(currentList, [{ name: 'egg' }]);
  assert.deepEqual(otherList, [{ name: 'flour' }]);
});

test('approximate product match is manual until confirmed and confirmation is revoked on rematch', () => {
  const fuzzy: Recipe = { ...recipe, ingredients: [{ name: 'potatoes', measure: '2' }] };
  const catalog = [{ id: 8, name: 'potato', aisleId: 1 }];
  let preview = createRecipeImportPreview(fuzzy, 2, catalog, [], aisles);
  assert.equal(preview.rows[0].row.status, 'matched');
  let result = prepareReviewedRecipe(preview, catalog, [], aisles).draft;
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.items[0].productId, null);
  assert.equal(result.items[0].aisleId, null);
  preview = confirmRecipeProduct(preview, 'ingredient-1', true);
  preview = editRecipeImportRow(preview, 'ingredient-1', { quantity: 3 }, catalog, [], aisles);
  result = prepareReviewedRecipe(preview, catalog, [], aisles).draft;
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.items[0].productId, 8);
  assert.equal(result.items[0].aisleId, 1);
  const changedCatalog = [{ id: 9, name: 'potato', aisleId: 1 }];
  const refreshed = prepareReviewedRecipe(preview, changedCatalog, [], aisles);
  assert.equal(refreshed.preview.rows[0].confirmedProductId, null);
  if (refreshed.draft.ok) assert.equal(refreshed.draft.items[0].productId, null);
  else assert.fail('Manual approximate match should remain available');
  const renamed = editRecipeImportRow(preview, 'ingredient-1', { name: 'potato' }, catalog, [], aisles);
  assert.equal(renamed.rows[0].confirmedProductId, null);
});

test('merging repeated ingredients rejects overflow and drops conflicting product associations', () => {
  const repeated: Recipe = { ...recipe, ingredients: [{ name: 'potatoes', measure: '1' }, { name: 'potatoes', measure: '1' }] };
  const catalog = [{ id: 8, name: 'potato', aisleId: 1 }];
  let preview = createRecipeImportPreview(repeated, 2, catalog, [], aisles);
  preview = confirmRecipeProduct(preview, 'ingredient-1', true);
  let draft = prepareReviewedRecipe(preview, catalog, [], aisles).draft;
  assert.equal(draft.ok, true);
  if (!draft.ok) return;
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].productId, null);
  assert.equal(draft.items[0].aisleId, null);
  for (const entry of preview.rows) preview = editRecipeImportRow(preview, entry.row.id, { quantity: Number.MAX_VALUE }, catalog, [], aisles);
  draft = prepareReviewedRecipe(preview, catalog, [], aisles).draft;
  assert.equal(draft.ok, false);
});
