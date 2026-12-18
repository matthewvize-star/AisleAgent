import type { aisles, items, lists, products, stores } from '../db/schema';

export type ListRecord = typeof lists.$inferSelect;
export type ItemRecord = typeof items.$inferSelect;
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
}

export type ItemUpdate = Partial<ItemInput>;

export interface PlaceStoreInput {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  providerKey: string;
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
  deleteList(id: string): boolean;
  getItems(listId: string): ItemRecord[];
  addItem(listId: string, input: ItemInput): ItemRecord | null;
  updateItem(listId: string, itemId: string, input: ItemUpdate): ItemRecord | null;
  setItemChecked(listId: string, itemId: string, checked: boolean): boolean;
  deleteItem(listId: string, itemId: string): boolean;
}
