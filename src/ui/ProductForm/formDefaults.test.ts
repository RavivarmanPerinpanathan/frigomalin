import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { OffProductCacheEntry } from '../../data/db';
import {
  applyProductSuggestion,
  parseSuggestedQuantity,
} from './formDefaults';

const suggestion: OffProductCacheEntry = {
  barcode: '3017620422003',
  name: 'Nutella',
  quantity: '400 g e',
  source: 'https://world.openfoodfacts.org/product/3017620422003',
  retrievedAt: '2026-12-11T00:00:00.000Z',
};

test('préremplit seulement les champs vides avec les valeurs vérifiables', () => {
  assert.deepEqual(
    applyProductSuggestion({
      name: '',
      quantity: '',
      unit: 'pièce',
      nameTouched: false,
      quantityTouched: false,
      unitTouched: false,
    }, suggestion),
    {
      name: 'Nutella',
      quantity: '400',
      unit: 'g',
      nameTouched: false,
      quantityTouched: false,
      unitTouched: false,
    },
  );
});

test('ne remplace pas une saisie déjà présente', () => {
  assert.deepEqual(
    applyProductSuggestion({
      name: 'Mon nom',
      quantity: '2',
      unit: 'L',
      nameTouched: false,
      quantityTouched: false,
      unitTouched: false,
    }, suggestion),
    {
      name: 'Mon nom',
      quantity: '2',
      unit: 'L',
      nameTouched: false,
      quantityTouched: false,
      unitTouched: false,
    },
  );
});

test('ignore les quantités Open Food Facts impossibles à mapper sans ambiguïté', () => {
  assert.equal(parseSuggestedQuantity('400 fl oz'), undefined);
  assert.equal(parseSuggestedQuantity('format familial'), undefined);
});

test('ne préremplit pas une quantité si l’unité a été choisie manuellement', () => {
  const result = applyProductSuggestion({
    name: '',
    quantity: '',
    unit: 'pièce',
    nameTouched: false,
    quantityTouched: false,
    unitTouched: true,
  }, suggestion);

  assert.equal(result.quantity, '');
  assert.equal(result.unit, 'pièce');
});
