import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addShoppingListItem,
  createShoppingListItem,
  removeShoppingListItem,
  toggleShoppingListItem,
  updateShoppingListItem,
} from './shoppingList';
import type { ShoppingListItem } from './shoppingList';

function item(
  id: string,
  name: string,
  quantity: number | null,
  unit: ShoppingListItem['unit'],
  checked = false,
): ShoppingListItem {
  return { id, name, quantity, unit, checked };
}

test('crée un article manuel normalisé et décoché', () => {
  assert.deepEqual(
    createShoppingListItem({ id: 'a', name: '  Pommes  ', quantity: 3, unit: 'pièce' }),
    item('a', 'Pommes', 3, 'pièce'),
  );
});

test('refuse un nom vide, une quantité invalide ou une unité inconnue', () => {
  for (const quantity of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => createShoppingListItem({ id: 'bad', name: 'Pommes', quantity, unit: 'pièce' }),
      /quantité/i,
    );
  }
  assert.throws(
    () => createShoppingListItem({ id: 'bad', name: ' ', quantity: 1, unit: 'pièce' }),
    /nom/i,
  );
  assert.throws(
    () => createShoppingListItem({ id: 'bad', name: 'Pommes', quantity: 1, unit: 'sac' }),
    /unité/i,
  );
});

test('fusionne les noms accentués/casse/espaces identiques si unité, quantité et cochage sont compatibles', () => {
  const initial = [item('a', ' Café  moulu ', 250, 'g')];
  const result = addShoppingListItem(
    initial,
    item('b', 'cafe moulu', 50, 'g'),
  );

  assert.deepEqual(result, [item('a', 'Café moulu', 300, 'g')]);
  assert.deepEqual(initial, [item('a', ' Café  moulu ', 250, 'g')]);
});

test('ne fusionne ni unités différentes, ni états cochés différents, ni quantités connues et inconnues', () => {
  const initial = [item('a', 'Farine', 1, 'kg')];
  assert.equal(addShoppingListItem(initial, item('b', 'farine', 500, 'g')).length, 2);

  const checked = [item('c', 'Lait', 1, 'L', true)];
  assert.equal(addShoppingListItem(checked, item('d', 'lait', 1, 'L')).length, 2);

  const unknown = [item('e', 'Œuf', null, null)];
  assert.deepEqual(
    addShoppingListItem(unknown, item('f', 'oeuf', 2, 'pièce')),
    [item('e', 'Œuf', null, null), item('f', 'oeuf', 2, 'pièce')],
  );
});

test('fusionne deux quantités inconnues sans en inventer une', () => {
  assert.deepEqual(
    addShoppingListItem([item('a', 'Citron', null, null)], item('b', 'citron', null, null)),
    [item('a', 'Citron', null, null)],
  );
});

test('modifie un article en préservant son identité et son état', () => {
  const initial = [item('a', 'Lait', 1, 'L', true)];
  assert.deepEqual(
    updateShoppingListItem(initial, 'a', { name: 'Crème', quantity: 2, unit: 'L' }),
    [item('a', 'Crème', 2, 'L', true)],
  );
  assert.throws(
    () => updateShoppingListItem(initial, 'a', { quantity: 0 }),
    /quantité/i,
  );
});

test('coche/décoche, supprime et représente la liste vide sans muter les entrées', () => {
  const initial = [item('a', 'Pain', 1, 'pièce')];
  assert.deepEqual(toggleShoppingListItem(initial, 'a'), [item('a', 'Pain', 1, 'pièce', true)]);
  assert.deepEqual(toggleShoppingListItem(toggleShoppingListItem(initial, 'a'), 'a'), initial);
  assert.deepEqual(removeShoppingListItem(initial, 'a'), []);
  assert.deepEqual(removeShoppingListItem([], 'missing'), []);
  assert.deepEqual(initial, [item('a', 'Pain', 1, 'pièce')]);
});
