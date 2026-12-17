import type { items, lists } from '../db/schema';

export type ListRecord = typeof lists.$inferSelect;
export type ItemRecord = typeof items.$inferSelect;

export interface ListInput {
  name: string;
  storeId?: number | null;
}

export interface ItemInput {
  name: string;
  canonicalName?: string;
  quantity: number;
  unit: string;
  aisleId?: number | null;
}

export interface ListRepository {
  getLists(): ListRecord[];
  getList(id: string): ListRecord | null;
  createList(input: ListInput): ListRecord;
  updateList(id: string, input: ListInput): ListRecord | null;
  deleteList(id: string): boolean;
  getItems(listId: string): ItemRecord[];
  addItem(listId: string, input: ItemInput): ItemRecord | null;
  setItemChecked(listId: string, itemId: string, checked: boolean): boolean;
  deleteItem(listId: string, itemId: string): boolean;
}
