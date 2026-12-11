import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

after(async () => {
  await server.close();
});

test('App intègre Inventory et démarre sur un état de chargement', async () => {
  const module = await server.ssrLoadModule('/src/App.vue');
  const html = await renderToString(createSSRApp(module.default));

  assert.match(html, /Inventaire/);
  assert.match(html, /Chargement de l’inventaire/);
});

test('App propose la navigation entre inventaire, recettes et liste de courses', async () => {
  const module = await server.ssrLoadModule('/src/App.vue');
  const html = await renderToString(createSSRApp(module.default));

  assert.match(html, /aria-label="Navigation principale"/);
  assert.match(html, /Liste de courses/);
  assert.match(html, /Recettes/);
});
