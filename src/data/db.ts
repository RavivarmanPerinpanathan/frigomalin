import Dexie, { type Table } from 'dexie';
import type { ShoppingListItem } from '../domain/shoppingList';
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
  shoppingListItems!: Table<ShoppingListItem, string>;

  constructor(name = 'FrigoMalin') {
    super(name);
    this.version(1).stores({
      stockItems: 'id, expiresOn, location, status, barcode',
    });
    this.version(2).stores({
      stockItems: 'id, expiresOn, location, status, barcode',
      offProducts: 'barcode',
    });
    this.version(3).stores({
      stockItems: 'id, expiresOn, location, status, barcode',
      offProducts: 'barcode',
      shoppingListItems: 'id',
    });
  }
}

// Déclarer la base ne l’ouvre pas et n’insère aucune donnée.
export const db = new FrigoMalinDatabase();
