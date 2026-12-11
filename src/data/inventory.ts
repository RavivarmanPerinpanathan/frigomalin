import type { StockItem } from '../domain/types';
import { db, type FrigoMalinDatabase } from './db';

export function loadStockItems(database: FrigoMalinDatabase = db): Promise<StockItem[]> {
  return database.stockItems.toArray();
}
