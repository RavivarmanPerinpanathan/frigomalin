import { db, type FrigoMalinDatabase, type OffProductCacheEntry } from './db';

const API_BASE_URL = 'https://world.openfoodfacts.org/api/v2/product/';
const PRODUCT_FIELDS = [
  'code',
  'status',
  'status_verbose',
  'product_name',
  'product_name_fr',
  'brands',
  'categories',
  'quantity',
].join(',');
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_TIMEOUT_MS = 5_000;

export type ProductLookupResult =
  | {
    kind: 'found';
    product: OffProductCacheEntry;
    cached: boolean;
    stale: boolean;
  }
  | { kind: 'not-found' }
  | { kind: 'invalid-code' }
  | { kind: 'invalid-response' }
  | { kind: 'offline' }
  | { kind: 'http-error'; status: number }
  | { kind: 'timeout' }
  | { kind: 'cancelled' };

export interface ProductLookupOptions {
  database?: FrigoMalinDatabase;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  forceRefresh?: boolean;
  timeoutMs?: number;
  now?: () => Date;
}

interface ApiProduct {
  code: string;
  product_name?: string;
  product_name_fr?: string;
  brands?: string;
  categories?: string;
  quantity?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalStringField(
  record: Record<string, unknown>,
  key: string,
): boolean {
  return record[key] === undefined || typeof record[key] === 'string';
}

function readProduct(value: unknown, barcode: string): ApiProduct | undefined {
  if (!isRecord(value) || value.code !== barcode) {
    return undefined;
  }

  const optionalFields = [
    'product_name',
    'product_name_fr',
    'brands',
    'categories',
    'quantity',
  ];
  if (!optionalFields.every(field => isOptionalStringField(value, field))) {
    return undefined;
  }

  return {
    code: barcode,
    ...(typeof value.product_name === 'string' ? { product_name: value.product_name } : {}),
    ...(typeof value.product_name_fr === 'string' ? { product_name_fr: value.product_name_fr } : {}),
    ...(typeof value.brands === 'string' ? { brands: value.brands } : {}),
    ...(typeof value.categories === 'string' ? { categories: value.categories } : {}),
    ...(typeof value.quantity === 'string' ? { quantity: value.quantity } : {}),
  };
}

function getStaleStatus(product: OffProductCacheEntry, now: Date): boolean {
  const retrievedAt = Date.parse(product.retrievedAt);

  return !Number.isFinite(retrievedAt) || now.getTime() - retrievedAt > CACHE_MAX_AGE_MS;
}

export async function lookupProductByBarcode(
  rawBarcode: string,
  options: ProductLookupOptions = {},
): Promise<ProductLookupResult> {
  const barcode = rawBarcode.trim();
  if (!/^\d{8,14}$/.test(barcode)) {
    return { kind: 'invalid-code' };
  }
  if (options.signal?.aborted) {
    return { kind: 'cancelled' };
  }

  const database = options.database ?? db;
  const now = options.now ?? (() => new Date());
  const cachedProduct = await database.offProducts.get(barcode);
  if (options.signal?.aborted) {
    return { kind: 'cancelled' };
  }

  if (cachedProduct && !options.forceRefresh) {
    return {
      kind: 'found',
      product: cachedProduct,
      cached: true,
      stale: getStaleStatus(cachedProduct, now()),
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = Math.min(
    MAX_TIMEOUT_MS,
    Math.max(0, Number.isFinite(options.timeoutMs) ? options.timeoutMs ?? MAX_TIMEOUT_MS : MAX_TIMEOUT_MS),
  );
  const forwardAbort = (): void => controller.abort();
  options.signal?.addEventListener('abort', forwardAbort, { once: true });
  let removeAbortListener: (() => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    const rejectOnAbort = (): void => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    if (controller.signal.aborted) {
      rejectOnAbort();
    } else {
      controller.signal.addEventListener('abort', rejectOnAbort, { once: true });
      removeAbortListener = () => controller.signal.removeEventListener('abort', rejectOnAbort);
    }
  });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const url = new URL(`${API_BASE_URL}${encodeURIComponent(barcode)}.json`);
    url.searchParams.set('fields', PRODUCT_FIELDS);

    let response: Response;
    try {
      response = await Promise.race([
        fetchImpl(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }),
        abortPromise,
      ]);
    } catch {
      if (timedOut) {
        return { kind: 'timeout' };
      }
      if (options.signal?.aborted) {
        return { kind: 'cancelled' };
      }
      return { kind: 'offline' };
    }

    if (!response.ok) {
      return { kind: 'http-error', status: response.status };
    }

    let payload: unknown;
    try {
      payload = await Promise.race([response.json(), abortPromise]);
    } catch {
      if (timedOut) {
        return { kind: 'timeout' };
      }
      if (options.signal?.aborted) {
        return { kind: 'cancelled' };
      }
      return { kind: 'invalid-response' };
    }

    if (!isRecord(payload) || payload.code !== barcode) {
      return { kind: 'invalid-response' };
    }
    if (payload.status === 0) {
      return { kind: 'not-found' };
    }
    if (payload.status !== 1) {
      return { kind: 'invalid-response' };
    }

    const apiProduct = readProduct(payload.product, barcode);
    if (!apiProduct) {
      return { kind: 'invalid-response' };
    }

    const source = `${url.origin}/product/${encodeURIComponent(barcode)}`;
    const product: OffProductCacheEntry = {
      barcode,
      ...(apiProduct.product_name_fr?.trim()
        ? { name: apiProduct.product_name_fr.trim() }
        : apiProduct.product_name?.trim()
          ? { name: apiProduct.product_name.trim() }
          : {}),
      ...(apiProduct.brands?.trim() ? { brands: apiProduct.brands.trim() } : {}),
      ...(apiProduct.categories?.trim() ? { categories: apiProduct.categories.trim() } : {}),
      ...(apiProduct.quantity?.trim() ? { quantity: apiProduct.quantity.trim() } : {}),
      source,
      retrievedAt: now().toISOString(),
    };

    await database.offProducts.put(product);

    return {
      kind: 'found',
      product,
      cached: false,
      stale: false,
    };
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', forwardAbort);
    removeAbortListener?.();
  }
}
