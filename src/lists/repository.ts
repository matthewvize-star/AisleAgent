import { and, eq, isNull, or, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { aisleCorrections, aisles, itemAliases, items, lists, products, stores } from '../db/schema';
import { normalizeDetectionText } from '../detection/matching';
import { seedAisles } from '../db/seed';
import { GenericStoreProvider, TescoStoreProvider, normalizeProductName } from '../stores/provider';
import type { ProviderData, StoreProvider } from '../stores/provider';
import type { ItemInput, ItemUpdate, ListRepository, StoreRecord } from './types';

export function createListRepository(db: ExpoSQLiteDatabase, providerFactory?: (store: StoreRecord, data: ProviderData) => StoreProvider): ListRepository {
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
  const getProvider = (store: StoreRecord) => {
    const storeAisles = db.select().from(aisles).where(eq(aisles.storeId, store.id)).orderBy(aisles.walkOrder, aisles.id).all();
    const storeProducts = db.select().from(products).where(or(isNull(products.storeId), eq(products.storeId, store.id))).all();
    const corrections = new Map<number, number>();
    for (const correction of db.select().from(aisleCorrections).where(eq(aisleCorrections.storeId, store.id)).orderBy(aisleCorrections.id).all()) {
      corrections.set(correction.productId, correction.aisleId);
    }
    const data = { aisles: storeAisles, products: storeProducts, corrections };
    return { data, provider: providerFactory?.(store, data) ?? (store.providerKey === 'offline:tesco' || store.chain?.toLowerCase() === 'tesco'
      ? new TescoStoreProvider(data) : new GenericStoreProvider(data)) };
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
          if (db.select({ id: items.id }).from(items).where(and(eq(items.listId, id), or(sql`${items.aisleId} IS NOT NULL`, sql`${items.productId} IS NOT NULL`))).get()) {
            throw new Error('Use remapListStore to preserve and review item associations');
          }
        }
      }
      if (input.name === undefined && input.storeId === undefined) return existing;
      return db.update(lists).set(input).where(eq(lists.id, id)).returning().get() ?? null;
    }, { behavior: 'immediate' }),
    remapListStore: (id, storeId) => db.transaction(() => {
      const list = db.select().from(lists).where(eq(lists.id, id)).get();
      if (!list) return null;
      const store = db.select().from(stores).where(eq(stores.id, storeId)).get();
      if (!store) throw new Error('Store not found');
      const { provider, data } = getProvider(store);
      const available = new Map(data.products.map((product) => [product.id, product]));
      const result = db.select().from(items).where(eq(items.listId, id)).orderBy(items.sortKey, sql`rowid`).all().map((item) => {
        const oldProduct = item.productId == null ? null : db.select().from(products).where(eq(products.id, item.productId)).get() ?? null;
        const matchName = normalizeProductName(oldProduct?.name ?? item.canonicalName);
        const candidates = provider.searchProducts(oldProduct?.name ?? item.canonicalName)
          .filter((p) => available.has(p.id) && normalizeProductName(p.name) === matchName)
          .filter((p) => !oldProduct?.barcode || !available.get(p.id)?.barcode || oldProduct.barcode === available.get(p.id)?.barcode);
        const unique = [...new Map(candidates.map((p) => [p.id, available.get(p.id)!])).values()];
        const sameProduct = item.productId == null ? undefined : available.get(item.productId);
        const barcodeMatches = oldProduct?.barcode ? data.products.filter((p) => p.barcode === oldProduct.barcode) : [];
        const product = sameProduct ?? (barcodeMatches.length === 1 ? barcodeMatches[0] : null)
          ?? (barcodeMatches.length === 0 && unique.length === 1 ? unique[0] : null);
        const productMatch = !product ? 'unknown' as const : sameProduct ? 'same-product' as const
          : barcodeMatches.length === 1 ? 'barcode' as const : 'name' as const;
        const resolvedAisle = provider.resolveAisle(product);
        if (!product && resolvedAisle.aisleId != null) throw new Error('Provider resolved an unidentified product');
        if (resolvedAisle.aisleId != null && !data.aisles.some((a) => a.id === resolvedAisle.aisleId)) throw new Error('Provider returned an aisle outside the target store');
        const verifiedProduct = productMatch === 'name' ? null : product;
        const aisle = productMatch === 'name' ? { aisleId: null, source: 'unknown' as const } : resolvedAisle;
        const reportedStock = productMatch === 'name'
          ? { status: 'unknown' as const, substituteProductIds: null }
          : provider.stocks(product);
        if (!['stocked', 'unstocked', 'unknown'].includes(reportedStock.status)) throw new Error('Invalid stock status');
        if (!product && reportedStock.status !== 'unknown') throw new Error('Provider reported stock for an unidentified product');
        const stock = reportedStock;
        const substitutes = stock.substituteProductIds === null ? null : stock.substituteProductIds.map((productId) => {
          const substitute = available.get(productId);
          if (!substitute || substitute.id === product?.id || provider.stocks(substitute).status !== 'stocked') {
            throw new Error('Provider returned an invalid or unverified substitute');
          }
          return substitute;
        });
        db.update(items).set({ aisleId: aisle.aisleId, productId: verifiedProduct?.id ?? null })
          .where(and(eq(items.listId, id), eq(items.id, item.id))).run();
        return { itemId: item.id, previousAisleId: item.aisleId, previousProductId: item.productId,
          productId: verifiedProduct?.id ?? null, tentativeProductId: productMatch === 'name' ? product!.id : null,
          productMatch, aisle, tentativeAisle: productMatch === 'name' ? resolvedAisle : null, stock: stock.status, substitutes };
      });
      const updated = db.update(lists).set({ storeId }).where(eq(lists.id, id)).returning().get();
      return { list: updated, items: result };
    }, { behavior: 'immediate' }),
    recordAisleCorrection: (storeId, productId, aisleId, userHash) => {
      if (!userHash.trim()) throw new Error('User hash is required');
      requireStore(storeId);
      validateItem(storeId, { productId, aisleId });
      db.transaction(() => {
        const existing = db.select().from(aisleCorrections).where(and(
          eq(aisleCorrections.storeId, storeId), eq(aisleCorrections.productId, productId),
          eq(aisleCorrections.userHash, userHash),
        )).get();
        if (existing) db.update(aisleCorrections).set({ aisleId, createdAt: sql`CURRENT_TIMESTAMP` })
          .where(eq(aisleCorrections.id, existing.id)).run();
        else db.insert(aisleCorrections).values({ storeId, productId, aisleId, userHash }).run();
      }, { behavior: 'immediate' });
    },
    correctItemAisle: (listId, itemId, aisleId, userHash) => db.transaction(() => {
      if (!userHash.trim()) throw new Error('User hash is required');
      const list = db.select().from(lists).where(eq(lists.id, listId)).get();
      const item = db.select().from(items).where(and(eq(items.id, itemId), eq(items.listId, listId))).get();
      if (!list || !item) return null;
      if (list.storeId == null || item.productId == null) throw new Error('A store-linked product is required for an aisle correction');
      validateItem(list.storeId, { productId: item.productId, aisleId });
      const existing = db.select().from(aisleCorrections).where(and(
        eq(aisleCorrections.storeId, list.storeId), eq(aisleCorrections.productId, item.productId),
        eq(aisleCorrections.userHash, userHash),
      )).get();
      if (existing) db.update(aisleCorrections).set({ aisleId, createdAt: sql`CURRENT_TIMESTAMP` })
        .where(eq(aisleCorrections.id, existing.id)).run();
      else db.insert(aisleCorrections).values({ storeId: list.storeId, productId: item.productId, aisleId, userHash }).run();
      return db.update(items).set({ aisleId }).where(and(eq(items.id, itemId), eq(items.listId, listId))).returning().get() ?? null;
    }, { behavior: 'immediate' }),
    deleteList: (id) => db.delete(lists).where(eq(lists.id, id)).run().changes > 0,
    getItems: (listId) => db.select().from(items).where(eq(items.listId, listId)).orderBy(items.sortKey, sql`rowid`).all(),
    getItemAliases: (listId) => db.select({
      id: itemAliases.id, itemId: itemAliases.itemId, alias: itemAliases.alias,
      normalized: itemAliases.normalized, listId: items.listId,
    }).from(itemAliases).innerJoin(items, eq(itemAliases.itemId, items.id))
      .where(eq(items.listId, listId)).orderBy(itemAliases.id).all(),
    createItemAlias: (listId, itemId, value) => db.transaction(() => {
      if (!db.select({ id: items.id }).from(items).where(and(eq(items.id, itemId), eq(items.listId, listId))).get()) return null;
      const alias = value.trim().replace(/\s+/g, ' ');
      const normalized = normalizeDetectionText(alias);
      if (!normalized) throw new Error('Alias must contain letters or numbers');
      if (db.select({ id: itemAliases.id }).from(itemAliases).where(and(eq(itemAliases.itemId, itemId), eq(itemAliases.normalized, normalized))).get()) {
        throw new Error('This alias already exists for the item');
      }
      return { ...db.insert(itemAliases).values({ itemId, alias, normalized }).returning().get(), listId };
    }, { behavior: 'immediate' }),
    deleteItemAlias: (listId, itemId, aliasId) => {
      if (!db.select({ id: items.id }).from(items).where(and(eq(items.id, itemId), eq(items.listId, listId))).get()) return false;
      return db.delete(itemAliases).where(and(eq(itemAliases.id, aliasId), eq(itemAliases.itemId, itemId))).run().changes > 0;
    },
    addItem,
    addItems: (listId, inputs) => db.transaction(() => {
      if (!db.select({ id: lists.id }).from(lists).where(eq(lists.id, listId)).get()) return null;
      return inputs.map((input) => {
        const added = addItem(listId, input);
        if (!added) throw new Error('The list could not be updated. Please try again.');
        return added;
      });
    }, { behavior: 'immediate' }),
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
