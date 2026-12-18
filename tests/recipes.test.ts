import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecipeImportDraft, createRecipeImportPreview, editRecipeImportRow,
  createSpoonacularProvider, createTheMealDBProvider, type Recipe,
} from '../src/recipes';

const meal = {
  idMeal: '42', strMeal: 'Pancakes', strMealThumb: 'https://example.test/image', strSource: 'https://example.test/recipe',
  strIngredient1: 'flour', strMeasure1: '1½ cups', strIngredient2: 'eggs', strMeasure2: '2',
  strIngredient3: 'salt', strMeasure3: 'to taste', strIngredient4: '',
};
function fakeFetch(handler: (url: string) => unknown): typeof fetch {
  return async (input) => new Response(JSON.stringify(handler(String(input))), { status: 200 });
}
const products = [{ id: 1, name: 'flour', aisleId: 7 }, { id: 2, name: 'eggs' }, { id: 3, name: 'salt' }];

test('TheMealDB search and selection use public API and retain the ingredient measurements', async () => {
  const urls: string[] = [];
  const provider = createTheMealDBProvider(fakeFetch((url) => { urls.push(url); return { meals: [meal] }; }));
  const found = await provider.search('pan cakes');
  assert.deepEqual(found.map(({ id, title, provider }) => ({ id, title, provider })), [{ id: '42', title: 'Pancakes', provider: 'themealdb' }]);
  const recipe = await provider.getRecipe(found[0].id);
  assert.equal(recipe.servings, null);
  assert.deepEqual(recipe.ingredients, [
    { name: 'flour', measure: '1½ cups' }, { name: 'eggs', measure: '2' }, { name: 'salt', measure: 'to taste' },
  ]);
  assert.match(urls[0], /search\.php\?s=pan%20cakes$/);
  assert.match(urls[1], /lookup\.php\?i=42$/);
  assert.deepEqual(await createTheMealDBProvider(fakeFetch(() => ({ meals: null }))).search('x'), []);
});

test('Spoonacular proxy contract uses no key and produces a selectable recipe', async () => {
  const urls: string[] = [];
  const provider = createSpoonacularProvider('https://proxy.example/recipes-api/', fakeFetch((url) => {
    urls.push(url);
    return url.includes('/search?') ? { results: [{ id: 5, title: 'Soup', image: null }] } : {
      id: 5, title: 'Soup', servings: 4, extendedIngredients: [
        { name: 'flour', amount: 0.5, unit: 'kg' }, { name: 'eggs', amount: 2, unit: '' },
      ],
    };
  }));
  const found = await provider.search('soup & stew');
  const recipe = await provider.getRecipe(found[0].id);
  assert.equal(recipe.servings, 4);
  assert.deepEqual(recipe.ingredients, [{ name: 'flour', measure: '0.5 kg' }, { name: 'eggs', measure: '2' }]);
  assert.deepEqual(urls, ['https://proxy.example/recipes-api/search?query=soup%20%26%20stew', 'https://proxy.example/recipes-api/recipes/5']);
  assert.throws(() => createSpoonacularProvider(undefined), /server-side proxy/);
  assert.throws(() => createSpoonacularProvider('https://user:secret@example.com'), /secure URL/);
  assert.throws(() => createSpoonacularProvider('https://example.com?apiKey=secret'), /secure URL/);
  assert.throws(() => createSpoonacularProvider('http://example.com'), /secure URL/);
});

test('providers explicitly report configuration, network, HTTP, JSON, malformed and not-found failures', async () => {
  const broken = createTheMealDBProvider(async () => { throw new Error('private network details'); });
  await assert.rejects(broken.search('soup'), /could not be reached/);
  await assert.rejects(createSpoonacularProvider('https://example.com', async () => new Response('', { status: 503 })).search('x'), /HTTP 503/);
  await assert.rejects(createTheMealDBProvider(async () => new Response('bad json')).search('x'), /invalid JSON/);
  await assert.rejects(createTheMealDBProvider(fakeFetch(() => ({}))).search('x'), /invalid response/);
  await assert.rejects(createTheMealDBProvider(fakeFetch(() => ({ meals: null }))).getRecipe('4'), /not found/);
  await assert.rejects(createTheMealDBProvider(fakeFetch(() => ({ meals: [meal] }))).getRecipe('4'), /different recipe/);
  await assert.rejects(broken.search('  '), /search term/);
});

