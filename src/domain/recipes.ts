import type { StockItem } from './types';
import { getUrgencyStatus } from './urgency';

export interface RecipeIngredient {
  readonly name: string;
  readonly stockItemNames: readonly string[];
  readonly isBasic?: boolean;
  /** Sans quantité, seule la présence d’un stock positif est vérifiée. */
  readonly quantity?: number;
  readonly unit?: StockItem['unit'];
}

export interface Recipe {
  readonly id: string;
  readonly name: string;
  readonly ingredients: readonly RecipeIngredient[];
}

export interface SuggestedRecipe {
  readonly recipe: Recipe;
  readonly score: number;
}

/** Numéro de jour grégorien ; les dates sont validées avant cet appel. */
function civilDay(value: string): number {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const previousYear = year - 1;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return 365 * previousYear + Math.floor(previousYear / 4) - Math.floor(previousYear / 100)
    + Math.floor(previousYear / 400)
    + monthLengths.slice(0, month - 1).reduce((sum, length) => sum + length, 0) + day;
}

function getAvailableStockItems(
  ingredient: RecipeIngredient,
  stock: readonly StockItem[],
  today: string,
): StockItem[] {
  if (ingredient.quantity !== undefined && (
    !Number.isFinite(ingredient.quantity) || ingredient.quantity <= 0 || ingredient.unit === undefined
  )) {
    throw new RangeError('Une quantité de recette doit être positive, finie et accompagnée de son unité.');
  }
  return stock.filter(item =>
    item.status === 'en-stock'
    && Number.isFinite(item.quantity) && item.quantity > 0
    && ingredient.stockItemNames.includes(item.name)
    && (ingredient.unit === undefined || item.unit === ingredient.unit)
    && (getUrgencyStatus(item.expiresOn, today) !== 'perime' || item.dateKind === 'DDM'),
  );
}

function hasEnoughStock(ingredient: RecipeIngredient, items: readonly StockItem[]): boolean {
  return ingredient.quantity === undefined
    ? items.length > 0
    : items.reduce((sum, item) => sum + item.quantity, 0) >= ingredient.quantity;
}

export function findMissingRecipeIngredients(
  recipe: Recipe,
  stock: readonly StockItem[],
  today: string,
): RecipeIngredient[] {
  getUrgencyStatus(today, today);
  return recipe.ingredients.filter(ingredient =>
    !hasEnoughStock(ingredient, getAvailableStockItems(ingredient, stock, today)) && !ingredient.isBasic,
  );
}

export function suggestRecipes(
  stock: readonly StockItem[],
  recipes: readonly Recipe[],
  today: string,
): SuggestedRecipe[] {
  getUrgencyStatus(today, today);
  return recipes
    .map((recipe, catalogIndex) => {
      let score = 0;
      let compatible = true;
      for (const ingredient of recipe.ingredients) {
        const availableItems = getAvailableStockItems(ingredient, stock, today);
        if (!hasEnoughStock(ingredient, availableItems)) {
          if (ingredient.isBasic) continue;
          compatible = false;
          break;
        }
        score += 1;
        // Une DDM dépassée reste éligible au score ; ceci n’est pas un avis de sécurité alimentaire.
        if (availableItems.some(item => civilDay(item.expiresOn) - civilDay(today) <= 2)) {
          score += 3;
        }
      }
      return compatible ? { catalogIndex, suggestion: { recipe, score } } : undefined;
    })
    .filter((entry): entry is { catalogIndex: number; suggestion: SuggestedRecipe } => entry !== undefined)
    .sort((left, right) => right.suggestion.score - left.suggestion.score
      || left.suggestion.recipe.name.localeCompare(right.suggestion.recipe.name, 'fr')
      || left.catalogIndex - right.catalogIndex)
    .map(entry => entry.suggestion);
}
