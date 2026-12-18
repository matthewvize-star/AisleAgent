/// <reference types="node" />
import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrations';
import { christmasItems, seedAisles } from '../src/db/seed';
import { createListRepository } from '../src/lists/repository';
import { receivePreviewResult, startPreviewDetection } from '../src/detection/previewState';
import { GenericStoreProvider } from '../src/stores/provider';

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  const adapter = {
    execSync: (sql: string) => sqlite.exec(sql),
    getFirstSync: <T>(sql: string) => (sqlite.prepare(sql).get() as T | undefined) ?? null,
    prepareSync: (sql: string) => ({
      executeSync: (params: SQLInputValue[]) => {
        const result = sqlite.prepare(sql).run(...params);
        return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
      },
      executeForRawResultSync: (params: SQLInputValue[]) => {
        const statement = sqlite.prepare(sql);
        statement.setReturnArrays(true);
        const rows = statement.all(...params);
        return { getAllSync: () => rows };
      },
    }),
  };
  migrate(adapter);
  return { sqlite, adapter, repository: createListRepository(drizzle(adapter as unknown as SQLiteDatabase)) };
}

test('list and item CRUD isolates lists, including item mutations and cascades', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const seededIds = repo.getLists().map((list) => list.id);
    const first = repo.createList({ name: 'Weekly', storeId: 1 });
    const second = repo.createList({ name: 'Party', storeId: 2 });
    const a = repo.addItem(first.id, { name: ' Apples ', quantity: 2, unit: 'each' })!;
    const b = repo.addItem(second.id, { name: 'Milk', quantity: 1, unit: 'l' })!;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    assert.match(first.id, uuid);
    assert.match(a.id, uuid);
    assert.equal(a.canonicalName, 'apples');
    assert.equal(a.source, 'manual');
    assert.equal(repo.addItem('missing', { name: 'Missing', quantity: 1, unit: 'each' }), null);
    assert.deepEqual(new Set(repo.getLists().map((list) => list.id)), new Set([...seededIds, first.id, second.id]));
    assert.equal(repo.getList(first.id)?.name, 'Weekly');
    assert.equal(repo.getList('missing'), null);
    assert.equal(repo.updateList(first.id, { name: 'Renamed' })?.name, 'Renamed');
    assert.equal(repo.updateList('missing', { name: 'Missing' }), null);
    assert.equal(repo.setItemChecked(first.id, b.id, true), false);
    assert.equal(repo.deleteItem(first.id, b.id), false);
    assert.equal(repo.setItemChecked(first.id, a.id, true), true);
    assert.equal(repo.getItems(first.id)[0].checked, true);
    assert.equal(repo.getItems(second.id)[0].checked, false);
    assert.equal(repo.deleteItem(first.id, a.id), true);
    assert.equal(repo.deleteItem(first.id, a.id), false);
    assert.equal(repo.deleteList(second.id), true);
    assert.equal(repo.deleteList(second.id), false);
    assert.deepEqual(repo.getItems(second.id), []);
    assert.equal(repo.getItems(first.id).length, 0);
  } finally {
    sqlite.close();
  }
});

test('migration is idempotent, enforces constraints, and refuses newer versions', () => {
  const { sqlite, adapter, repository: repo } = setup();
  try {
    const list = repo.createList({ name: 'Kept', storeId: 1 });
    migrate(adapter);
    assert.equal(repo.getList(list.id)?.name, 'Kept');
    for (const source of ['manual', 'recipe', 'voice']) {
      sqlite.prepare("INSERT INTO items(list_id, name, canonical_name, quantity, unit, source) VALUES (?, 'x', 'x', 1, 'ea', ?)").run(list.id, source);
    }
    assert.throws(() => sqlite.prepare("INSERT INTO items(list_id, name, canonical_name, quantity, unit, source) VALUES (?, 'x', 'x', 1, 'ea', 'invalid')").run(list.id));
    assert.throws(() => sqlite.exec("INSERT INTO items(list_id, name, canonical_name, quantity, unit) VALUES (999, 'x', 'x', 1, 'ea')"));
    sqlite.exec('PRAGMA user_version = 7');
    assert.throws(() => migrate(adapter), /Unsupported database version/);
    assert.equal(repo.getList(list.id)?.name, 'Kept');
  } finally {
    sqlite.close();
  }
});

