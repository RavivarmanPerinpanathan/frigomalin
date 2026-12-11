import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Recipe, RecipeIngredient } from './recipes';
import { findMissingRecipeIngredients, suggestRecipes } from './recipes';
import type { StockItem } from './types';

const TODAY = '2026-12-11';

function makeStockItem(
  id: string,
  name: string,
  expiresOn: string,
  status: StockItem['status'] = 'en-stock',
): StockItem {
  return {
    id,
    name,
    quantity: 1,
    unit: 'pièce',
    expiresOn,
    dateKind: 'DLC',
    location: 'frigo',
    status,
  };
}

function makeIngredient(name: string, ...stockItemNames: string[]): RecipeIngredient {
  return { name, stockItemNames };
}

function makeRecipe(id: string, ...ingredients: RecipeIngredient[]): Recipe {
  return { id, name: id, ingredients };
}

test('retourne aucune recette compatible lorsque l’inventaire est vide', () => {
  const recipes = [makeRecipe('omelette', makeIngredient('œuf', 'Œuf'))];

  assert.deepEqual(suggestRecipes([], recipes, TODAY), []);
});

test('retourne une liste vide lorsque le catalogue est vide', () => {
  const stock = [makeStockItem('egg', 'Œuf', '2026-12-11')];

  assert.deepEqual(suggestRecipes(stock, [], TODAY), []);
});

test('exclut une recette dès qu’un ingrédient principal manque', () => {
  const stock = [makeStockItem('egg', 'Œuf', '2026-12-20')];
  const recipes = [
    makeRecipe('omelette', makeIngredient('œuf', 'Œuf'), makeIngredient('lait', 'Lait')),
  ];

  assert.deepEqual(suggestRecipes(stock, recipes, TODAY), []);
});

test('ajoute trois points de bonus jusqu’à J+2, sans bonus à J+3', () => {
  const stock = [
    makeStockItem('today', 'Produit aujourd’hui', TODAY),
    makeStockItem('day-three', 'Produit J+3', '2026-12-14'),
    makeStockItem('day-four', 'Produit J+4', '2026-12-15'),
  ];
  const recipes = [
    makeRecipe('j+4', makeIngredient('J+4', 'Produit J+4')),
    makeRecipe('aujourd’hui', makeIngredient('aujourd’hui', 'Produit aujourd’hui')),
    makeRecipe('j+3', makeIngredient('J+3', 'Produit J+3')),
  ];

  assert.deepEqual(
    suggestRecipes(stock, recipes, TODAY).map(result => [result.recipe.id, result.score]),
    [['aujourd’hui', 4], ['j+3', 1], ['j+4', 1]],
  );
});

test('ignore les produits périmés, consommés ou jetés', () => {
  const stock = [
    makeStockItem('expired', 'Produit périmé', '2026-12-10'),
    makeStockItem('consumed', 'Produit consommé', '2026-12-11', 'consommé'),
    makeStockItem('discarded', 'Produit jeté', '2026-12-11', 'jeté'),
  ];
  const recipes = [
    makeRecipe('périmé', makeIngredient('périmé', 'Produit périmé')),
    makeRecipe('consommé', makeIngredient('consommé', 'Produit consommé')),
    makeRecipe('jeté', makeIngredient('jeté', 'Produit jeté')),
  ];

  assert.deepEqual(suggestRecipes(stock, recipes, TODAY), []);
});

test('plusieurs lots associés au même ingrédient ne multiplient pas son score', () => {
  const stock = [
    makeStockItem('near-lot', 'Tomate', '2026-12-12'),
    makeStockItem('later-lot', 'Tomate', '2026-12-20'),
  ];
  const recipes = [makeRecipe('salade', makeIngredient('tomate', 'Tomate'))];

  assert.deepEqual(
    suggestRecipes(stock, recipes, TODAY).map(result => [result.recipe.id, result.score]),
    [['salade', 4]],
  );
});

test('en cas d’égalité, conserve l’ordre du catalogue', () => {
  const stock = [
    makeStockItem('egg', 'Œuf', '2026-12-20'),
    makeStockItem('milk', 'Lait', '2026-12-20'),
  ];
  const recipes = [
    makeRecipe('première', makeIngredient('œuf', 'Œuf')),
    makeRecipe('seconde', makeIngredient('lait', 'Lait')),
  ];

  assert.deepEqual(
    suggestRecipes(stock, recipes, TODAY).map(result => result.recipe.id),
    ['première', 'seconde'],
  );
});

test('associe les ingrédients aux produits par correspondance explicite exacte', () => {
  const stock = [makeStockItem('milk', 'Lait demi-écrémé', '2026-12-20')];
  const recipes = [makeRecipe('crêpes', makeIngredient('lait', 'Lait entier'))];

  assert.deepEqual(suggestRecipes(stock, recipes, TODAY), []);
});

