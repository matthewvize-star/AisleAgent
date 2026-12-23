export interface MigrationDatabase {
  execSync(sql: string): void;
  getFirstSync<T>(sql: string): T | null;
}

const migrations = [
  `
  CREATE TABLE stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL
  );
  CREATE TABLE aisles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX aisles_store_position_idx ON aisles(store_id, position);
  CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    canonical_name TEXT NOT NULL, barcode TEXT,
    aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL
  );
  CREATE INDEX products_canonical_name_idx ON products(canonical_name);
  CREATE UNIQUE INDEX products_barcode_idx ON products(barcode);
  CREATE INDEX products_aisle_idx ON products(aisle_id);
  CREATE TABLE lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX lists_store_idx ON lists(store_id);
  CREATE TABLE items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    name TEXT NOT NULL, canonical_name TEXT NOT NULL,
    quantity REAL NOT NULL, unit TEXT NOT NULL,
    aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL,
    checked INTEGER NOT NULL DEFAULT 0 CONSTRAINT items_checked_check CHECK(checked IN (0, 1)),
    source TEXT NOT NULL DEFAULT 'manual' CONSTRAINT items_source_check CHECK(source IN ('manual', 'recipe', 'voice')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX items_list_idx ON items(list_id);
  CREATE INDEX items_aisle_idx ON items(aisle_id);
  CREATE TABLE aisle_corrections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    aisle_id INTEGER NOT NULL REFERENCES aisles(id) ON DELETE CASCADE,
    user_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX aisle_corrections_store_product_idx ON aisle_corrections(store_id, product_id);
  CREATE INDEX aisle_corrections_product_idx ON aisle_corrections(product_id);
  CREATE INDEX aisle_corrections_aisle_idx ON aisle_corrections(aisle_id);
  `,
  'upgrade-v2',
  'upgrade-v3',
  'upgrade-v4',
];

