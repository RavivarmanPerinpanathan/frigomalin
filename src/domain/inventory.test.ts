import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StockItem } from './types';
import { selectInStockItems } from './inventory';

function makeStockItem(
  id: string,
  expiresOn: string,
  location: StockItem['location'],
  status: StockItem['status'] = 'en-stock',
): StockItem {
  return {
    id,
    name: id,
    quantity: 1,
    unit: 'pièce',
    expiresOn,
    dateKind: 'DLC',
    location,
    status,
  };
}

test('trie les produits en stock par date croissante sans modifier le tableau original', () => {
  const items = [
    makeStockItem('latest', '2026-12-20', 'frigo'),
    makeStockItem('earliest', '2026-12-11', 'placard'),
    makeStockItem('middle', '2026-12-15', 'congélateur'),
  ];
  const originalItems = [...items];

  const result = selectInStockItems(items);

  assert.deepEqual(result.map(item => item.id), ['earliest', 'middle', 'latest']);
  assert.deepEqual(items, originalItems);
  assert.notStrictEqual(result, items);
});

test('filtre les produits en stock par frigo, congélateur ou placard', () => {
  const items = [
    makeStockItem('fridge-item', '2026-12-20', 'frigo'),
    makeStockItem('freezer-item', '2026-12-15', 'congélateur'),
    makeStockItem('pantry-item', '2026-12-11', 'placard'),
  ];

  assert.deepEqual(selectInStockItems(items, 'frigo').map(item => item.id), ['fridge-item']);
  assert.deepEqual(selectInStockItems(items, 'congélateur').map(item => item.id), ['freezer-item']);
  assert.deepEqual(selectInStockItems(items, 'placard').map(item => item.id), ['pantry-item']);
});

test('sans emplacement sélectionné, conserve tous les emplacements et trie par date', () => {
  const items = [
    makeStockItem('fridge-item', '2026-12-20', 'frigo'),
    makeStockItem('freezer-item', '2026-12-15', 'congélateur'),
    makeStockItem('pantry-item', '2026-12-11', 'placard'),
  ];

  assert.deepEqual(
    selectInStockItems(items).map(item => item.id),
    ['pantry-item', 'freezer-item', 'fridge-item'],
  );
});

test('retourne une liste vide pour un inventaire vide', () => {
  assert.deepEqual(selectInStockItems([]), []);
});

test('exclut les produits consommés et jetés de la liste en stock', () => {
  const items = [
    makeStockItem('active', '2026-12-20', 'frigo'),
    makeStockItem('consumed', '2026-12-11', 'frigo', 'consommé'),
    makeStockItem('discarded', '2026-12-15', 'placard', 'jeté'),
  ];

  assert.deepEqual(selectInStockItems(items).map(item => item.id), ['active']);
});
