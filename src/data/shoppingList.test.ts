import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StockItem } from '../domain/types';
import type { ShoppingListItem } from '../domain/shoppingList';
import { FrigoMalinDatabase } from './db';
import {
  addShoppingListItemToDatabase,
  addShoppingListItemsToDatabase,
  loadShoppingListItems,
  removeShoppingListItemFromDatabase,
  toggleShoppingListItemInDatabase,
  updateShoppingListItemInDatabase,
} from './shoppingList';

async function withDatabase(
  callback: (database: FrigoMalinDatabase) => Promise<void>,
): Promise<void> {
  const database = new FrigoMalinDatabase(`FrigoMalin-test-shopping-${crypto.randomUUID()}`);

  try {
    await callback(database);
  } finally {
    await database.delete();
  }
}

function makeItem(
  id: string,
  name: string,
  quantity: number | null,
  unit: ShoppingListItem['unit'],
  checked = false,
): ShoppingListItem {
  return { id, name, quantity, unit, checked };
}

test('ajoute une entrée et fusionne un doublon compatible dans une transaction', async () => {
  await withDatabase(async database => {
    await addShoppingListItemToDatabase(makeItem('one', 'Café', 250, 'g'), database);
    await addShoppingListItemToDatabase(makeItem('two', 'cafe', 50, 'g'), database);

    assert.deepEqual(await loadShoppingListItems(database), [makeItem('one', 'Café', 300, 'g')]);
  });
});

test('ajoute plusieurs ingrédients de recette sans quantité dans une seule transaction', async () => {
  await withDatabase(async database => {
    await addShoppingListItemsToDatabase([
      makeItem('ingredient-one', 'Pâtes', null, null),
      makeItem('ingredient-two', 'Tomate', null, null),
    ], database);

    assert.deepEqual(await loadShoppingListItems(database), [
      makeItem('ingredient-one', 'Pâtes', null, null),
      makeItem('ingredient-two', 'Tomate', null, null),
    ]);
    assert.equal(await database.stockItems.count(), 0);
  });
});

test('annule tous les ajouts groupés si un ingrédient échoue', async () => {
  await withDatabase(async database => {
    database.shoppingListItems.hook('creating', (_key, item) => {
      if (item.id === 'fail') {
        throw new Error('Écriture groupée simulée impossible');
      }
    });

    await assert.rejects(
      addShoppingListItemsToDatabase([
        makeItem('success', 'Pâtes', null, null),
        makeItem('fail', 'Tomate', null, null),
      ], database),
      /Écriture groupée simulée impossible/,
    );
    assert.equal(await database.shoppingListItems.count(), 0);
  });
});

test('modifie, coche/décoche, supprime et recharge les entrées persistées', async () => {
  await withDatabase(async database => {
    await addShoppingListItemToDatabase(makeItem('milk', 'Lait', 1, 'L'), database);
    await updateShoppingListItemInDatabase('milk', { quantity: 2 }, database);
    await toggleShoppingListItemInDatabase('milk', database);

    const reopened = new FrigoMalinDatabase(database.name);
    try {
      assert.deepEqual(
        await loadShoppingListItems(reopened),
        [makeItem('milk', 'Lait', 2, 'L', true)],
      );
    } finally {
      reopened.close();
    }

    await toggleShoppingListItemInDatabase('milk', database);
    assert.deepEqual(await loadShoppingListItems(database), [makeItem('milk', 'Lait', 2, 'L')]);
    await removeShoppingListItemFromDatabase('milk', database);
    assert.deepEqual(await loadShoppingListItems(database), []);
  });
});

test('propage les erreurs IndexedDB et annule une insertion échouée', async () => {
  await withDatabase(async database => {
    database.shoppingListItems.hook('creating', () => {
      throw new Error('Écriture simulée impossible');
    });

    await assert.rejects(
      addShoppingListItemToDatabase(makeItem('fail', 'Pain', 1, 'pièce'), database),
      /Écriture simulée impossible/,
    );
    assert.equal(await database.shoppingListItems.count(), 0);
  });
});

test('propage une erreur de lecture IndexedDB', async () => {
  await withDatabase(async database => {
    await addShoppingListItemToDatabase(makeItem('read-failure', 'Pain', 1, 'pièce'), database);
    database.shoppingListItems.hook('reading', () => {
      throw new Error('Lecture simulée impossible');
    });

    await assert.rejects(loadShoppingListItems(database), /Lecture simulée impossible/);
  });
});

test('la migration v3 conserve les produits et le cache de la version 2', async () => {
  const name = `FrigoMalin-test-shopping-migration-${crypto.randomUUID()}`;
  const legacyDatabase = new Dexie(name);
  legacyDatabase.version(1).stores({
    stockItems: 'id, expiresOn, location, status, barcode',
  });
  legacyDatabase.version(2).stores({
    stockItems: 'id, expiresOn, location, status, barcode',
    offProducts: 'barcode',
  });
  const stockItem: StockItem = {
    id: 'existing-stock',
    name: 'Produit conservé',
    quantity: 1,
    unit: 'pièce',
    expiresOn: '2026-12-14',
    dateKind: 'DLC',
    location: 'frigo',
    status: 'en-stock',
  };
  const cacheEntry = {
    barcode: '03017620422003',
    name: 'Produit en cache',
    source: 'https://world.openfoodfacts.org/product/03017620422003',
    retrievedAt: '2026-12-11T00:00:00.000Z',
  };

  try {
    await legacyDatabase.open();
    await legacyDatabase.table<StockItem, string>('stockItems').add(stockItem);
    await legacyDatabase.table('offProducts').add(cacheEntry);
    legacyDatabase.close();

    const upgradedDatabase = new FrigoMalinDatabase(name);
    try {
      assert.deepEqual(await upgradedDatabase.stockItems.toArray(), [stockItem]);
      assert.deepEqual(await upgradedDatabase.offProducts.toArray(), [cacheEntry]);
      assert.deepEqual(await loadShoppingListItems(upgradedDatabase), []);
    } finally {
      await upgradedDatabase.delete();
    }
  } finally {
    legacyDatabase.close();
  }
});