test('version 5 upgrade adds alias storage without changing existing data', () => {
  const { sqlite, adapter, repository: repo } = setup();
  try {
    const list = repo.createList({ name: 'Existing', storeId: 1 });
    const item = repo.addItem(list.id, { name: 'Tea', quantity: 2, unit: 'each' })!;
    sqlite.exec('DROP TABLE item_aliases; PRAGMA user_version = 5');
    migrate(adapter);
    migrate(adapter);
    assert.equal(sqlite.prepare('PRAGMA user_version').get()?.user_version, 6);
    assert.equal(repo.getItems(list.id)[0].id, item.id);
    assert.equal(repo.createItemAlias(list.id, item.id, 'Breakfast blend')?.alias, 'Breakfast blend');
  } finally { sqlite.close(); }
});

test('item aliases are normalized, unique per item, list scoped and cascade', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const first = repo.createList({ name: 'First', storeId: 1 });
    const second = repo.createList({ name: 'Second', storeId: 1 });
    const a = repo.addItem(first.id, { name: 'Tea', quantity: 1, unit: 'each' })!;
    const b = repo.addItem(second.id, { name: 'Tea', quantity: 1, unit: 'each' })!;
    assert.equal(repo.createItemAlias(second.id, a.id, 'Breakfast'), null);
    assert.throws(() => repo.createItemAlias(first.id, a.id, ' -- '), /letters or numbers/);
    const alias = repo.createItemAlias(first.id, a.id, '  Crème   Brûlée  ')!;
    assert.equal(alias.alias, 'Crème Brûlée');
    assert.equal(alias.normalized, 'creme brulee');
    assert.throws(() => repo.createItemAlias(first.id, a.id, 'CREME-brulee'), /already exists/);
    assert.throws(() => sqlite.prepare('INSERT INTO item_aliases (item_id, alias, normalized) VALUES (?, ?, ?)').run(a.id, 'duplicate', alias.normalized));
    assert.ok(repo.createItemAlias(second.id, b.id, 'CREME-brulee'));
    assert.equal(repo.getItemAliases(first.id).length, 1);
    assert.equal(repo.getItemAliases(second.id).length, 1);
    const savedAliases = repo.getItemAliases(first.id).map((entry) => ({ listId: entry.listId, itemId: entry.itemId, aliases: [entry.alias] }));
    const preview = receivePreviewResult(startPreviewDetection(first.id), { kind: 'scan', text: 'CREME BRULEE' }, repo.getItems(first.id), savedAliases);
    assert.deepEqual(preview.session.candidates.map((candidate) => [candidate.itemId, candidate.kind]), [[a.id, 'alias']]);
    assert.equal(repo.deleteItemAlias(second.id, a.id, alias.id), false);
    assert.equal(repo.deleteItemAlias(first.id, a.id, alias.id), true);
    assert.equal(repo.deleteItemAlias(first.id, a.id, alias.id), false);
    repo.createItemAlias(first.id, a.id, 'Breakfast');
    repo.deleteItem(first.id, a.id);
    assert.deepEqual(repo.getItemAliases(first.id), []);
    repo.deleteList(second.id);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM item_aliases').get()?.n, 0);
  } finally { sqlite.close(); }
});

test('store references preserve lists and cascade store-specific records', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const store = repo.upsertPlaceStore({ placeId: 'market', name: 'Market', lat: 51, lng: 0, providerKey: 'manual' });
    const aisle = repo.getAisles(store.id)[0];
    sqlite.prepare("INSERT INTO products(store_id, name, aisle_id) VALUES (?, 'Apple', ?)").run(store.id, aisle.id);
    const productId = Number(sqlite.prepare("SELECT id FROM products WHERE name = 'Apple'").get()?.id);
    sqlite.prepare("INSERT INTO aisle_corrections(store_id, product_id, aisle_id, user_hash) VALUES (?, ?, ?, 'anonymous')").run(store.id, productId, aisle.id);
    assert.throws(() => sqlite.prepare("INSERT INTO aisle_corrections(store_id, product_id, aisle_id, user_hash) VALUES (?, 999, ?, 'anonymous')").run(store.id, aisle.id));
    assert.ok(sqlite.prepare('SELECT created_at FROM aisle_corrections').get()?.created_at);
    const list = repo.createList({ name: 'Shopping', storeId: store.id });
    const item = repo.addItem(list.id, { name: 'Apple', quantity: 3, unit: 'ea', aisleId: aisle.id })!;
    assert.equal(repo.updateList(list.id, { name: 'Updated' })?.storeId, store.id);
    sqlite.prepare('DELETE FROM stores WHERE id = ?').run(store.id);
    assert.equal(repo.getList(list.id)?.storeId, null);
    assert.equal(repo.getItems(list.id)[0].aisleId, null);
    assert.equal(repo.getItems(list.id)[0].id, item.id);
    assert.equal(repo.getAisles(store.id).length, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM aisle_corrections WHERE store_id = ?').get(store.id)?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM products WHERE store_id = ?').get(store.id)?.n, 0);
  } finally {
    sqlite.close();
  }
});