test('scales fractions and units, flags duplicates only in target list, and preserves provenance', async () => {
  const recipe = await createTheMealDBProvider(fakeFetch(() => ({ meals: [meal] }))).getRecipe('42');
  const target = [{ id: 'one', name: 'eggs' }];
  const otherList = [{ id: 'other', name: 'flour' }];
  const preview = createRecipeImportPreview(recipe, 4, products, target, [{ id: 7, label: 'Baking' }], 2);
  assert.equal(preview.rows[0].row.quantity, 720);
  assert.equal(preview.rows[0].row.unit, 'ml');
  assert.equal(preview.rows[0].row.duplicateOfExisting, null);
  assert.equal(preview.rows[1].row.duplicateOfExisting?.id, 'one');
  assert.ok(preview.rows[2].measurementReview);
  assert.equal(buildRecipeImportDraft(preview, target).ok, false);
  const edited = editRecipeImportRow(preview, preview.rows[2].row.id, { quantity: 1, unit: 'tsp' }, products, target, [], true);
  const draft = buildRecipeImportDraft(edited, target);
  assert.equal(draft.ok, true);
  if (!draft.ok) return;
  assert.deepEqual(draft.items, [
    { name: 'flour', quantity: 720, unit: 'ml', productId: 1, aisleId: 7, source: 'recipe', recipeId: 'themealdb:42' },
    { name: 'salt', quantity: 5, unit: 'ml', productId: 3, aisleId: null, source: 'recipe', recipeId: 'themealdb:42' },
  ]);
  assert.equal(draft.duplicates[0].row.name, 'eggs');
  assert.deepEqual(target, [{ id: 'one', name: 'eggs' }]);
  assert.deepEqual(otherList, [{ id: 'other', name: 'flour' }]);
});

test('unmatched and ambiguous measures require explicit review; missing units and fractions work', () => {
  const recipe: Recipe = { provider: 'spoonacular', id: '5', title: 'Soup', imageUrl: null, sourceUrl: null, servings: 2,
    ingredients: [{ name: 'mystery', measure: '1/2' }, { name: 'eggs', measure: '1/0' }, { name: 'flour', measure: '2 handfuls' }, { name: 'salt', measure: '' }] };
  let preview = createRecipeImportPreview(recipe, 4, products);
  assert.equal(preview.rows[0].row.quantity, 1);
  assert.equal(preview.rows[0].row.unit, 'each');
  assert.equal(preview.rows[0].row.status, 'unmatched');
  assert.ok(preview.rows.slice(1).every((entry) => entry.measurementReview));
  assert.equal(buildRecipeImportDraft(preview, []).ok, false);
  preview = editRecipeImportRow(preview, preview.rows[0].row.id, { manualConfirmed: true }, products);
  for (const entry of preview.rows.slice(1)) preview = editRecipeImportRow(preview, entry.row.id, { quantity: 1, unit: 'each' }, products, [], [], true);
  const draft = buildRecipeImportDraft(preview, []);
  assert.equal(draft.ok, true);
  if (draft.ok) assert.deepEqual(draft.items.map(({ source, recipeId }) => [source, recipeId]), Array(4).fill(['recipe', 'spoonacular:5']));
});

test('invalid servings and overflowing scaling never create drafts', () => {
  const recipe: Recipe = { provider: 'themealdb', id: '42', title: 'x', imageUrl: null, sourceUrl: null, servings: null, ingredients: [{ name: 'eggs', measure: '2' }] };
  assert.throws(() => createRecipeImportPreview(recipe, 2, products), /original servings/);
  for (const value of [0, -1, NaN, Infinity]) assert.throws(() => createRecipeImportPreview(recipe, value, products, [], [], 2), /servings/);
  const preview = createRecipeImportPreview(recipe, Number.MAX_VALUE, products, [], [], 1);
  assert.match(preview.issues[0], /out of range/);
  assert.equal(buildRecipeImportDraft(preview, []).ok, false);
});

test('recipe duplicates merge compatible units without merging incompatible amounts', () => {
  const recipe: Recipe = { provider: 'themealdb', id: 'duplicates', title: 'x', imageUrl: null, sourceUrl: null, servings: 1,
    ingredients: [{ name: 'flour', measure: '1 kg' }, { name: 'flour', measure: '200 g' }, { name: 'flour', measure: '1 cup' }] };
  const preview = createRecipeImportPreview(recipe, 1, products);
  const result = buildRecipeImportDraft(preview, []);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.items.map(({ quantity, unit }) => ({ quantity, unit })), [
    { quantity: 1200, unit: 'g' }, { quantity: 240, unit: 'ml' },
  ]);
});

test('approximate recipe matches are not attached without explicit confirmation', () => {
  const recipe: Recipe = { provider: 'themealdb', id: 'fuzzy', title: 'x', imageUrl: null, sourceUrl: null, servings: 1,
    ingredients: [{ name: 'flor', measure: '1' }] };
  const preview = createRecipeImportPreview(recipe, 1, products);
  assert.equal(preview.rows[0].row.status, 'matched');
  const result = buildRecipeImportDraft(preview, []);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.items[0].productId, null);
});