test('identifie les ingrédients manquants avec la même correspondance explicite que les suggestions', () => {
  const egg = makeIngredient('œuf', 'Œuf');
  const milk = makeIngredient('lait', 'Lait entier');
  const expiredTomato = makeIngredient('tomate', 'Tomate');
  const recipe = makeRecipe('crêpes', egg, milk, expiredTomato);
  const stock = [
    makeStockItem('egg', 'Œuf', '2026-12-20'),
    makeStockItem('milk', 'Lait demi-écrémé', '2026-12-20'),
    makeStockItem('tomato', 'Tomate', '2026-12-10'),
  ];

  assert.deepEqual(findMissingRecipeIngredients(recipe, stock, TODAY), [milk, expiredTomato]);
});

test('ne modifie pas la recette ni les produits en recherchant ses ingrédients manquants', () => {
  const recipe = makeRecipe(
    'soupe',
    makeIngredient('carotte', 'Carotte'),
    makeIngredient('pomme de terre', 'Pomme de terre'),
  );
  const stock = [makeStockItem('carrot', 'Carotte', '2026-12-20')];
  const originalRecipe = structuredClone(recipe);
  const originalStock = structuredClone(stock);

  assert.deepEqual(findMissingRecipeIngredients(recipe, stock, TODAY), [recipe.ingredients[1]]);
  assert.deepEqual(recipe, originalRecipe);
  assert.deepEqual(stock, originalStock);
});

test('ne modifie ni les tableaux reçus ni leurs éléments', () => {
  const stock = [
    makeStockItem('tomato', 'Tomate', '2026-12-12'),
    makeStockItem('onion', 'Oignon', '2026-12-20'),
  ];
  const recipes = [
    makeRecipe('sauce', makeIngredient('tomate', 'Tomate'), makeIngredient('oignon', 'Oignon')),
  ];
  const originalStock = structuredClone(stock);
  const originalRecipes = structuredClone(recipes);

  const result = suggestRecipes(stock, recipes, TODAY);

  assert.deepEqual(stock, originalStock);
  assert.deepEqual(recipes, originalRecipes);
  assert.notStrictEqual(result, recipes);
});


test('limite du bonus : J+2 inclus, J+3 exclu', () => {
  const recipes = [makeRecipe('recette', makeIngredient('œuf', 'Œuf'))];
  assert.equal(suggestRecipes([makeStockItem('egg', 'Œuf', '2026-12-13')], recipes, TODAY)[0]?.score, 4);
  assert.equal(suggestRecipes([makeStockItem('egg', 'Œuf', '2026-12-14')], recipes, TODAY)[0]?.score, 1);
});

test('DDM dépassée retenue, DLC dépassée exclue', () => {
  const recipes = [makeRecipe('recette', makeIngredient('œuf', 'Œuf'))];
  const item = makeStockItem('egg', 'Œuf', '2026-12-10');
  assert.deepEqual(suggestRecipes([item], recipes, TODAY), []);
  assert.equal(suggestRecipes([{ ...item, dateKind: 'DDM' }], recipes, TODAY)[0]?.score, 4);
});

test('ingrédient de base absent : recette retenue sans points fictifs', () => {
  const base = { ...makeIngredient('sel', 'Sel'), isBasic: true };
  const recipe = makeRecipe('œuf salé', makeIngredient('œuf', 'Œuf'), base);
  const stock = [makeStockItem('egg', 'Œuf', '2026-12-20')];
  assert.equal(suggestRecipes(stock, [recipe], TODAY)[0]?.score, 1);
  assert.deepEqual(findMissingRecipeIngredients(recipe, stock, TODAY), []);
});

test('égalité : ordre alphabétique français, puis stabilité des noms identiques', () => {
  const ingredient = makeIngredient('œuf', 'Œuf');
  const recipes = [
    { ...makeRecipe('z', ingredient), name: 'Zeste' },
    { ...makeRecipe('a1', ingredient), name: 'Abricot' },
    { ...makeRecipe('a2', ingredient), name: 'Abricot' },
  ];
  assert.deepEqual(suggestRecipes([makeStockItem('egg', 'Œuf', '2026-12-20')], recipes, TODAY).map(r => r.recipe.id), ['a1', 'a2', 'z']);
});

test('quantités agrégées de même unité, sans conversion implicite', () => {
  const ingredient = { ...makeIngredient('œuf', 'Œuf'), quantity: 3, unit: 'pièce' as const };
  const recipe = makeRecipe('omelette', ingredient);
  const stock = [makeStockItem('a', 'Œuf', '2026-12-20'), makeStockItem('b', 'Œuf', '2026-12-20')];
  assert.deepEqual(suggestRecipes(stock, [recipe], TODAY), []);
  assert.deepEqual(findMissingRecipeIngredients(recipe, stock, TODAY), [ingredient]);
  assert.equal(suggestRecipes([...stock, makeStockItem('c', 'Œuf', '2026-12-20')], [recipe], TODAY).length, 1);
  assert.deepEqual(suggestRecipes([{ ...stock[0]!, quantity: 300, unit: 'g' }], [recipe], TODAY), []);
});

test('stock nul, négatif ou non fini ne rend pas une recette réalisable', () => {
  const recipe = makeRecipe('recette', makeIngredient('œuf', 'Œuf'));
  for (const quantity of [0, -1, NaN, Infinity]) {
    assert.deepEqual(suggestRecipes([{ ...makeStockItem('egg', 'Œuf', '2026-12-20'), quantity }], [recipe], TODAY), []);
  }
});