test('upgrading a version 1 database preserves lists, items and corrections', () => {
  const sqlite = new DatabaseSync(':memory:');
  let initialSchema = '';
  const adapter = {
    execSync(sql: string) {
      if (sql.includes('CREATE TABLE stores (') && !initialSchema) initialSchema = sql;
      sqlite.exec(sql);
    },
    getFirstSync: <T>(sql: string) => (sqlite.prepare(sql).get() as T | undefined) ?? null,
  };
  try {
    migrate(adapter);
    sqlite.exec('PRAGMA foreign_keys = OFF');
    sqlite.exec('DROP TABLE item_aliases; DROP TABLE aisle_corrections; DROP TABLE items; DROP TABLE lists; DROP TABLE products; DROP TABLE aisles; DROP TABLE stores;');
    sqlite.exec(initialSchema);
    sqlite.exec(`
      INSERT INTO stores(id, name) VALUES (1, 'Shop');
      INSERT INTO aisles(id, store_id, name) VALUES (1, 1, 'Fruit');
      INSERT INTO products(id, name, canonical_name, aisle_id) VALUES (1, 'Apple', 'apple', 1);
      INSERT INTO lists(id, name, store_id) VALUES (7, 'Groceries', 1);
      INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, checked, source)
        VALUES (11, 7, 'Apple', 'apple', 2, 'ea', 1, 'voice');
      INSERT INTO aisle_corrections(id, store_id, product_id, aisle_id, user_hash)
        VALUES (1, 1, 1, 1, 'hash');
      PRAGMA user_version = 1;
    `);
    migrate(adapter);
    assert.deepEqual({ ...sqlite.prepare('SELECT id, name FROM lists').get() }, { id: '7', name: 'Groceries' });
    assert.deepEqual({ ...sqlite.prepare('SELECT list_id, checked, source FROM items').get() },
      { list_id: '7', checked: 1, source: 'voice' });
    assert.equal(sqlite.prepare('SELECT id FROM items').get()?.id, '11');
    assert.equal(sqlite.prepare('SELECT user_hash FROM aisle_corrections').get()?.user_hash, 'hash');
    assert.equal(sqlite.prepare('PRAGMA foreign_keys').get()?.foreign_keys, 1);
  } finally {
    sqlite.close();
  }
});

test('upgrading version 2 preserves existing IDs and item data', () => {
  const source = new DatabaseSync(':memory:');
  const sqlite = new DatabaseSync(':memory:');
  const statements: string[] = [];
  try {
    migrate({
      execSync(sql) { statements.push(sql); source.exec(sql); },
      getFirstSync: <T>(sql: string) => (source.prepare(sql).get() as T | undefined) ?? null,
    });
    for (const statement of statements) {
      if (statement === 'BEGIN IMMEDIATE' || statement.startsWith('PRAGMA foreign_keys')) continue;
      sqlite.exec(statement);
      if (statement === 'PRAGMA user_version = 2') break;
    }
    sqlite.exec(`
      INSERT INTO lists(id, name) VALUES ('old-list', 'Preserved');
      INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, checked, source)
        VALUES (42, 'old-list', 'Pear', 'pear', 2, 'ea', 1, 'recipe');
    `);
    migrate({
      execSync: (sql) => sqlite.exec(sql),
      getFirstSync: <T>(sql: string) => (sqlite.prepare(sql).get() as T | undefined) ?? null,
    });
    assert.deepEqual({ ...sqlite.prepare('SELECT id, list_id, checked, source FROM items').get() },
      { id: '42', list_id: 'old-list', checked: 1, source: 'recipe' });
    assert.deepEqual({ ...sqlite.prepare('SELECT name, store_id FROM lists').get() },
      { name: 'Preserved', store_id: null });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM lists').get()?.n, 1);
    sqlite.exec("DELETE FROM lists WHERE id = 'old-list'");
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM items').get()?.n, 0);
  } finally {
    source.close();
    sqlite.close();
  }
});

