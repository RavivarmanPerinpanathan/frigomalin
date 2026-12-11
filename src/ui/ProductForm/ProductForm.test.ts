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

async function renderProductForm(): Promise<string> {
  const module = await server.ssrLoadModule('/src/ui/ProductForm/ProductForm.vue');
  return renderToString(createSSRApp(module.default, {
    saving: false,
    saveError: null,
  }));
}

test('le formulaire garde la saisie manuelle et ne préremplit pas la péremption', async () => {
  const html = await renderProductForm();

  assert.match(html, /Code-barres/);
  assert.match(html, /Rechercher le produit/);
  assert.match(html, /Saisir le code manuellement/);
  assert.match(html, /Démarrer le scan/);
  assert.match(html, /id="product-expires-on"[^>]*type="date"[^>]*required/);
  assert.match(html, /id="product-expires-on"[^>]*value=""/);
  assert.match(html, /Open Food Facts/);
});

test('le formulaire indique les données comme des suggestions à vérifier', async () => {
  const html = await renderProductForm();

  assert.match(html, /suggestions Open Food Facts sont indicatives/i);
  assert.match(html, /Vérifiez-les avant de les enregistrer/);
});
