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
        const matchingItems = stock.filter(
          item => item.status === 'en-stock' && ingredient.stockItemNames.includes(item.name),
        );
        const availableItems = matchingItems.filter(
          item => getUrgencyStatus(item.expiresOn, today) !== 'perime',
        );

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
