import type { OffProductCacheEntry } from '../../data/db';
import type { StockItem } from '../../domain/types';

export interface ProductFormPrefill {
  name: string;
  quantity: string;
  unit: StockItem['unit'];
  nameTouched: boolean;
  quantityTouched: boolean;
  unitTouched: boolean;
}

export interface SuggestedQuantity {
  quantity: string;
  unit: StockItem['unit'];
}

export function parseSuggestedQuantity(value: string): SuggestedQuantity | undefined {
  const match = /^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)(?:\s*(?:e|℮))?$/i.exec(value.trim());
  if (!match) {
    return undefined;
  }

  const amount = Number(match[1]?.replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) {
    return undefined;
  }

  const unitText = match[2]?.toLowerCase();
  const unit: StockItem['unit'] | undefined = unitText === 'kg'
    ? 'kg'
    : unitText === 'g'
      ? 'g'
      : unitText === 'ml'
        ? 'mL'
        : unitText === 'l'
          ? 'L'
          : undefined;

  return unit ? { quantity: String(amount), unit } : undefined;
}

export function applyProductSuggestion(
  current: ProductFormPrefill,
  suggestion: OffProductCacheEntry,
): ProductFormPrefill {
  const name = !current.nameTouched && !current.name.trim() && suggestion.name
    ? suggestion.name
    : current.name;
  const parsedQuantity = suggestion.quantity
    ? parseSuggestedQuantity(suggestion.quantity)
    : undefined;
  const useSuggestedQuantity = !current.quantityTouched
    && !current.unitTouched
    && !current.quantity.trim()
    && parsedQuantity !== undefined;

  return {
    ...current,
    name,
    quantity: useSuggestedQuantity ? parsedQuantity.quantity : current.quantity,
    unit: useSuggestedQuantity && !current.unitTouched
      ? parsedQuantity.unit
      : current.unit,
  };
}