test('required schema columns and composite indexes exist', () => {
  const { sqlite } = setup();
  try {
    const expected: Record<string, string[]> = {
      lists: ['id', 'name', 'store_id', 'created_at', 'completed_at'],
      items: ['id', 'list_id', 'name', 'canonical_name', 'quantity', 'unit', 'note', 'aisle_id', 'product_id', 'checked', 'detected_at', 'source', 'recipe_id', 'sort_key'],
      stores: ['id', 'chain', 'name', 'lat', 'lng', 'place_id', 'provider_key'],
      aisles: ['id', 'store_id', 'label', 'walk_order', 'aliases'],
      products: ['id', 'store_id', 'sku', 'name', 'category', 'aisle_id', 'barcode', 'off_id'],
      aisle_corrections: ['id', 'store_id', 'product_id', 'aisle_id', 'user_hash', 'created_at'],
    };
    for (const [table, columns] of Object.entries(expected)) {
      const actual = sqlite.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
      assert.deepEqual(new Set(actual), new Set(columns));
    }
    for (const [name, columns] of Object.entries({
      items_list_aisle_idx: ['list_id', 'aisle_id'],
      products_store_name_idx: ['store_id', 'name'],
    })) {
      assert.deepEqual(sqlite.prepare(`PRAGMA index_info(${name})`).all().map((column) => column.name), columns);
    }
    for (const table of ['lists', 'items']) {
      const id = sqlite.prepare(`PRAGMA table_info(${table})`).all().find((column) => column.name === 'id');
      assert.equal(id?.type, 'TEXT');
      assert.equal(id?.pk, 1);
    }
  } finally {
    sqlite.close();
  }
});

test('failed migrations roll back schema and version', () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const adapter = {
      execSync(sql: string) {
        sqlite.exec(sql);
        if (sql.includes('CREATE TABLE stores')) throw new Error('injected failure');
      },
      getFirstSync: <T>(sql: string) => (sqlite.prepare(sql).get() as T | undefined) ?? null,
    };
    assert.throws(() => migrate(adapter), /injected failure/);
    assert.equal(sqlite.prepare('PRAGMA user_version').get()?.user_version, 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='stores'").get()?.n, 0);
    migrate({ ...adapter, execSync: (sql) => sqlite.exec(sql) });
  } finally {
    sqlite.close();
  }
});

test('fresh database seeds Christmas once and exposes offline catalog and store aisles', () => {
  const { sqlite, adapter, repository: repo } = setup();
  try {
    const stores = repo.getStores();
    assert.deepEqual(stores.map((store) => store.name), ['Tesco', "Sainsbury's"]);
    const [list] = repo.getLists();
    assert.equal(list.name, 'Christmas shop');
    assert.equal(list.storeId, stores[0].id);
    const items = repo.getItems(list.id);
    assert.deepEqual(items.map(({ name, quantity, note }) => ({ name, quantity, note })),
      christmasItems.map((item) => ({ name: item.name, quantity: item.quantity, note: 'note' in item ? item.note : null })));
    assert.ok(items.every((item) => repo.getAisles(stores[0].id).some((aisle) => aisle.id === item.aisleId)));
    for (const store of stores) {
      assert.deepEqual(repo.getAisles(store.id).map((a) => a.label), [...seedAisles]);
      assert.deepEqual(new Set(repo.getProducts(store.id).map((p) => p.name)), new Set(christmasItems.map((item) => item.name)));
    }
    migrate(adapter);
    assert.equal(repo.getLists().length, 1);
    assert.equal(repo.getProducts(stores[0].id).length, christmasItems.length);
  } finally { sqlite.close(); }
});

