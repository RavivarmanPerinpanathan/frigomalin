import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StockItem } from '../domain/types';
import { FrigoMalinDatabase } from './db';
import { lookupProductByBarcode } from './off';

const barcode = '03017620422003';
const productResponse = {
  code: barcode,
  status: 1,
  status_verbose: 'product found',
  product: {
    code: barcode,
    product_name: 'Nutella',
    product_name_fr: 'Nutella',
    brands: 'Ferrero, Nutella',
    categories: 'Desserts',
    quantity: '400 g',
  },
};

async function withDatabase(
  callback: (database: FrigoMalinDatabase) => Promise<void>,
): Promise<void> {
  const database = new FrigoMalinDatabase(`FrigoMalin-test-off-${crypto.randomUUID()}`);

  try {
    await callback(database);
  } finally {
    await database.delete();
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('recherche un produit, préserve les zéros du code et met en cache la réponse validée', async () => {
  await withDatabase(async database => {
    let requestedUrl = '';
    const fetchImpl: typeof fetch = async (input, init) => {
      requestedUrl = String(input);
      assert.ok(init?.signal);
      return jsonResponse(productResponse);
    };

    const result = await lookupProductByBarcode(barcode, { database, fetchImpl });

    assert.equal(result.kind, 'found');
    if (result.kind !== 'found') {
      return;
    }

    assert.equal(result.cached, false);
    assert.equal(result.product.name, 'Nutella');
    assert.equal(result.product.quantity, '400 g');
    assert.equal(result.product.barcode, barcode);
    assert.match(requestedUrl, new RegExp(`/product/${barcode}\\.json\\?fields=`));
    assert.deepEqual(await database.offProducts.toArray(), [result.product]);
  });
});

test('un cache local est réutilisé et son ancienneté est indiquée', async () => {
  await withDatabase(async database => {
    await database.offProducts.put({
      barcode,
      name: 'Nutella',
      source: `https://world.openfoodfacts.org/product/${barcode}`,
      retrievedAt: '2026-01-01T00:00:00.000Z',
    });

    const result = await lookupProductByBarcode(barcode, {
      database,
      now: () => new Date('2026-12-11T00:00:00.000Z'),
      fetchImpl: async () => {
        assert.fail('Le cache doit éviter une requête réseau implicite.');
      },
    });

    assert.equal(result.kind, 'found');
    if (result.kind === 'found') {
      assert.equal(result.cached, true);
      assert.equal(result.stale, true);
    }
  });
});

test('une annulation demandée ne renvoie pas une entrée cache', async () => {
  await withDatabase(async database => {
    await database.offProducts.put({
      barcode,
      name: 'Nutella',
      source: `https://world.openfoodfacts.org/product/${barcode}`,
      retrievedAt: '2026-12-11T00:00:00.000Z',
    });
    const controller = new AbortController();
    controller.abort();

    const result = await lookupProductByBarcode(barcode, {
      database,
      signal: controller.signal,
      fetchImpl: async () => {
        assert.fail('Une recherche annulée ne doit pas contacter le réseau.');
      },
    });

    assert.deepEqual(result, { kind: 'cancelled' });
  });
});

test('un produit inconnu ne crée pas de cache', async () => {
  await withDatabase(async database => {
    const result = await lookupProductByBarcode(barcode, {
      database,
      fetchImpl: async () => jsonResponse({
        code: barcode,
        status: 0,
        status_verbose: 'product not found',
      }),
    });

    assert.deepEqual(result, { kind: 'not-found' });
    assert.equal(await database.offProducts.count(), 0);
  });
});

test('refuse une réponse trouvée dont le code ne correspond pas', async () => {
  await withDatabase(async database => {
    const result = await lookupProductByBarcode(barcode, {
      database,
      fetchImpl: async () => jsonResponse({
        ...productResponse,
        product: { ...productResponse.product, code: '0000000000000' },
      }),
    });

    assert.deepEqual(result, { kind: 'invalid-response' });
    assert.equal(await database.offProducts.count(), 0);
  });
});

test('une panne réseau laisse un résultat explicite pour le repli manuel', async () => {
  await withDatabase(async database => {
    const result = await lookupProductByBarcode(barcode, {
      database,
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    assert.deepEqual(result, { kind: 'offline' });
  });
});

test('interrompt la requête après le délai maximal configuré', async () => {
  await withDatabase(async database => {
    let requestSignal: AbortSignal | undefined;
    const result = await lookupProductByBarcode(barcode, {
      database,
      timeoutMs: 1,
      fetchImpl: async (_input, init) => {
        requestSignal = init?.signal ?? undefined;
        const response = new Response('{}');
        response.json = () => new Promise<unknown>(() => undefined);
        return response;
      },
    });

    assert.deepEqual(result, { kind: 'timeout' });
    assert.equal(requestSignal?.aborted, true);
  });
});

test('distingue l’annulation de la requête d’un délai dépassé', async () => {
  await withDatabase(async database => {
    const controller = new AbortController();
    const pending = lookupProductByBarcode(barcode, {
      database,
      signal: controller.signal,
      timeoutMs: 1_000,
      fetchImpl: async (_input, init) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        }, { once: true });
      }),
    });

    controller.abort();

    assert.deepEqual(await pending, { kind: 'cancelled' });
  });
});

test('rejette un code-barres invalide sans appeler le réseau', async () => {
  await withDatabase(async database => {
    const result = await lookupProductByBarcode('123', {
      database,
      fetchImpl: async () => {
        assert.fail('Un code-barres invalide ne doit pas déclencher de requête.');
      },
    });

    assert.deepEqual(result, { kind: 'invalid-code' });
  });
});

test('la version 2 ajoute le cache sans perdre les produits de la version 1', async () => {
  const name = `FrigoMalin-test-off-migration-${crypto.randomUUID()}`;
  const legacyDatabase = new Dexie(name);
  legacyDatabase.version(1).stores({
    stockItems: 'id, expiresOn, location, status, barcode',
  });
  const originalItem: StockItem = {
    id: 'existing',
    name: 'Produit existant',
    quantity: 1,
    unit: 'pièce',
    expiresOn: '2026-12-14',
    dateKind: 'DLC',
    location: 'frigo',
    status: 'en-stock',
  };

  try {
    await legacyDatabase.open();
    await legacyDatabase.table<StockItem, string>('stockItems').add(originalItem);
    legacyDatabase.close();

    const upgradedDatabase = new FrigoMalinDatabase(name);
    try {
      assert.deepEqual(await upgradedDatabase.stockItems.toArray(), [originalItem]);
      assert.deepEqual(await upgradedDatabase.offProducts.toArray(), []);
    } finally {
      await upgradedDatabase.delete();
    }
  } finally {
    legacyDatabase.close();
  }
});
