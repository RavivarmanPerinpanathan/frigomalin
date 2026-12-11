import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Inventory inclut son padding dans la largeur de l’écran', async () => {
  const css = await readFile(new URL('./Inventory.css', import.meta.url), 'utf8');

  assert.match(css, /box-sizing:\s*border-box/);
});