test('reviewed items create atomically and mutations are list and store scoped', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [tesco, sainsbury] = repo.getStores();
    const aisle = repo.getAisles(tesco.id)[0];
    const wrongAisle = repo.getAisles(sainsbury.id)[0];
    const before = repo.getLists().length;
    const itemsBefore = sqlite.prepare('SELECT COUNT(*) AS n FROM items').get()?.n;
    assert.throws(() => repo.createList({ name: 'Invalid', storeId: tesco.id }, [
      { name: 'Apple', quantity: 1, unit: 'each', aisleId: aisle.id },
      { name: 'Wrong', quantity: 1, unit: 'each', aisleId: wrongAisle.id },
    ]), /Aisle/);
    assert.equal(repo.getLists().length, before);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM items').get()?.n, itemsBefore);
    assert.throws(() => repo.createList({ name: 'No store', storeId: 9999 }), /Store/);
    const list = repo.createList({ name: 'Reviewed', storeId: tesco.id }, [
      { name: 'Apple', quantity: 2, unit: 'each', aisleId: aisle.id, productId: repo.getProducts(tesco.id)[0].id, note: 'green' },
    ]);
    const [item] = repo.getItems(list.id);
    assert.equal(item.note, 'green');
    assert.equal(repo.updateItem(list.id, item.id, { quantity: 3, note: 'red' })?.quantity, 3);
    assert.equal(repo.getItems(list.id)[0].note, 'red');
    assert.throws(() => repo.updateItem(list.id, item.id, { quantity: 0 }), /Quantity/);
    assert.throws(() => repo.updateItem(list.id, item.id, { aisleId: wrongAisle.id }), /Aisle/);
    const productId = Number(sqlite.prepare("INSERT INTO products(store_id, name) VALUES (?, 'Store exclusive') RETURNING id").get(sainsbury.id)?.id);
    assert.equal(repo.getProducts(tesco.id).some((product) => product.id === productId), false);
    assert.equal(repo.getProducts(sainsbury.id).some((product) => product.id === productId), true);
    assert.throws(() => repo.updateItem(list.id, item.id, { productId }), /Product/);
    assert.equal(repo.updateItem('wrong-list', item.id, { quantity: 5 }), null);
    assert.equal(repo.setItemChecked('wrong-list', item.id, true), false);
    assert.equal(repo.getItems(list.id)[0].checked, false);
    const originalItems = repo.getItems(list.id);
    assert.equal(repo.updateList(list.id, { storeId: tesco.id })?.storeId, tesco.id);
    assert.deepEqual(repo.getItems(list.id), originalItems);
    assert.throws(() => repo.updateList(list.id, { name: 'Changed', storeId: sainsbury.id }), /Changing the store/);
    assert.equal(repo.getList(list.id)?.name, 'Reviewed');
    assert.equal(repo.getList(list.id)?.storeId, tesco.id);
    assert.deepEqual(repo.getItems(list.id), originalItems);
  } finally { sqlite.close(); }
});

test('mapped stores are idempotent and do not overwrite or share aisles', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const input = { placeId: 'place-123', name: 'Local Tesco', lat: 51.5, lng: -0.1, providerKey: 'google' };
    const store = repo.upsertPlaceStore(input);
    const other = repo.upsertPlaceStore({ ...input, placeId: 'place-456' });
    const repeat = repo.upsertPlaceStore({ ...input, name: 'Changed', lat: 52 });
    assert.deepEqual(repeat, store);
    assert.notEqual(other.id, store.id);
    assert.deepEqual(repo.getAisles(store.id).map((a) => a.label), [...seedAisles]);
    assert.ok(repo.getAisles(store.id).every((a) => a.storeId === store.id));
    assert.ok(repo.getAisles(other.id).every((a) => a.storeId === other.id));
    assert.throws(() => repo.upsertPlaceStore({ ...input, placeId: '', lat: 999 }), /valid/);
    sqlite.exec("CREATE TRIGGER fail_aisle BEFORE INSERT ON aisles BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.upsertPlaceStore({ ...input, placeId: 'fail-place' }), /injected/);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM stores WHERE place_id = 'fail-place'").get()?.n, 0);
  } finally { sqlite.close(); }
});

test('legacy null-store list remains unchanged until explicitly assigned', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [tesco, sainsbury] = repo.getStores();
    const aisleId = repo.getAisles(sainsbury.id)[0].id;
    const productId = Number(sqlite.prepare("INSERT INTO products(store_id, name) VALUES (?, 'Pear') RETURNING id").get(sainsbury.id)?.id);
    sqlite.exec("INSERT INTO lists(id, name, store_id) VALUES ('legacy', 'Old', NULL), ('other-legacy', 'Other', NULL)");
    const insertItem = sqlite.prepare("INSERT INTO items(list_id, name, canonical_name, quantity, unit, checked, aisle_id, product_id) VALUES (?, 'Pear', 'pear', 2, 'ea', 1, ?, ?)");
    insertItem.run('legacy', aisleId, productId);
    insertItem.run('other-legacy', aisleId, productId);
    const originalItem = repo.getItems('legacy')[0];
    const otherItem = repo.getItems('other-legacy')[0];
    assert.equal(repo.getList('legacy')?.storeId, null);
    sqlite.exec("CREATE TRIGGER fail_assignment BEFORE UPDATE OF store_id ON lists WHEN OLD.id = 'legacy' BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.remapListStore('legacy', tesco.id), /injected/);
    assert.equal(repo.getList('legacy')?.storeId, null);
    assert.deepEqual(repo.getItems('legacy')[0], originalItem);
    sqlite.exec('DROP TRIGGER fail_assignment');
    assert.throws(() => repo.updateList('legacy', { storeId: tesco.id }), /remapListStore/);
    const remapped = repo.remapListStore('legacy', tesco.id)!;
    assert.equal(remapped.list.storeId, tesco.id);
    assert.equal(remapped.items[0].previousProductId, productId);
    assert.equal(remapped.items[0].previousAisleId, aisleId);
    assert.deepEqual(repo.getItems('legacy')[0], { ...originalItem, aisleId: null, productId: null });
    assert.equal(repo.getList('other-legacy')?.storeId, null);
    assert.deepEqual(repo.getItems('other-legacy')[0], otherItem);
  } finally { sqlite.close(); }
});

