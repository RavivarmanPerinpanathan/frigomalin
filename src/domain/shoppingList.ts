import type { StockItem } from './types';

export type ShoppingListUnit = StockItem['unit'];

export interface ShoppingListItem {
  readonly id: string;
  readonly name: string;
  readonly quantity: number | null;
  readonly unit: ShoppingListUnit | null;
  readonly checked: boolean;
}

export interface ShoppingListItemInput {
  readonly id: string;
  readonly name: string;
  readonly quantity: number | null;
  readonly unit: string | null;
  readonly checked?: boolean;
}

export type ShoppingListItemChanges = Partial<
  Pick<ShoppingListItem, 'name' | 'quantity' | 'unit' | 'checked'>
>;

const SHOPPING_LIST_UNITS: readonly ShoppingListUnit[] = ['pièce', 'g', 'kg', 'mL', 'L'];

function normalizeName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('fr-FR');
}

function validateQuantityAndUnit(
  quantity: number | null,
  unit: string | null,
): asserts unit is ShoppingListUnit | null {
  if (quantity === null && unit === null) {
    return;
  }

  if (quantity === null || unit === null) {
    throw new TypeError('La quantité et l’unité doivent être renseignées ensemble.');
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new RangeError('La quantité doit être un nombre fini strictement positif.');
  }

  if (!SHOPPING_LIST_UNITS.includes(unit as ShoppingListUnit)) {
    throw new TypeError('L’unité de l’article est inconnue.');
  }
}

export function createShoppingListItem(input: ShoppingListItemInput): ShoppingListItem {
  const name = input.name.trim().replace(/\s+/gu, ' ');
  if (name.length === 0) {
    throw new TypeError('Le nom de l’article ne peut pas être vide.');
  }

  if (input.id.trim().length === 0) {
    throw new TypeError('L’identifiant de l’article ne peut pas être vide.');
  }

  validateQuantityAndUnit(input.quantity, input.unit);

  if (input.checked !== undefined && typeof input.checked !== 'boolean') {
    throw new TypeError('L’état coché de l’article est invalide.');
  }

  return {
    id: input.id,
    name,
    quantity: input.quantity,
    unit: input.unit,
    checked: input.checked ?? false,
  };
}

function quantitiesAreCompatible(
  left: ShoppingListItem['quantity'],
  right: ShoppingListItem['quantity'],
): boolean {
  return (left === null && right === null) || (left !== null && right !== null);
}

function canMerge(left: ShoppingListItem, right: ShoppingListItem): boolean {
  return normalizeName(left.name) === normalizeName(right.name)
    && left.unit === right.unit
    && left.checked === right.checked
    && quantitiesAreCompatible(left.quantity, right.quantity);
}

export function addShoppingListItem(
  items: readonly ShoppingListItem[],
  input: ShoppingListItemInput,
): ShoppingListItem[] {
  const candidate = createShoppingListItem(input);
  const matchingIndex = items.findIndex(item => canMerge(item, candidate));

  if (matchingIndex < 0) {
    return [...items, candidate];
  }

  const existing = items[matchingIndex];
  if (existing === undefined) {
    throw new Error('Article de liste introuvable pendant la fusion.');
  }

  const quantity = existing.quantity === null || candidate.quantity === null
    ? null
    : existing.quantity + candidate.quantity;

  if (quantity !== null && !Number.isFinite(quantity)) {
    return [...items, candidate];
  }

  return items.map((item, index) => index === matchingIndex
    ? { ...item, name: item.name.trim().replace(/\s+/gu, ' '), quantity }
    : item);
}

export function updateShoppingListItem(
  items: readonly ShoppingListItem[],
  id: string,
  changes: ShoppingListItemChanges,
): ShoppingListItem[] {
  const index = items.findIndex(item => item.id === id);
  if (index < 0) {
    throw new Error(`Article de liste introuvable : ${id}`);
  }

  const current = items[index];
  if (current === undefined) {
    throw new Error(`Article de liste introuvable : ${id}`);
  }

  const updated = createShoppingListItem({
    ...current,
    ...changes,
  });

  return items.map((item, itemIndex) => itemIndex === index ? updated : item);
}

export function toggleShoppingListItem(
  items: readonly ShoppingListItem[],
  id: string,
): ShoppingListItem[] {
  let found = false;
  const updated = items.map(item => {
    if (item.id !== id) {
      return item;
    }

    found = true;
    return { ...item, checked: !item.checked };
  });

  if (!found) {
    throw new Error(`Article de liste introuvable : ${id}`);
  }

  return updated;
}

export function removeShoppingListItem(
  items: readonly ShoppingListItem[],
  id: string,
): ShoppingListItem[] {
  return items.filter(item => item.id !== id);
}
