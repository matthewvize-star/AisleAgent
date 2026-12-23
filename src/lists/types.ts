import type { barcodeCache, items, lists, pantryItems, purchaseHistory, storeItemAisles } from '../db/schema';

export type ListRecord = typeof lists.$inferSelect;
export type ItemRecord = typeof items.$inferSelect;
export type PantryItemRecord = typeof pantryItems.$inferSelect;
export type PurchaseHistoryRecord = typeof purchaseHistory.$inferSelect;
export type BarcodeCacheRecord = typeof barcodeCache.$inferSelect;
export type StoreItemAisleRecord = typeof storeItemAisles.$inferSelect;

export type ItemSource = 'manual' | 'recipe' | 'voice' | 'barcode' | 'ocr' | 'pantry';
export type PantryStatus = 'in_stock' | 'low' | 'out';

export interface ListInput {
  name: string;
  storeId?: number | null;
  budgetGbp?: number | null;
}

export interface ItemInput {
  name: string;
  canonicalName?: string;
  quantity: number;
  unit: string;
  aisleId?: number | null;
  source?: ItemSource;
  note?: string | null;
  estimatedPriceGbp?: number | null;
  productCode?: string | null;
  aisleVerified?: boolean;
  favourite?: boolean;
}

export interface ItemPatch {
  name?: string;
  quantity?: number;
  unit?: string;
  aisleId?: number | null;
  note?: string | null;
  estimatedPriceGbp?: number | null;
  aisleVerified?: boolean;
  favourite?: boolean;
  sortKey?: number;
}

export interface PantryInput {
  name: string;
  quantity?: number;
  unit?: string;
  status?: PantryStatus;
  expiryDate?: string | null;
}

export interface BarcodeCacheInput {
  barcode: string;
  name: string;
  brand?: string | null;
  quantityLabel?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  source?: string;
}

export interface ListRepository {
  getLists(): ListRecord[];
  getList(id: string): ListRecord | null;
  createList(input: ListInput): ListRecord;
  updateList(id: string, input: ListInput): ListRecord | null;
  deleteList(id: string): boolean;
  getItems(listId: string): ItemRecord[];
  addItem(listId: string, input: ItemInput): ItemRecord | null;
  updateItem(listId: string, itemId: string, patch: ItemPatch): ItemRecord | null;
  setItemChecked(listId: string, itemId: string, checked: boolean): boolean;
  deleteItem(listId: string, itemId: string): boolean;
  getPantryItems(): PantryItemRecord[];
  upsertPantryItem(input: PantryInput): PantryItemRecord;
  deletePantryItem(id: string): boolean;
  recordPurchase(item: { name: string; canonicalName: string; quantity: number; unit: string; priceGbp?: number | null; storeId?: number | null }): PurchaseHistoryRecord;
  getPurchaseHistory(limit?: number): PurchaseHistoryRecord[];
  getCachedBarcode(barcode: string): BarcodeCacheRecord | null;
  cacheBarcode(input: BarcodeCacheInput): BarcodeCacheRecord;
  setStoreItemAisle(storeId: number, canonicalName: string, aisleLabel: string, verified?: boolean): StoreItemAisleRecord;
  getStoreItemAisles(storeId: number): StoreItemAisleRecord[];
}