test('remapping is target-scoped, reports unknown associations and respects store corrections', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [tesco, other] = repo.getStores();
    const list = repo.createList({ name: 'Remap', storeId: tesco.id });
    const untouched = repo.createList({ name: 'Other', storeId: tesco.id });
    const product = repo.getProducts(tesco.id).find((p) => p.name === 'Carrots')!;
    const oldAisle = repo.getAisles(tesco.id)[0];
    const targetAisle = repo.getAisles(other.id)[2];
    const item = repo.addItem(list.id, { name: product.name, quantity: 3, unit: 'kg', productId: product.id, aisleId: oldAisle.id })!;
    repo.setItemChecked(list.id, item.id, true);
    const second = repo.addItem(untouched.id, { name: product.name, quantity: 1, unit: 'each', productId: product.id, aisleId: oldAisle.id })!;
    const otherBefore = repo.getItems(untouched.id);
    repo.recordAisleCorrection(other.id, product.id, targetAisle.id, 'user');
    assert.throws(() => repo.recordAisleCorrection(other.id, product.id, oldAisle.id, 'user'), /Aisle/);
    const result = repo.remapListStore(list.id, other.id)!;
    assert.equal(result.items[0].stock, 'unknown');
    assert.equal(result.items[0].substitutes, null);
    assert.deepEqual(result.items[0].aisle, { aisleId: targetAisle.id, source: 'correction' });
    assert.equal(result.items[0].previousAisleId, oldAisle.id);
    assert.deepEqual(repo.getItems(list.id)[0], { ...item, checked: true, aisleId: targetAisle.id });
    assert.deepEqual(repo.getItems(untouched.id), otherBefore);
    assert.equal(repo.getItems(untouched.id)[0].id, second.id);
    assert.notEqual(repo.remapListStore(list.id, tesco.id)!.items[0].aisle.source, 'correction');
    assert.equal(repo.remapListStore('missing', tesco.id), null);
    assert.throws(() => repo.remapListStore(list.id, 99999), /Store/);
  } finally { sqlite.close(); }
});

test('correcting a product aisle updates only its list item and persists the store mapping atomically', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [store] = repo.getStores();
    const list = repo.createList({ name: 'Correction', storeId: store.id });
    const otherList = repo.createList({ name: 'Untouched', storeId: store.id });
    const product = repo.getProducts(store.id).find((p) => p.name === 'Carrots')!;
    const [oldAisle, targetAisle] = repo.getAisles(store.id);
    const item = repo.addItem(list.id, { name: product.name, quantity: 1, unit: 'each', productId: product.id, aisleId: oldAisle.id })!;
    const otherItem = repo.addItem(otherList.id, { name: product.name, quantity: 1, unit: 'each', productId: product.id, aisleId: oldAisle.id })!;
    assert.equal(repo.correctItemAisle(list.id, item.id, targetAisle.id, 'local-device')?.aisleId, targetAisle.id);
    assert.deepEqual(repo.remapListStore(list.id, store.id)!.items[0].aisle, { aisleId: targetAisle.id, source: 'correction' });
    assert.deepEqual(repo.getItems(otherList.id), [otherItem]);
    assert.throws(() => repo.correctItemAisle(list.id, item.id, 99999, 'local-device'), /Aisle/);
    assert.equal(repo.getItems(list.id)[0].aisleId, targetAisle.id);
    sqlite.exec("CREATE TRIGGER fail_correction BEFORE UPDATE OF aisle_id ON items WHEN OLD.id = '" + item.id + "' BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.correctItemAisle(list.id, item.id, oldAisle.id, 'local-device'), /injected/);
    sqlite.exec('DROP TRIGGER fail_correction');
    assert.deepEqual(repo.remapListStore(list.id, store.id)!.items[0].aisle, { aisleId: targetAisle.id, source: 'correction' });
  } finally { sqlite.close(); }
});

