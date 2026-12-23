/// <reference types="node" />
import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrations';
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
    const first = repo.createList({ name: 'Weekly' });
    const second = repo.createList({ name: 'Party' });
    const a = repo.addItem(first.id, { name: ' Apples ', quantity: 2, unit: 'each' })!;
    const b = repo.addItem(second.id, { name: 'Milk', quantity: 1, unit: 'l' })!;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    assert.match(first.id, uuid);
    assert.match(a.id, uuid);
    assert.equal(a.canonicalName, 'apples');
    assert.equal(a.source, 'manual');
    assert.equal(repo.addItem('missing', { name: 'Missing', quantity: 1, unit: 'each' }), null);
    assert.deepEqual(new Set(repo.getLists().map((list) => list.id)), new Set([first.id, second.id]));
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
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM items').get()?.n, 0);
  } finally {
    sqlite.close();
  }
});

test('migration is idempotent, enforces constraints, and refuses newer versions', () => {
  const { sqlite, adapter, repository: repo } = setup();
  try {
    const list = repo.createList({ name: 'Kept' });
    migrate(adapter);
    assert.equal(repo.getList(list.id)?.name, 'Kept');
    for (const source of ['manual', 'recipe', 'voice', 'barcode', 'ocr', 'pantry']) {
      sqlite.prepare("INSERT INTO items(list_id, name, canonical_name, quantity, unit, source) VALUES (?, 'x', 'x', 1, 'ea', ?)").run(list.id, source);
    }
    assert.throws(() => sqlite.prepare("INSERT INTO items(list_id, name, canonical_name, quantity, unit, source) VALUES (?, 'x', 'x', 1, 'ea', 'invalid')").run(list.id));
    assert.throws(() => sqlite.exec("INSERT INTO items(list_id, name, canonical_name, quantity, unit) VALUES (999, 'x', 'x', 1, 'ea')"));
    sqlite.exec('PRAGMA user_version = 5');
    assert.throws(() => migrate(adapter), /Unsupported database version/);
    assert.equal(repo.getList(list.id)?.name, 'Kept');
  } finally {
    sqlite.close();
  }
});

