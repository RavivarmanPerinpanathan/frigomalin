import type { StockItem } from './types';
import { getUrgencyStatus } from './urgency';

export interface RecipeIngredient {
  readonly name: string;
  readonly stockItemNames: readonly string[];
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

function getAvailableStockItems(
  ingredient: RecipeIngredient,
  stock: readonly StockItem[],
  today: string,
): StockItem[] {
  return stock.filter(item =>
    item.status === 'en-stock'
    && ingredient.stockItemNames.includes(item.name)
    && getUrgencyStatus(item.expiresOn, today) !== 'perime',
  );
}

export function findMissingRecipeIngredients(
  recipe: Recipe,
  stock: readonly StockItem[],
  today: string,
): RecipeIngredient[] {
  return recipe.ingredients.filter(
    ingredient => getAvailableStockItems(ingredient, stock, today).length === 0,
  );
}

export function suggestRecipes(
  stock: readonly StockItem[],
  recipes: readonly Recipe[],
  today: string,
): SuggestedRecipe[] {
  return recipes
    .map((recipe, catalogIndex) => {
      let score = 0;
      let compatible = true;

      for (const ingredient of recipe.ingredients) {
        const availableItems = getAvailableStockItems(ingredient, stock, today);

        if (availableItems.length === 0) {
          compatible = false;
          break;
        }

        score += 1;
        if (availableItems.some(item => getUrgencyStatus(item.expiresOn, today) === 'bientot')) {
          score += 2;
        }
      }

      return compatible ? { catalogIndex, suggestion: { recipe, score } } : undefined;
    })
    .filter((entry): entry is { catalogIndex: number; suggestion: SuggestedRecipe } => entry !== undefined)
    .sort((left, right) => right.suggestion.score - left.suggestion.score || left.catalogIndex - right.catalogIndex)
    .map(entry => entry.suggestion);
}
