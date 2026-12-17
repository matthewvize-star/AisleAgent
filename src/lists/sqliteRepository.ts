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
  setItemChecked: (listId, itemId, checked) => getRepository().setItemChecked(listId, itemId, checked),
  deleteItem: (listId, itemId) => getRepository().deleteItem(listId, itemId),
};