test('batch item additions are list-scoped and roll back all writes on invalid input', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [store] = repo.getStores();
    const list = repo.createList({ name: 'Batch', storeId: store.id });
    const aisle = repo.getAisles(store.id)[0];
    const other = repo.createList({ name: 'Other batch', storeId: store.id });
    const additions = [
      { name: 'Apples', quantity: 2, unit: 'each', aisleId: aisle.id },
      { name: 'Pears', quantity: 1, unit: 'each', aisleId: aisle.id },
    ];
    assert.equal(repo.addItems(list.id, additions)?.length, 2);
    assert.equal(repo.getItems(other.id).length, 0);
    const before = repo.getItems(list.id);
    sqlite.exec("CREATE TRIGGER fail_batch BEFORE INSERT ON items WHEN NEW.name = 'Pears' BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.addItems(list.id, [
      { name: 'Bananas', quantity: 1, unit: 'each', aisleId: aisle.id },
      { name: 'Pears', quantity: 1, unit: 'each', aisleId: aisle.id },
    ]), /injected/);
    assert.deepEqual(repo.getItems(list.id), before);
    assert.equal(repo.addItems('missing', additions), null);
  } finally { sqlite.close(); }
});

test('remap reports verified unstocked products and known substitutions and rolls back failures', () => {
  const { sqlite, adapter, repository: basic } = setup();
  try {
    const [first, target] = basic.getStores();
    const insert = sqlite.prepare('INSERT INTO products(store_id, name, barcode) VALUES (?, ?, ?) RETURNING id');
    const oldId = Number(insert.get(first.id, 'Special', '123')?.id);
    const targetId = Number(insert.get(target.id, 'Special', '123')?.id);
    const alternativeId = Number(insert.get(target.id, 'Alternative', null)?.id);
    const list = basic.createList({ name: 'Stock', storeId: first.id });
    const item = basic.addItem(list.id, { name: 'Special', quantity: 2, unit: 'each', productId: oldId })!;
    const repo = createListRepository(drizzle(adapter as unknown as SQLiteDatabase), (_store, data) => {
      class StockProvider extends GenericStoreProvider {
        stocks(product: typeof data.products[number] | null) {
          if (product?.id === targetId) return { status: 'unstocked' as const, substituteProductIds: [alternativeId] };
          if (product?.id === alternativeId) return { status: 'stocked' as const, substituteProductIds: [] };
          return super.stocks(product);
        }
      }
      return new StockProvider(data);
    });
    const before = repo.getItems(list.id);
    sqlite.exec("CREATE TRIGGER fail_remap BEFORE UPDATE OF store_id ON lists BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.remapListStore(list.id, target.id), /injected/);
    assert.deepEqual(repo.getItems(list.id), before);
    assert.equal(repo.getList(list.id)?.storeId, first.id);
    sqlite.exec('DROP TRIGGER fail_remap');
    const remap = repo.remapListStore(list.id, target.id)!;
    assert.equal(remap.items[0].itemId, item.id);
    assert.equal(remap.items[0].stock, 'unstocked');
    assert.equal(remap.items[0].productMatch, 'barcode');
    assert.deepEqual(remap.items[0].substitutes?.map((p) => p.id), [alternativeId]);
    assert.equal(repo.getItems(list.id)[0].productId, targetId);
  } finally { sqlite.close(); }
});

test('remap does not treat names as proof of identity or match conflicting barcodes', () => {
  const { sqlite, adapter, repository: basic } = setup();
  try {
    const [first, target] = basic.getStores();
    const insert = sqlite.prepare('INSERT INTO products(store_id, name, barcode) VALUES (?, ?, ?) RETURNING id');
    const oldId = Number(insert.get(first.id, 'Special', null)?.id);
    const targetId = Number(insert.get(target.id, 'Special', null)?.id);
    const suggestedAisle = basic.getAisles(target.id)[0];
    sqlite.prepare('UPDATE products SET aisle_id = ? WHERE id = ?').run(suggestedAisle.id, targetId);
    const sourceId = Number(insert.get(first.id, 'Other', '111')?.id);
    insert.get(target.id, 'Other', '222');
    const list = basic.createList({ name: 'Barcodes', storeId: first.id });
    const originalAisle = basic.getAisles(first.id)[0];
    const item = basic.addItem(list.id, { name: 'Special', quantity: 1, unit: 'each', productId: oldId, aisleId: originalAisle.id })!;
    basic.addItem(list.id, { name: 'Other', quantity: 1, unit: 'each', productId: sourceId });
    const otherList = basic.createList({ name: 'Untouched', storeId: first.id });
    basic.addItem(otherList.id, { name: 'Special', quantity: 2, unit: 'each', productId: oldId, aisleId: originalAisle.id });
    const otherBefore = basic.getItems(otherList.id);
    const itemsBefore = basic.getItems(list.id);
    const repo = createListRepository(drizzle(adapter as unknown as SQLiteDatabase), (_store, data) => {
      class StockProvider extends GenericStoreProvider {
        stocks(product: typeof data.products[number] | null) {
          return product?.id === targetId
            ? { status: 'unstocked' as const, substituteProductIds: [] }
            : super.stocks(product);
        }
      }
      return new StockProvider(data);
    });

    sqlite.exec("CREATE TRIGGER fail_provisional BEFORE UPDATE OF store_id ON lists BEGIN SELECT RAISE(ABORT, 'injected'); END");
    assert.throws(() => repo.remapListStore(list.id, target.id), /injected/);
    assert.deepEqual(repo.getItems(list.id), itemsBefore);
    assert.deepEqual(repo.getItems(otherList.id), otherBefore);
    sqlite.exec('DROP TRIGGER fail_provisional');
    const [named, conflicting] = repo.remapListStore(list.id, target.id)!.items;
    assert.equal(named.productMatch, 'name');
    assert.equal(named.productId, null);
    assert.equal(named.tentativeProductId, targetId);
    assert.deepEqual(named.aisle, { aisleId: null, source: 'unknown' });
    assert.deepEqual(named.tentativeAisle, { aisleId: suggestedAisle.id, source: 'product' });
    assert.equal(named.stock, 'unknown');
    assert.equal(named.substitutes, null);
    assert.equal(repo.getItems(list.id)[0].productId, null);
    assert.equal(repo.getItems(list.id)[0].aisleId, null);
    assert.deepEqual(repo.getItems(otherList.id), otherBefore);
    const confirmed = repo.updateItem(list.id, item.id, { productId: targetId, aisleId: suggestedAisle.id })!;
    assert.equal(confirmed.productId, targetId);
    assert.equal(confirmed.aisleId, suggestedAisle.id);
    assert.equal(conflicting.productMatch, 'unknown');
    assert.equal(conflicting.previousProductId, sourceId);
    assert.equal(conflicting.productId, null);
    assert.equal(conflicting.stock, 'unknown');
  } finally { sqlite.close(); }
});

test('create and add persist recipe provenance without affecting other lists', () => {
  const { sqlite, repository: repo } = setup();
  try {
    const [store] = repo.getStores();
    const other = repo.createList({ name: 'Other', storeId: store.id }, [
      { name: 'Milk', quantity: 1, unit: 'each', source: 'voice' },
    ]);
    const otherBefore = repo.getItems(other.id);
    const list = repo.createList({ name: 'Recipe', storeId: store.id }, [
      { name: 'Flour', quantity: 2, unit: 'kg', source: 'recipe', recipeId: 'recipe-123' },
      { name: 'Salt', quantity: 1, unit: 'each' },
    ]);
    const added = repo.addItem(list.id, { name: 'Butter', quantity: 1, unit: 'each', source: 'recipe', recipeId: 'recipe-123' })!;
    const [flour, salt, butter] = repo.getItems(list.id);
    assert.deepEqual([flour.source, flour.recipeId], ['recipe', 'recipe-123']);
    assert.deepEqual([salt.source, salt.recipeId], ['manual', null]);
    assert.deepEqual([butter.id, butter.source, butter.recipeId], [added.id, 'recipe', 'recipe-123']);
    assert.equal(repo.updateItem(list.id, otherBefore[0].id, { source: 'recipe', recipeId: 'wrong' }), null);
    assert.deepEqual(repo.getItems(other.id), otherBefore);
    assert.equal(repo.addItem('missing', { name: 'Oil', quantity: 1, unit: 'each', source: 'recipe', recipeId: 'recipe-123' }), null);
  } finally { sqlite.close(); }
});
