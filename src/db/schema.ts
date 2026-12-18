import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const uuidDefault = sql`(lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))))`;

export const stores = sqliteTable('stores', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chain: text('chain'),
  name: text('name').notNull(),
  lat: real('lat'),
  lng: real('lng'),
  placeId: text('place_id'),
  providerKey: text('provider_key'),
});

export const aisles = sqliteTable('aisles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storeId: integer('store_id').notNull().references(() => stores.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  walkOrder: integer('walk_order').notNull().default(0),
  aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
}, (table) => [index('aisles_store_walk_order_idx').on(table.storeId, table.walkOrder)]);

export const products = sqliteTable('products', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storeId: integer('store_id').references(() => stores.id, { onDelete: 'cascade' }),
  sku: text('sku'),
  name: text('name').notNull(),
  category: text('category'),
  barcode: text('barcode'),
  offId: text('off_id'),
  aisleId: integer('aisle_id').references(() => aisles.id, { onDelete: 'set null' }),
}, (table) => [
  index('products_store_name_idx').on(table.storeId, table.name),
  index('products_aisle_idx').on(table.aisleId),
]);

export const lists = sqliteTable('lists', {
  id: text('id').primaryKey().notNull().default(uuidDefault),
  name: text('name').notNull(),
  storeId: integer('store_id').references(() => stores.id, { onDelete: 'set null' }),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  completedAt: text('completed_at'),
}, (table) => [index('lists_store_idx').on(table.storeId)]);

export const items = sqliteTable('items', {
  id: text('id').primaryKey().notNull().default(uuidDefault),
  listId: text('list_id').notNull().references(() => lists.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  canonicalName: text('canonical_name').notNull(),
  quantity: real('quantity').notNull(),
  unit: text('unit').notNull(),
  note: text('note'),
  aisleId: integer('aisle_id').references(() => aisles.id, { onDelete: 'set null' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  checked: integer('checked', { mode: 'boolean' }).notNull().default(false),
  detectedAt: text('detected_at'),
  source: text('source', { enum: ['manual', 'recipe', 'voice'] }).notNull().default('manual'),
  recipeId: text('recipe_id'),
  sortKey: integer('sort_key').notNull().default(0),
}, (table) => [
  index('items_list_idx').on(table.listId),
  index('items_list_aisle_idx').on(table.listId, table.aisleId),
  index('items_aisle_idx').on(table.aisleId),
  index('items_product_idx').on(table.productId),
  check('items_checked_check', sql`${table.checked} in (0, 1)`),
  check('items_source_check', sql`${table.source} in ('manual', 'recipe', 'voice')`),
]);

export const itemAliases = sqliteTable('item_aliases', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  itemId: text('item_id').notNull().references(() => items.id, { onDelete: 'cascade' }),
  alias: text('alias').notNull(),
  normalized: text('normalized').notNull(),
}, (table) => [uniqueIndex('item_aliases_item_normalized_idx').on(table.itemId, table.normalized)]);

export const aisleCorrections = sqliteTable('aisle_corrections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storeId: integer('store_id').notNull().references(() => stores.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  aisleId: integer('aisle_id').notNull().references(() => aisles.id, { onDelete: 'cascade' }),
  userHash: text('user_hash').notNull(),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index('aisle_corrections_store_product_idx').on(table.storeId, table.productId),
  index('aisle_corrections_product_idx').on(table.productId),
  index('aisle_corrections_aisle_idx').on(table.aisleId),
]);
