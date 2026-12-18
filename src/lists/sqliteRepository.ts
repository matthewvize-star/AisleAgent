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
  getStores: () => getRepository().getStores(),
  getAisles: (storeId) => getRepository().getAisles(storeId),
  getProducts: (storeId) => getRepository().getProducts(storeId),
  upsertPlaceStore: (input) => getRepository().upsertPlaceStore(input),
  getLists: () => getRepository().getLists(),
  getList: (id) => getRepository().getList(id),
  createList: (input, initialItems) => getRepository().createList(input, initialItems),
  updateList: (id, input) => getRepository().updateList(id, input),
  remapListStore: (id, storeId) => getRepository().remapListStore(id, storeId),
  recordAisleCorrection: (storeId, productId, aisleId, userHash) => getRepository().recordAisleCorrection(storeId, productId, aisleId, userHash),
  correctItemAisle: (listId, itemId, aisleId, userHash) => getRepository().correctItemAisle(listId, itemId, aisleId, userHash),
  deleteList: (id) => getRepository().deleteList(id),
  getItems: (listId) => getRepository().getItems(listId),
  getItemAliases: (listId) => getRepository().getItemAliases(listId),
  createItemAlias: (listId, itemId, alias) => getRepository().createItemAlias(listId, itemId, alias),
  deleteItemAlias: (listId, itemId, aliasId) => getRepository().deleteItemAlias(listId, itemId, aliasId),
  addItem: (listId, input) => getRepository().addItem(listId, input),
  addItems: (listId, inputs) => getRepository().addItems(listId, inputs),
  updateItem: (listId, itemId, input) => getRepository().updateItem(listId, itemId, input),
  setItemChecked: (listId, itemId, checked) => getRepository().setItemChecked(listId, itemId, checked),
  deleteItem: (listId, itemId) => getRepository().deleteItem(listId, itemId),
};
