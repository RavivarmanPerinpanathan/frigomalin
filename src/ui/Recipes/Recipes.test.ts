import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { StockItem } from '../../domain/types';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

after(async () => {
  await server.close();
});

function stockItem(id: string, name: string): StockItem {
  return {
    id,
    name,
    quantity: 1,
    unit: 'pièce',
    expiresOn: '2026-12-20',
    dateKind: 'DLC',
    location: 'frigo',
    status: 'en-stock',
  };
}

async function renderRecipes(stock: StockItem[] = []): Promise<string> {
  const module = await server.ssrLoadModule('/src/ui/Recipes/Recipes.vue');
  return renderToString(createSSRApp(module.default, {
    stock,
    today: '2026-12-11',
  }));
}

test('propose explicitement les ingrédients manquants sans quantité catalogue', async () => {
  const html = await renderRecipes();

  assert.match(html, /Recettes/);
  assert.match(html, /Ingrédients manquants/);
  assert.match(html, /quantité à préciser/);
  assert.match(html, /Ajouter les ingrédients manquants.*à la liste/);
  assert.doesNotMatch(html, /\b\d+\s*(?:g|kg|mL|L|pièce)\b/);
});

test('reconnaît les ingrédients disponibles avec la correspondance produit exacte existante', async () => {
  const html = await renderRecipes([
    stockItem('egg', 'Œuf'),
    stockItem('parsley', 'Persil'),
    stockItem('butter', 'Beurre'),
  ]);

  assert.match(html, /Tous les ingrédients sont disponibles/);
  assert.match(html, /Pâtes à la tomate/);
});
