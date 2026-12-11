import type { StockItem } from './types';

export function selectInStockItems(
  items: readonly StockItem[],
  location?: StockItem['location'],
): StockItem[] {
  return items
    .filter(item => item.status === 'en-stock' && (location === undefined || item.location === location))
    .sort((left, right) => {
      if (left.expiresOn < right.expiresOn) {
        return -1;
      }

      if (left.expiresOn > right.expiresOn) {
        return 1;
      }

      return 0;
    });
}
