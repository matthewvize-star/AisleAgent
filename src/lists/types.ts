import type { aisles, itemAliases, items, lists, products, stores } from '../db/schema';
import type { AisleResolution, StockStatus } from '../stores/provider';

export type ListRecord = typeof lists.$inferSelect;
export type ItemRecord = typeof items.$inferSelect;
export type ItemAliasRecord = typeof itemAliases.$inferSelect & { listId: string };
export type StoreRecord = typeof stores.$inferSelect;
export type AisleRecord = typeof aisles.$inferSelect;
export type ProductRecord = typeof products.$inferSelect;

export interface ListInput {
  name: string;
  storeId: number;
}

export interface ListUpdate {
  name?: string;
  storeId?: number;
}

export interface ItemInput {
  name: string;
  canonicalName?: string;
  quantity: number;
  unit: string;
  aisleId?: number | null;
  productId?: number | null;
  note?: string | null;
  source?: 'manual' | 'recipe' | 'voice';
  recipeId?: string | null;
}

export type ItemUpdate = Partial<ItemInput>;

export interface PlaceStoreInput {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  providerKey: string;
}

export interface RemappedItem {
  itemId: string;
  previousAisleId: number | null;
  previousProductId: number | null;
  /** Persisted product association, if verified. */
  productId: number | null;
  /** Name-only candidate, not saved until explicitly confirmed. */
  tentativeProductId: number | null;
  productMatch: 'same-product' | 'barcode' | 'name' | 'unknown';
  aisle: AisleResolution;
  /** Aisle suggestion for a name-only candidate, not saved. */
  tentativeAisle: AisleResolution | null;
  stock: StockStatus;
  /** null means the provider has no substitution data; [] means none are known. */
  substitutes: ProductRecord[] | null;
}

export interface StoreRemapResult {
  list: ListRecord;
  items: RemappedItem[];
}

export interface ListRepository {
  getStores(): StoreRecord[];
  getAisles(storeId: number): AisleRecord[];
  getProducts(storeId: number): ProductRecord[];
  upsertPlaceStore(input: PlaceStoreInput): StoreRecord;
  getLists(): ListRecord[];
  getList(id: string): ListRecord | null;
  createList(input: ListInput, initialItems?: ItemInput[]): ListRecord;
  updateList(id: string, input: ListUpdate): ListRecord | null;
  remapListStore(id: string, storeId: number): StoreRemapResult | null;
  recordAisleCorrection(storeId: number, productId: number, aisleId: number, userHash: string): void;
  correctItemAisle(listId: string, itemId: string, aisleId: number, userHash: string): ItemRecord | null;
  deleteList(id: string): boolean;
  getItems(listId: string): ItemRecord[];
  getItemAliases(listId: string): ItemAliasRecord[];
  createItemAlias(listId: string, itemId: string, alias: string): ItemAliasRecord | null;
  deleteItemAlias(listId: string, itemId: string, aliasId: number): boolean;
  addItem(listId: string, input: ItemInput): ItemRecord | null;
  addItems(listId: string, inputs: ItemInput[]): ItemRecord[] | null;
  updateItem(listId: string, itemId: string, input: ItemUpdate): ItemRecord | null;
  setItemChecked(listId: string, itemId: string, checked: boolean): boolean;
  deleteItem(listId: string, itemId: string): boolean;
}
