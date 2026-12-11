import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { StockItem } from '../../domain/types';
import type { UrgencyStatus } from '../../domain/urgency';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
});

const badgeModule = await server.ssrLoadModule('/src/ui/BadgeUrgence/BadgeUrgence.vue');
const BadgeUrgence = badgeModule.default;

after(async () => {
  await server.close();
});

async function renderBadge(statut: UrgencyStatus): Promise<string> {
  return renderToString(createSSRApp(BadgeUrgence, { statut }));
}

test('BadgeUrgence affiche le libellé périmé reçu', async () => {
  const html = await renderBadge('perime');

  assert.match(html, /Périmé/);
  assert.match(html, /badge-urgence--perime/);
});

test('BadgeUrgence affiche le libellé bientôt reçu', async () => {
  const html = await renderBadge('bientot');

  assert.match(html, /À consommer bientôt/);
  assert.match(html, /badge-urgence--bientot/);
});

test('BadgeUrgence affiche le libellé disponible reçu', async () => {
  const html = await renderBadge('disponible');

  assert.match(html, /Disponible/);
  assert.match(html, /badge-urgence--disponible/);
});

test('le texte distingue les états et les couleurs utilisent des jetons au contraste AA', async () => {
  const css = await readFile(new URL('../BadgeUrgence/BadgeUrgence.css', import.meta.url), 'utf8');
  const tokens = await readFile(new URL('../tokens.css', import.meta.url), 'utf8');

  assert.match(css, /var\(--fm-color-on-error-container\)/);
  assert.match(css, /var\(--fm-color-on-tertiary-fixed-variant\)/);
  assert.match(css, /var\(--fm-color-on-secondary-container\)/);

  const pairs = [
    ['on-error-container', 'error-container'],
    ['on-tertiary-fixed-variant', 'tertiary-fixed'],
    ['on-secondary-container', 'secondary-container'],
  ] as const;

  for (const [foregroundName, backgroundName] of pairs) {
    const foreground = readToken(tokens, foregroundName);
    const background = readToken(tokens, backgroundName);
    assert.ok(contrastRatio(foreground, background) >= 4.5);
  }
});

test('le badge limite sa largeur pour rester dans son conteneur', async () => {
  const css = await readFile(new URL('../BadgeUrgence/BadgeUrgence.css', import.meta.url), 'utf8');

  assert.match(css, /max-width:\s*100%/);
});

test('StockItemCard affiche les données et transmet le statut sans recalculer les dates', async () => {
  const module = await server.ssrLoadModule('/src/ui/StockItemCard/StockItemCard.vue');
  const item: StockItem = {
    id: 'card-test',
    name: 'Produit fictif',
    quantity: 2,
    unit: 'pièce',
    expiresOn: '2026-12-11',
    dateKind: 'DLC',
    location: 'congélateur',
    status: 'en-stock',
  };
  const html = await renderToString(createSSRApp(module.default, {
    item,
    statutUrgence: 'disponible',
  }));

  assert.match(html, /Produit fictif/);
  assert.match(html, /2 pièce/);
  assert.match(html, /Congélateur/);
  assert.match(html, /datetime="2026-12-11"/);
  assert.match(html, /Disponible/);
});

function readToken(tokens: string, name: string): string {
  const match = new RegExp(`--fm-color-${name}:\\s*(#[\\da-fA-F]{6});`).exec(tokens);
  const color = match?.[1];
  if (!color) {
    throw new Error(`Jeton de couleur absent ou invalide : ${name}`);
  }
  return color;
}

function contrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

function relativeLuminance(color: string): number {
  return (
    0.2126 * linearChannel(color, 1) +
    0.7152 * linearChannel(color, 3) +
    0.0722 * linearChannel(color, 5)
  );
}

function linearChannel(color: string, offset: number): number {
  const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}
