import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUrgencyStatus } from './urgency';

test('une date antérieure à aujourd’hui est périmée', () => {
  assert.equal(getUrgencyStatus('2026-12-10', '2026-12-11'), 'perime');
});

test('aujourd’hui et les trois jours calendaires suivants sont bientôt', () => {
  assert.equal(getUrgencyStatus('2026-12-11', '2026-12-11'), 'bientot');
  assert.equal(getUrgencyStatus('2026-12-14', '2026-12-11'), 'bientot');
});

test('une date au-delà de J+3 est disponible', () => {
  assert.equal(getUrgencyStatus('2026-12-15', '2026-12-11'), 'disponible');
});

test('le calcul franchit les fins de mois et années en dates civiles', () => {
  assert.equal(getUrgencyStatus('2027-01-01', '2026-12-29'), 'bientot');
  assert.equal(getUrgencyStatus('2024-02-29', '2024-02-26'), 'bientot');
  assert.equal(getUrgencyStatus('2024-03-02', '2024-02-27'), 'disponible');
});

test('les dates civiles invalides sont refusées', () => {
  assert.throws(() => getUrgencyStatus('2026-02-30', '2026-02-27'), RangeError);
  assert.throws(() => getUrgencyStatus('2026-03-01', '2026-02-30'), RangeError);
});
