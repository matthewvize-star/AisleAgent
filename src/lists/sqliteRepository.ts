import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { migrate } from '../db/migrations';
import { createListRepository } from './repository';
import type { ListRepository } from './types';

let repository: ListRepository | undefined;

function getRepository(): ListRepository {
  if (!repository) {
    const sqlite = openDatabaseSync('aislemate.db');
    migrate(sqlite);
    repository = createListRepository(drizzle(sqlite));
  }
  return repository;
}

export const listRepository: ListRepository = {
  getLists: () => getRepository().getLists(),
  getList: (id) => getRepository().getList(id),
  createList: (input) => getRepository().createList(input),
  updateList: (id, input) => getRepository().updateList(id, input),
  deleteList: (id) => getRepository().deleteList(id),
  getItems: (listId) => getRepository().getItems(listId),
  addItem: (listId, input) => getRepository().addItem(listId, input),
  updateItem: (listId, itemId, patch) => getRepository().updateItem(listId, itemId, patch),
  setItemChecked: (listId, itemId, checked) => getRepository().setItemChecked(listId, itemId, checked),
  deleteItem: (listId, itemId) => getRepository().deleteItem(listId, itemId),
  getPantryItems: () => getRepository().getPantryItems(),
  upsertPantryItem: (input) => getRepository().upsertPantryItem(input),
  deletePantryItem: (id) => getRepository().deletePantryItem(id),
  recordPurchase: (item) => getRepository().recordPurchase(item),
  getPurchaseHistory: (limit) => getRepository().getPurchaseHistory(limit),
  getCachedBarcode: (barcode) => getRepository().getCachedBarcode(barcode),
  cacheBarcode: (input) => getRepository().cacheBarcode(input),
  setStoreItemAisle: (storeId, canonicalName, aisleLabel, verified) => getRepository().setStoreItemAisle(storeId, canonicalName, aisleLabel, verified),
  getStoreItemAisles: (storeId) => getRepository().getStoreItemAisles(storeId),
};
