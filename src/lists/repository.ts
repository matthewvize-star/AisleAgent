import { and, eq, isNull, or, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { aisles, items, lists, products, stores } from '../db/schema';
import { seedAisles } from '../db/seed';
import type { ItemInput, ItemUpdate, ListRepository } from './types';

export function createListRepository(db: ExpoSQLiteDatabase): ListRepository {
  const requireStore = (storeId: number) => {
    if (!db.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId)).get()) {
      throw new Error('Store not found');
    }
  };
  const validateItem = (storeId: number | null, input: ItemInput | ItemUpdate) => {
    if (input.name !== undefined && !input.name.trim()) throw new Error('Item name is required');
    if (input.quantity !== undefined && (!Number.isFinite(input.quantity) || input.quantity <= 0)) {
      throw new Error('Quantity must be positive');
    }
    if (input.unit !== undefined && !input.unit.trim()) throw new Error('Unit is required');
    if (input.aisleId != null && (storeId == null || !db.select({ id: aisles.id }).from(aisles)
      .where(and(eq(aisles.id, input.aisleId), eq(aisles.storeId, storeId))).get())) {
      throw new Error('Aisle does not belong to list store');
    }
    if (input.productId != null && !db.select({ id: products.id }).from(products)
      .where(and(eq(products.id, input.productId), or(isNull(products.storeId), storeId == null ? sql`0` : eq(products.storeId, storeId)))).get()) {
      throw new Error('Product does not belong to list store');
    }
  };
  const addItem = (listId: string, input: ItemInput) => {
    const list = db.select().from(lists).where(eq(lists.id, listId)).get();
    if (!list) return null;
    validateItem(list.storeId, input);
    if (!input.name?.trim() || !input.unit?.trim() || !Number.isFinite(input.quantity) || input.quantity <= 0) {
      throw new Error('Valid item name, quantity and unit are required');
    }
    return db.insert(items).values({
      ...input, listId, canonicalName: input.canonicalName ?? input.name.trim().toLocaleLowerCase(),
    }).returning().get();
  };
  return {
    getStores: () => db.select().from(stores).orderBy(stores.id).all(),
    getAisles: (storeId) => db.select().from(aisles).where(eq(aisles.storeId, storeId)).orderBy(aisles.walkOrder, aisles.id).all(),
    getProducts: (storeId) => db.select().from(products).where(or(isNull(products.storeId), eq(products.storeId, storeId))).orderBy(products.name, products.id).all(),
    upsertPlaceStore: (input) => {
      if (!input.placeId.trim() || !input.name.trim() || !input.providerKey.trim() ||
          !Number.isFinite(input.lat) || Math.abs(input.lat) > 90 || !Number.isFinite(input.lng) || Math.abs(input.lng) > 180) {
        throw new Error('A valid place ID, name, provider and coordinates are required');
      }
      return db.transaction(() => {
        const existing = db.select().from(stores).where(eq(stores.placeId, input.placeId)).get();
        const store = existing ?? db.insert(stores).values(input).returning().get();
        if (!db.select({ id: aisles.id }).from(aisles).where(eq(aisles.storeId, store.id)).get()) {
          seedAisles.forEach((label, walkOrder) => db.insert(aisles).values({ storeId: store.id, label, walkOrder }).run());
        }
        return store;
      }, { behavior: 'immediate' });
    },
    getLists: () => db.select().from(lists).orderBy(sql`rowid`).all(),
    getList: (id) => db.select().from(lists).where(eq(lists.id, id)).get() ?? null,
    createList: (input, initialItems = []) => db.transaction(() => {
      if (!input.name?.trim()) throw new Error('List name is required');
      requireStore(input.storeId);
      const list = db.insert(lists).values(input).returning().get();
      initialItems.forEach((item) => addItem(list.id, item));
      return list;
    }, { behavior: 'immediate' }),
    updateList: (id, input) => db.transaction(() => {
      const existing = db.select().from(lists).where(eq(lists.id, id)).get();
      if (!existing) return null;
      if (input.name !== undefined && !input.name.trim()) throw new Error('List name is required');
      if (input.storeId !== undefined) {
        requireStore(input.storeId);
        if (existing.storeId !== input.storeId) {
          if (existing.storeId !== null) {
            throw new Error('Changing the store of an assigned list is not supported');
          }
          db.update(items).set({ aisleId: null, productId: null }).where(eq(items.listId, id)).run();
        }
      }
      if (input.name === undefined && input.storeId === undefined) return existing;
      return db.update(lists).set(input).where(eq(lists.id, id)).returning().get() ?? null;
    }, { behavior: 'immediate' }),
    deleteList: (id) => db.delete(lists).where(eq(lists.id, id)).run().changes > 0,
    getItems: (listId) => db.select().from(items).where(eq(items.listId, listId)).orderBy(items.sortKey, sql`rowid`).all(),
    addItem,
    updateItem: (listId, itemId, input) => {
      const list = db.select().from(lists).where(eq(lists.id, listId)).get();
      if (!list) return null;
      const item = db.select().from(items).where(and(eq(items.listId, listId), eq(items.id, itemId))).get();
      if (!item) return null;
      validateItem(list.storeId, input);
      if (!Object.values(input).some((value) => value !== undefined)) return item;
      const canonicalName = input.canonicalName ?? (input.name === undefined ? undefined : input.name.trim().toLocaleLowerCase());
      return db.update(items).set({ ...input, canonicalName }).where(and(eq(items.listId, listId), eq(items.id, itemId))).returning().get() ?? null;
    },
    setItemChecked: (listId, itemId, checked) => db.update(items).set({ checked })
      .where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
    deleteItem: (listId, itemId) => db.delete(items).where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
  };
}
