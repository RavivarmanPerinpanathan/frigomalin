import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { ShoppingListItem } from '../../domain/shoppingList';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

after(async () => {
  await server.close();
});

async function renderShoppingList(props: Record<string, unknown> = {}): Promise<string> {
  const module = await server.ssrLoadModule('/src/ui/ShoppingList/ShoppingList.vue');
  return renderToString(createSSRApp(module.default, {
    items: [],
    loading: false,
    error: null,
    saving: false,
    saveError: null,
    ...props,
  }));
}

function item(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'milk',
    name: 'Lait',
    quantity: 1,
    unit: 'L',
    checked: false,
    ...overrides,
  };
}

test('annonce le chargement sans afficher un faux état vide', async () => {
  const html = await renderShoppingList({ loading: true });

  assert.match(html, /aria-busy="true"/);
  assert.match(html, /role="status"/);
  assert.match(html, /Chargement de la liste de courses/);
  assert.doesNotMatch(html, /Liste de courses vide/);
});

test('annonce une erreur de stockage distincte de la liste vide et permet de réessayer', async () => {
  const html = await renderShoppingList({ error: 'Lecture impossible' });

  assert.match(html, /role="alert"/);
  assert.match(html, /Impossible de charger la liste de courses/);
  assert.match(html, /Réessayer/);
  assert.doesNotMatch(html, /Liste de courses vide/);
});

test('affiche l’état vide et le formulaire manuel avec des champs nommés', async () => {
  const html = await renderShoppingList();

  assert.match(html, /Liste de courses vide/);
  assert.match(html, /Ajouter un article/);
  assert.match(html, /for="shopping-name"/);
  assert.match(html, /for="shopping-quantity"/);
  assert.match(html, /for="shopping-unit"/);
});

test('affiche une quantité inconnue sans en inventer et des actions accessibles', async () => {
  const html = await renderShoppingList({
    items: [
      item({ id: 'unknown', name: 'Tomates', quantity: null, unit: null }),
      item({ id: 'checked', name: 'Pain', checked: true }),
    ],
  });

  assert.match(html, /Tomates/);
  assert.match(html, /quantité à préciser/);
  assert.match(html, /Marquer Tomates comme acheté/);
  assert.match(html, /Décocher Pain/);
  assert.match(html, /Modifier Tomates/);
  assert.match(html, /Supprimer Pain/);
});

test('annonce les erreurs de saisie et de sauvegarde', async () => {
  const html = await renderShoppingList({ saveError: 'Écriture impossible' });

  assert.match(html, /Écriture impossible/);
  assert.match(html, /role="alert"/);
});
