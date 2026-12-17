import { and, eq, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { items, lists } from '../db/schema';
import type { ListRepository } from './types';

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
        canonicalName: input.canonicalName ?? input.name.trim().toLocaleLowerCase(),
      }).returning().get();
    },
    setItemChecked: (listId, itemId, checked) => db.update(items).set({ checked })
      .where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
    deleteItem: (listId, itemId) => db.delete(items)
      .where(and(eq(items.listId, listId), eq(items.id, itemId))).run().changes > 0,
  };
}