function upgradeV2(db: MigrationDatabase): void {
  const hasColumn = (table: string, column: string) =>
    (db.getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM pragma_table_info('${table}') WHERE name = '${column}'`)?.n ?? 0) > 0;
  const hasItemSource = hasColumn('items', 'source');
  const legacyCorrections = hasColumn('aisle_corrections', 'canonical_name');

  db.execSync(`
    ALTER TABLE stores RENAME TO old_stores;
    ALTER TABLE aisles RENAME TO old_aisles;
    ALTER TABLE products RENAME TO old_products;
    ALTER TABLE lists RENAME TO old_lists;
    ALTER TABLE items RENAME TO old_items;
    ALTER TABLE aisle_corrections RENAME TO old_aisle_corrections;

    CREATE TABLE stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT, chain TEXT, name TEXT NOT NULL,
      lat REAL, lng REAL, place_id TEXT, provider_key TEXT
    );
    CREATE TABLE aisles (
      id INTEGER PRIMARY KEY AUTOINCREMENT, store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      label TEXT NOT NULL, walk_order INTEGER NOT NULL DEFAULT 0, aliases TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT, store_id INTEGER REFERENCES stores(id) ON DELETE CASCADE,
      sku TEXT, name TEXT NOT NULL, category TEXT, aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL,
      barcode TEXT, off_id TEXT
    );
    CREATE TABLE lists (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))), name TEXT NOT NULL,
      store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT
    );
    CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL, canonical_name TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL,
      aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      checked INTEGER NOT NULL DEFAULT 0 CONSTRAINT items_checked_check CHECK(checked IN (0, 1)),
      detected_at TEXT,
      source TEXT NOT NULL DEFAULT 'manual' CONSTRAINT items_source_check CHECK(source IN ('manual', 'recipe', 'voice')),
      recipe_id TEXT, sort_key INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE aisle_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT, store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      aisle_id INTEGER NOT NULL REFERENCES aisles(id) ON DELETE CASCADE,
      user_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO stores(id, name) SELECT id, name FROM old_stores;
    INSERT INTO aisles(id, store_id, label, walk_order) SELECT id, store_id, name, position FROM old_aisles;
    INSERT INTO products(id, store_id, name, aisle_id, barcode)
      SELECT p.id, a.store_id, p.name, p.aisle_id, p.barcode
      FROM old_products p LEFT JOIN old_aisles a ON a.id = p.aisle_id;
    INSERT INTO lists(id, name, store_id, created_at)
      SELECT CAST(id AS TEXT), name, store_id, created_at FROM old_lists;
    INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, aisle_id, checked, source, sort_key)
      SELECT id, CAST(list_id AS TEXT), name, canonical_name, quantity, unit, aisle_id, checked,
        ${hasItemSource ? 'source' : "'manual'"}, id FROM old_items;
  `);
  if (legacyCorrections) {
    db.execSync(`
      INSERT INTO products(store_id, name)
        SELECT DISTINCT c.store_id, c.canonical_name FROM old_aisle_corrections c
        WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.store_id = c.store_id AND p.name = c.canonical_name);
      INSERT INTO aisle_corrections(id, store_id, product_id, aisle_id, user_hash)
        SELECT c.id, c.store_id,
          (SELECT p.id FROM products p WHERE p.store_id = c.store_id AND p.name = c.canonical_name ORDER BY p.id LIMIT 1),
          c.aisle_id, '' FROM old_aisle_corrections c;
    `);
  } else {
    db.execSync(`
      INSERT INTO aisle_corrections(id, store_id, product_id, aisle_id, user_hash, created_at)
        SELECT id, store_id, product_id, aisle_id, user_hash, created_at FROM old_aisle_corrections;
    `);
  }
  db.execSync(`
    DROP TABLE old_aisle_corrections;
    DROP TABLE old_items;
    DROP TABLE old_lists;
    DROP TABLE old_products;
    DROP TABLE old_aisles;
    DROP TABLE old_stores;
    CREATE INDEX aisles_store_walk_order_idx ON aisles(store_id, walk_order);
    CREATE INDEX products_store_name_idx ON products(store_id, name);
    CREATE INDEX products_aisle_idx ON products(aisle_id);
    CREATE INDEX lists_store_idx ON lists(store_id);
    CREATE INDEX items_list_idx ON items(list_id);
    CREATE INDEX items_list_aisle_idx ON items(list_id, aisle_id);
    CREATE INDEX items_aisle_idx ON items(aisle_id);
    CREATE INDEX items_product_idx ON items(product_id);
    CREATE INDEX aisle_corrections_store_product_idx ON aisle_corrections(store_id, product_id);
    CREATE INDEX aisle_corrections_product_idx ON aisle_corrections(product_id);
    CREATE INDEX aisle_corrections_aisle_idx ON aisle_corrections(aisle_id);
  `);
}

function upgradeV3(db: MigrationDatabase): void {
  db.execSync(`
    ALTER TABLE lists RENAME TO old_lists_v2;
    ALTER TABLE items RENAME TO old_items_v2;
    CREATE TABLE lists (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))),
      name TEXT NOT NULL, store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT
    );
    CREATE TABLE items (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))),
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL, canonical_name TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL,
      aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      checked INTEGER NOT NULL DEFAULT 0 CONSTRAINT items_checked_check CHECK(checked IN (0, 1)),
      detected_at TEXT,
      source TEXT NOT NULL DEFAULT 'manual' CONSTRAINT items_source_check CHECK(source IN ('manual', 'recipe', 'voice')),
      recipe_id TEXT, sort_key INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO lists(id, name, store_id, created_at, completed_at)
      SELECT id, name, store_id, created_at, completed_at FROM old_lists_v2;
    INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, aisle_id, product_id, checked, detected_at, source, recipe_id, sort_key)
      SELECT CAST(id AS TEXT), list_id, name, canonical_name, quantity, unit, aisle_id, product_id, checked, detected_at, source, recipe_id, sort_key FROM old_items_v2;
    DROP TABLE old_items_v2;
    DROP TABLE old_lists_v2;
    CREATE INDEX lists_store_idx ON lists(store_id);
    CREATE INDEX items_list_idx ON items(list_id);
    CREATE INDEX items_list_aisle_idx ON items(list_id, aisle_id);
    CREATE INDEX items_aisle_idx ON items(aisle_id);
    CREATE INDEX items_product_idx ON items(product_id);
  `);
}

function upgradeV4(db: MigrationDatabase): void {
  db.execSync(`
    ALTER TABLE lists ADD COLUMN budget_gbp REAL;

    ALTER TABLE items RENAME TO old_items_v3;
    CREATE TABLE items (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))),
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL, canonical_name TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL,
      aisle_id INTEGER REFERENCES aisles(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      checked INTEGER NOT NULL DEFAULT 0 CONSTRAINT items_checked_check CHECK(checked IN (0, 1)),
      detected_at TEXT,
      source TEXT NOT NULL DEFAULT 'manual' CONSTRAINT items_source_check CHECK(source IN ('manual', 'recipe', 'voice', 'barcode', 'ocr', 'pantry')),
      recipe_id TEXT, sort_key INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      estimated_price_gbp REAL,
      product_code TEXT,
      aisle_verified INTEGER NOT NULL DEFAULT 0,
      favourite INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO items(id, list_id, name, canonical_name, quantity, unit, aisle_id, product_id, checked, detected_at, source, recipe_id, sort_key)
      SELECT id, list_id, name, canonical_name, quantity, unit, aisle_id, product_id, checked, detected_at, source, recipe_id, sort_key FROM old_items_v3;
    DROP TABLE old_items_v3;

    CREATE INDEX items_list_idx ON items(list_id);
    CREATE INDEX items_list_aisle_idx ON items(list_id, aisle_id);
    CREATE INDEX items_aisle_idx ON items(aisle_id);
    CREATE INDEX items_product_idx ON items(product_id);
    CREATE INDEX items_canonical_idx ON items(canonical_name);

    CREATE TABLE pantry_items (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))),
      name TEXT NOT NULL,
      canonical_name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'each',
      status TEXT NOT NULL DEFAULT 'in_stock' CONSTRAINT pantry_status_check CHECK(status IN ('in_stock', 'low', 'out')),
      expiry_date TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX pantry_canonical_idx ON pantry_items(canonical_name);
    CREATE INDEX pantry_status_idx ON pantry_items(status);

    CREATE TABLE purchase_history (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))),
      canonical_name TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'each',
      price_gbp REAL,
      store_id INTEGER REFERENCES stores(id) ON DELETE SET NULL,
      purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX purchase_history_canonical_idx ON purchase_history(canonical_name);
    CREATE INDEX purchase_history_date_idx ON purchase_history(purchased_at);

    CREATE TABLE barcode_cache (
      barcode TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      brand TEXT,
      quantity_label TEXT,
      category TEXT,
      image_url TEXT,
      source TEXT NOT NULL DEFAULT 'openfoodfacts',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE store_item_aisles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      canonical_name TEXT NOT NULL,
      aisle_label TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX store_item_aisles_store_idx ON store_item_aisles(store_id, canonical_name);
  `);
}

export function migrate(db: MigrationDatabase): void {
  db.execSync('PRAGMA foreign_keys = OFF');
  let inTransaction = false;
  try {
    db.execSync('BEGIN IMMEDIATE');
    inTransaction = true;
    const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version;
    if (version === undefined || version > migrations.length) {
      throw new Error(`Unsupported database version: ${version}`);
    }
    for (let i = version; i < migrations.length; i++) {
      if (i === 1) upgradeV2(db);
      else if (i === 2) upgradeV3(db);
      else if (i === 3) upgradeV4(db);
      else db.execSync(migrations[i]);
      db.execSync(`PRAGMA user_version = ${i + 1}`);
    }
    if (db.getFirstSync('PRAGMA foreign_key_check')) throw new Error('Migration produced invalid foreign keys');
    db.execSync('COMMIT');
    inTransaction = false;
  } catch (error) {
    if (inTransaction) db.execSync('ROLLBACK');
    throw error;
  } finally {
    db.execSync('PRAGMA foreign_keys = ON');
  }
}
