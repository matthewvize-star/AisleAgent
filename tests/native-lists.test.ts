/// <reference types="node" />
import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrations';
import { christmasItems, seedAisles } from '../src/db/seed';
import { createListRepository } from '../src/lists/repository';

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
    sqlite.exec('PRAGMA user_version = 6');
    assert.throws(() => migrate(adapter), /Unsupported database version/);
    assert.equal(repo.getList(list.id)?.name, 'Kept');
  } finally {
    sqlite.close();
  }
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
    sqlite.exec('DROP TABLE aisle_corrections; DROP TABLE items; DROP TABLE lists; DROP TABLE products; DROP TABLE aisles; DROP TABLE stores;');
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
    assert.throws(() => repo.updateList('legacy', { storeId: tesco.id }), /injected/);
    assert.equal(repo.getList('legacy')?.storeId, null);
    assert.deepEqual(repo.getItems('legacy')[0], originalItem);
    sqlite.exec('DROP TRIGGER fail_assignment');
    assert.equal(repo.updateList('legacy', { storeId: tesco.id })?.storeId, tesco.id);
    assert.deepEqual(repo.getItems('legacy')[0], { ...originalItem, aisleId: null, productId: null });
    assert.equal(repo.getList('other-legacy')?.storeId, null);
    assert.deepEqual(repo.getItems('other-legacy')[0], otherItem);
  } finally { sqlite.close(); }
});
