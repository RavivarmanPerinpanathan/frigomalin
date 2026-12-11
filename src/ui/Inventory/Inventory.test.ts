import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { StockItem } from '../../domain/types';
import { selectInStockItems } from '../../domain/inventory';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

after(async () => {
  await server.close();
});

function makeItem(id: string, expiresOn: string, location: StockItem['location']): StockItem {
  return {
    id,
    name: id,
    quantity: 1,
    unit: 'pièce',
    expiresOn,
    dateKind: 'DLC',
    location,
    status: 'en-stock',
  };
}

async function renderInventory(props: Record<string, unknown> = {}): Promise<string> {
  const module = await server.ssrLoadModule('/src/ui/Inventory/Inventory.vue');
  return renderToString(createSSRApp(module.default, {
    entries: [],
    location: '',
    loading: false,
    error: null,
    ...props,
  }));
}

test('Inventory annonce son état de chargement', async () => {
  const html = await renderInventory({ loading: true });

  assert.match(html, /role="status"/);
  assert.match(html, /Chargement de l’inventaire/);
});

test('Inventory distingue une erreur de lecture de la liste vide', async () => {
  const html = await renderInventory({ error: 'Lecture IndexedDB impossible' });

  assert.match(html, /role="alert"/);
  assert.match(html, /Impossible de charger l’inventaire/);
  assert.doesNotMatch(html, /Aucun produit en stock/);
  assert.match(html, /Réessayer/);
});

test('Inventory affiche un état vide', async () => {
  const html = await renderInventory();

  assert.match(html, /Aucun produit en stock/);
  assert.match(html, /Ajouter un produit/);
});

test('Inventory propose tous les emplacements et conserve le filtre sélectionné', async () => {
  const html = await renderInventory({ location: 'congélateur' });

  assert.match(html, /Tous les emplacements/);
  assert.match(html, /value="frigo"/);
  assert.match(html, /value="congélateur"[^>]*selected/);
  assert.match(html, /value="placard"/);
});

test('Inventory expose une option vide pour réinitialiser le filtre', async () => {
  const html = await renderInventory({ location: '' });

  assert.match(html, /<option value=""[^>]*selected[^>]*>Tous les emplacements<\/option>/);
});

test('Inventory rend les produits dans l’ordre fourni par le tri métier', async () => {
  const items = [
    makeItem('Produit tardif', '2026-12-20', 'frigo'),
    makeItem('Produit proche', '2026-12-12', 'placard'),
    makeItem('Produit intermédiaire', '2026-12-15', 'congélateur'),
  ];
  const entries = selectInStockItems(items).map(item => ({
    item,
    statutUrgence: 'bientot',
  }));
  const html = await renderInventory({ entries });

  assert.ok(html.indexOf('Produit proche') < html.indexOf('Produit intermédiaire'));
  assert.ok(html.indexOf('Produit intermédiaire') < html.indexOf('Produit tardif'));
  assert.match(html, /À consommer bientôt/);
});
