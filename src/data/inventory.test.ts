import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StockItem } from '../domain/types';
import { FrigoMalinDatabase } from './db';
import { loadStockItems } from './inventory';

const item: StockItem = {
  id: 'inventory-persistence-test',
  name: 'Produit fictif',
  quantity: 1,
  unit: 'pièce',
  expiresOn: '2026-12-14',
  dateKind: 'DLC',
  location: 'frigo',
  status: 'en-stock',
};

test('les produits restent lisibles après fermeture et réouverture de la base', async () => {
  const database = new FrigoMalinDatabase('FrigoMalin-test-inventory-persistence');
  const reopenedDatabase = new FrigoMalinDatabase('FrigoMalin-test-inventory-persistence');

  try {
    await database.stockItems.add(item);
    database.close();

    assert.deepEqual(await loadStockItems(reopenedDatabase), [item]);
  } finally {
    database.close();
    await reopenedDatabase.delete();
  }
});

test('propage une erreur de lecture IndexedDB', async () => {
  const database = new FrigoMalinDatabase('FrigoMalin-test-inventory-read-error');
  database.stockItems.hook('reading', () => {
    throw new Error('Lecture simulée impossible');
  });

  try {
    await database.stockItems.add(item);

    await assert.rejects(loadStockItems(database), /Lecture simulée impossible/);
  } finally {
    await database.delete();
  }
});
