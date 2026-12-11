import Dexie, { type Table } from 'dexie';
import type { StockItem } from '../domain/types';

export interface OffProductCacheEntry {
  barcode: string;
  name?: string;
  brands?: string;
  categories?: string;
  quantity?: string;
  source: string;
  retrievedAt: string;
}

export class FrigoMalinDatabase extends Dexie {
  stockItems!: Table<StockItem, string>;
  offProducts!: Table<OffProductCacheEntry, string>;

  constructor(name = 'FrigoMalin') {
    super(name);
    this.version(1).stores({
      stockItems: 'id, expiresOn, location, status, barcode',
    });
    this.version(2).stores({
      stockItems: 'id, expiresOn, location, status, barcode',
      offProducts: 'barcode',
    });
  }
}

// Déclarer la base ne l’ouvre pas et n’insère aucune donnée.
export const db = new FrigoMalinDatabase();
