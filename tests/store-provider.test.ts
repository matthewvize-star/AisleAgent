import assert from 'node:assert/strict';
import test from 'node:test';
import { GenericStoreProvider, TescoStoreProvider, searchOpenFoodFacts } from '../src/stores/provider';
import type { AisleRecord, ProductRecord } from '../src/lists/types';

const aisle = (id: number, label: string): AisleRecord => ({ id, storeId: 1, label, walkOrder: id, aliases: [] });
const product = (name: string, category: string | null = null): ProductRecord =>
  ({ id: 1, storeId: null, sku: null, name, category, barcode: null, offId: null, aisleId: null });

test('providers distinguish inferred categories, corrections, and unknowns', () => {
  const carrots = product('Carrots');
  const aisles = [aisle(1, 'Fruit & veg'), aisle(2, 'Frozen')];
  const data = { products: [carrots], aisles };
  const generic = new GenericStoreProvider(data);
  assert.deepEqual(generic.resolveAisle(carrots), { aisleId: null, source: 'unknown' });
  assert.deepEqual(generic.stocks(carrots), { status: 'unknown', substituteProductIds: null });
  assert.equal(generic.searchProducts('carrot')[0].id, carrots.id);
  const tesco = new TescoStoreProvider(data);
  assert.deepEqual(tesco.resolveAisle(carrots), { aisleId: 1, source: 'category' });
  const corrected = new TescoStoreProvider({ ...data, corrections: new Map([[1, 2]]) });
  assert.deepEqual(corrected.resolveAisle(carrots), { aisleId: 2, source: 'correction' });
  assert.deepEqual(new GenericStoreProvider({ ...data, aisles: [aisles[0], aisle(3, 'Fruit & veg')] })
    .resolveAisle(product('Carrots', 'Fruit & veg')), { aisleId: null, source: 'unknown' });
});

test('OFF search reports explicit network and response errors, never inventory', async () => {
  const ok = (async () => new Response(JSON.stringify({ products: [{ product_name: 'Milk', code: '123' }] }))) as typeof fetch;
  assert.deepEqual(await searchOpenFoodFacts('milk', ok), { ok: true, products: [{ name: 'Milk', barcode: '123' }], stock: 'unknown' });
  const empty = (async () => new Response(JSON.stringify({ products: [] }))) as typeof fetch;
  assert.deepEqual(await searchOpenFoodFacts('none', empty), { ok: true, products: [], stock: 'unknown' });
  const failure = (async () => { throw new Error('offline'); }) as typeof fetch;
  assert.deepEqual(await searchOpenFoodFacts('milk', failure), { ok: false, error: 'offline', stock: 'unknown' });
  const invalid = (async () => new Response('{}')) as typeof fetch;
  assert.deepEqual(await searchOpenFoodFacts('milk', invalid), { ok: false, error: 'Invalid Open Food Facts response', stock: 'unknown' });
});
