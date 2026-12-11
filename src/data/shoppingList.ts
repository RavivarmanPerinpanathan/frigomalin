import {
  addShoppingListItem as addShoppingListItemToList,
  toggleShoppingListItem as toggleShoppingListItemInList,
  updateShoppingListItem as updateShoppingListItemInList,
} from '../domain/shoppingList';
import type {
  ShoppingListItem,
  ShoppingListItemChanges,
} from '../domain/shoppingList';
import { db, type FrigoMalinDatabase } from './db';

export function loadShoppingListItems(
  database: FrigoMalinDatabase = db,
): Promise<ShoppingListItem[]> {
  return database.shoppingListItems.toArray();
}

export async function addShoppingListItemToDatabase(
  item: ShoppingListItem,
  database: FrigoMalinDatabase = db,
): Promise<void> {
  return addShoppingListItemsToDatabase([item], database);
}

export async function addShoppingListItemsToDatabase(
  itemsToAdd: readonly ShoppingListItem[],
  database: FrigoMalinDatabase = db,
): Promise<void> {
  if (itemsToAdd.length === 0) {
    return;
  }

  await database.transaction('rw', database.shoppingListItems, async () => {
    let updatedItems = await database.shoppingListItems.toArray();
    for (const item of itemsToAdd) {
      updatedItems = addShoppingListItemToList(updatedItems, item);
    }

    await database.shoppingListItems.bulkPut(updatedItems);
  });
}

export async function updateShoppingListItemInDatabase(
  id: string,
  changes: ShoppingListItemChanges,
  database: FrigoMalinDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.shoppingListItems, async () => {
    const items = await database.shoppingListItems.toArray();
    const updatedItems = updateShoppingListItemInList(items, id, changes);
    await database.shoppingListItems.bulkPut(updatedItems);
  });
}

export async function toggleShoppingListItemInDatabase(
  id: string,
  database: FrigoMalinDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.shoppingListItems, async () => {
    const items = await database.shoppingListItems.toArray();
    const updatedItems = toggleShoppingListItemInList(items, id);
    await database.shoppingListItems.bulkPut(updatedItems);
  });
}

export function removeShoppingListItemFromDatabase(
  id: string,
  database: FrigoMalinDatabase = db,
): Promise<void> {
  return database.shoppingListItems.delete(id);
}
