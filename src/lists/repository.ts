import { and, desc, eq, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { barcodeCache, items, lists, pantryItems, purchaseHistory, storeItemAisles } from '../db/schema';
import type { ListRepository } from './types';

function canonicalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function createListRepository(db: ExpoSQLiteDatabase): ListRepository {
  return {
    getLists: () => db.select().from(lists).orderBy(sql`rowid`).all(),
    getList: (id) => db.select().from(lists).where(eq(lists.id, id)).get() ?? null,
    createList: (input) => db.insert(lists).values(input).returning().get(),
    updateList: (id, input) => db.update(lists)
      .set(input)
      .where(eq(lists.id, id)).returning().get() ?? null,
    deleteList: (id) => db.delete(lists).where(eq(lists.id, id)).run().changes > 0,
    getItems: (listId) => db.select().from(items)
      .where(eq(items.listId, listId)).orderBy(items.sortKey, sql`rowid`).all(),
    addItem: (listId, input) => {
      if (!db.select({ id: lists.id }).from(lists).where(eq(lists.id, listId)).get()) return null;
      return db.insert(items).values({
        ...input,
        listId,
        canonicalName: input.canonicalName ?? canonicalize(input.name),
      }).returning().get();
    },
    updateItem: (listId, itemId, patch) => {
      const next = {
        ...patch,
        ...(patch.name !== undefined ? { canonicalName: canonicalize(patch.name) } : {}),
      };
      return db.update(items).set(next)
        .where(and(eq(items.listId, listId), eq(items.id, itemId))).returning().get() ?? null;
    },
    setItemChecked: (listId, itemId, checked) => db.update(items).set({ checked })
      .where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
    deleteItem: (listId, itemId) => db.delete(items)
      .where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
    getPantryItems: () => db.select().from(pantryItems).orderBy(pantryItems.name).all(),
    upsertPantryItem: (input) => {
      const canonicalName = canonicalize(input.name);
      const existing = db.select().from(pantryItems).where(eq(pantryItems.canonicalName, canonicalName)).get();
      if (existing) {
        return db.update(pantryItems).set({
          name: input.name.trim(),
          quantity: input.quantity ?? existing.quantity,
          unit: input.unit ?? existing.unit,
          status: input.status ?? existing.status,
          expiryDate: input.expiryDate === undefined ? existing.expiryDate : input.expiryDate,
          updatedAt: sql`CURRENT_TIMESTAMP`,
        }).where(eq(pantryItems.id, existing.id)).returning().get();
      }
      return db.insert(pantryItems).values({
        name: input.name.trim(),
        canonicalName,
        quantity: input.quantity ?? 1,
        unit: input.unit ?? 'each',
        status: input.status ?? 'in_stock',
        expiryDate: input.expiryDate ?? null,
      }).returning().get();
    },
    deletePantryItem: (id) => db.delete(pantryItems).where(eq(pantryItems.id, id)).run().changes > 0,
    recordPurchase: (item) => db.insert(purchaseHistory).values({
      name: item.name,
      canonicalName: item.canonicalName || canonicalize(item.name),
      quantity: item.quantity,
      unit: item.unit,
      priceGbp: item.priceGbp ?? null,
      storeId: item.storeId ?? null,
    }).returning().get(),
    getPurchaseHistory: (limit = 100) => db.select().from(purchaseHistory)
      .orderBy(desc(purchaseHistory.purchasedAt)).limit(limit).all(),
    getCachedBarcode: (barcode) => db.select().from(barcodeCache)
      .where(eq(barcodeCache.barcode, barcode)).get() ?? null,
    cacheBarcode: (input) => db.insert(barcodeCache).values({
      barcode: input.barcode,
      name: input.name,
      brand: input.brand ?? null,
      quantityLabel: input.quantityLabel ?? null,
      category: input.category ?? null,
      imageUrl: input.imageUrl ?? null,
      source: input.source ?? 'openfoodfacts',
    }).onConflictDoUpdate({
      target: barcodeCache.barcode,
      set: {
        name: input.name,
        brand: input.brand ?? null,
        quantityLabel: input.quantityLabel ?? null,
        category: input.category ?? null,
        imageUrl: input.imageUrl ?? null,
        source: input.source ?? 'openfoodfacts',
        updatedAt: sql`CURRENT_TIMESTAMP`,
      },
    }).returning().get(),
    setStoreItemAisle: (storeId, canonicalName, aisleLabel, verified = true) => {
      const normalized = canonicalize(canonicalName);
      const existing = db.select().from(storeItemAisles)
        .where(and(eq(storeItemAisles.storeId, storeId), eq(storeItemAisles.canonicalName, normalized))).get();
      if (existing) {
        return db.update(storeItemAisles).set({ aisleLabel, verified, updatedAt: sql`CURRENT_TIMESTAMP` })
          .where(eq(storeItemAisles.id, existing.id)).returning().get();
      }
      return db.insert(storeItemAisles).values({ storeId, canonicalName: normalized, aisleLabel, verified }).returning().get();
    },
    getStoreItemAisles: (storeId) => db.select().from(storeItemAisles)
      .where(eq(storeItemAisles.storeId, storeId)).all(),
  };
}