test('store references preserve lists and cascade store-specific records', () => {
  const { sqlite, repository: repo } = setup();
  try {
    sqlite.exec("INSERT INTO stores(name) VALUES ('Market'); INSERT INTO aisles(store_id, label) VALUES (1, 'Produce');");
    sqlite.exec("INSERT INTO products(store_id, name, aisle_id) VALUES (1, 'Apple', 1);");
    sqlite.exec("INSERT INTO aisle_corrections(store_id, product_id, aisle_id, user_hash) VALUES (1, 1, 1, 'anonymous');");
    assert.throws(() => sqlite.exec("INSERT INTO aisle_corrections(store_id, product_id, aisle_id, user_hash) VALUES (1, 999, 1, 'anonymous');"));
    assert.ok(sqlite.prepare('SELECT created_at FROM aisle_corrections').get()?.created_at);
    const list = repo.createList({ name: 'Shopping', storeId: 1 });
    const item = repo.addItem(list.id, { name: 'Apple', quantity: 3, unit: 'ea', aisleId: 1 })!;
    assert.equal(repo.updateList(list.id, { name: 'Updated' })?.storeId, 1);
    sqlite.exec('DELETE FROM stores WHERE id = 1');
    assert.equal(repo.getList(list.id)?.storeId, null);
    assert.equal(repo.getItems(list.id)[0].aisleId, null);
    assert.equal(repo.getItems(list.id)[0].id, item.id);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM aisles').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM aisle_corrections').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM products').get()?.n, 0);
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
    sqlite.exec('DROP TABLE IF EXISTS store_item_aisles; DROP TABLE IF EXISTS barcode_cache; DROP TABLE IF EXISTS purchase_history; DROP TABLE IF EXISTS pantry_items;');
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
      lists: ['id', 'name', 'store_id', 'budget_gbp', 'created_at', 'completed_at'],
      items: ['id', 'list_id', 'name', 'canonical_name', 'quantity', 'unit', 'aisle_id', 'product_id', 'checked', 'detected_at', 'source', 'recipe_id', 'sort_key', 'note', 'estimated_price_gbp', 'product_code', 'aisle_verified', 'favourite'],
      stores: ['id', 'chain', 'name', 'lat', 'lng', 'place_id', 'provider_key'],
      aisles: ['id', 'store_id', 'label', 'walk_order', 'aliases'],
      products: ['id', 'store_id', 'sku', 'name', 'category', 'aisle_id', 'barcode', 'off_id'],
      aisle_corrections: ['id', 'store_id', 'product_id', 'aisle_id', 'user_hash', 'created_at'],
      pantry_items: ['id', 'name', 'canonical_name', 'quantity', 'unit', 'status', 'expiry_date', 'updated_at'],
      purchase_history: ['id', 'canonical_name', 'name', 'quantity', 'unit', 'price_gbp', 'store_id', 'purchased_at'],
      barcode_cache: ['barcode', 'name', 'brand', 'quantity_label', 'category', 'image_url', 'source', 'updated_at'],
      store_item_aisles: ['id', 'store_id', 'canonical_name', 'aisle_label', 'verified', 'updated_at'],
    };
    for (const [table, columns] of Object.entries(expected)) {
      const actual = sqlite.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
      assert.deepEqual(new Set(actual), new Set(columns));
    }
    for (const [name, columns] of Object.entries({
      items_list_aisle_idx: ['list_id', 'aisle_id'],
      products_store_name_idx: ['store_id', 'name'],
      items_canonical_idx: ['canonical_name'],
      pantry_status_idx: ['status'],
      store_item_aisles_store_idx: ['store_id', 'canonical_name'],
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

test('upgrading version 3 preserves lists and items and enables v4 features', () => {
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
      if (statement === 'PRAGMA user_version = 3') break;
    }
    sqlite.exec(`
      INSERT INTO lists(id, name) VALUES ('v3-list', 'Weekly Shop');
      INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, checked, source)
        VALUES ('item-v3', 'v3-list', 'Milk', 'milk', 2, 'bottle', 0, 'manual');
    `);
    migrate({
      execSync: (sql) => sqlite.exec(sql),
      getFirstSync: <T>(sql: string) => (sqlite.prepare(sql).get() as T | undefined) ?? null,
    });
    assert.equal(sqlite.prepare('PRAGMA user_version').get()?.user_version, 4);
    assert.deepEqual({ ...sqlite.prepare("SELECT id, list_id, name, quantity, unit, checked, aisle_verified, favourite FROM items WHERE id = 'item-v3'").get() }, {
      id: 'item-v3', list_id: 'v3-list', name: 'Milk', quantity: 2, unit: 'bottle', checked: 0, aisle_verified: 0, favourite: 0,
    });
    sqlite.exec("DELETE FROM lists WHERE id = 'v3-list'");
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM items').get()?.n, 0);
  } finally {
    source.close();
    sqlite.close();
  }
});

test('v4 repository handles item editing, pantry, purchase history, barcode cache, and store aisles', () => {
  const { sqlite, repository: repo } = setup();
  try {
    sqlite.exec("INSERT INTO stores(name) VALUES ('Tesco'), ('Aldi')");
    const list = repo.createList({ name: 'Big Shop', storeId: 1, budgetGbp: 50 });
    assert.equal(list.budgetGbp, 50);
    const item = repo.addItem(list.id, { name: 'Bread', quantity: 1, unit: 'loaf', source: 'voice', estimatedPriceGbp: 1.3 })!;
    const updated = repo.updateItem(list.id, item.id, { quantity: 2, note: 'Wholemeal', favourite: true, aisleVerified: true })!;
    assert.equal(updated.quantity, 2);
    assert.equal(updated.note, 'Wholemeal');
    assert.equal(updated.favourite, true);
    assert.equal(updated.aisleVerified, true);

    const p1 = repo.upsertPantryItem({ name: 'Pasta', quantity: 500, unit: 'g', status: 'in_stock', expiryDate: '2027-01-01' });
    const p2 = repo.upsertPantryItem({ name: 'Pasta', status: 'low' });
    assert.equal(p1.id, p2.id);
    assert.equal(p2.status, 'low');
    assert.equal(p2.quantity, 500);
    assert.equal(repo.deletePantryItem(p1.id), true);

    repo.recordPurchase({ name: 'Milk', canonicalName: 'milk', quantity: 2, unit: 'bottle', priceGbp: 3.3, storeId: 1 });
    assert.equal(repo.getPurchaseHistory(5).length, 1);

    repo.cacheBarcode({ barcode: '5000159407236', name: 'Snickers', brand: 'Mars', quantityLabel: '48g' });
    assert.equal(repo.getCachedBarcode('5000159407236')?.name, 'Snickers');
    repo.cacheBarcode({ barcode: '5000159407236', name: 'Snickers Bar', brand: 'Mars' });
    assert.equal(repo.getCachedBarcode('5000159407236')?.name, 'Snickers Bar');

    repo.setStoreItemAisle(1, 'Milk', 'Dairy & chilled', true);
    repo.setStoreItemAisle(2, 'Milk', 'Chilled aisle 4', true);
    assert.equal(repo.getStoreItemAisles(1)[0].aisleLabel, 'Dairy & chilled');
    assert.equal(repo.getStoreItemAisles(2)[0].aisleLabel, 'Chilled aisle 4');
    // Deleting one store cascades only its aisle overrides
    sqlite.exec('DELETE FROM stores WHERE id = 1');
    assert.equal(repo.getStoreItemAisles(1).length, 0);
    assert.equal(repo.getStoreItemAisles(2).length, 1);
  } finally {
    sqlite.close();
  }
});
