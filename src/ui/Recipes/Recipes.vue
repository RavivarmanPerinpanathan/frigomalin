<script setup lang="ts">
import { computed } from 'vue'
import type { StockItem } from '../../domain/types'
import { findMissingRecipeIngredients } from '../../domain/recipes'
import type { Recipe, RecipeIngredient } from '../../domain/recipes'

defineOptions({ name: 'RecipesView' })

const props = defineProps<{
  stock: StockItem[]
  today: string
}>()

const emit = defineEmits<{
  addMissing: [recipe: Recipe, ingredients: readonly RecipeIngredient[]]
}>()

const recipes: readonly Recipe[] = [
  {
    id: 'herb-omelette',
    name: 'Omelette aux herbes',
    ingredients: [
      { name: 'Œuf', stockItemNames: ['Œuf'] },
      { name: 'Herbes fraîches', stockItemNames: ['Persil', 'Ciboulette'] },
      { name: 'Beurre', stockItemNames: ['Beurre'] },
    ],
  },
  {
    id: 'tomato-pasta',
    name: 'Pâtes à la tomate',
    ingredients: [
      { name: 'Pâtes', stockItemNames: ['Pâtes', 'Pâtes complètes'] },
      { name: 'Tomate', stockItemNames: ['Tomate', 'Tomates'] },
      { name: 'Oignon', stockItemNames: ['Oignon'] },
    ],
  },
]

const recipeCards = computed(() => recipes.map(recipe => ({
  recipe,
  missing: findMissingRecipeIngredients(recipe, props.stock, props.today),
})))
</script>

<template>
  <main class="recipes">
    <header class="recipes__header">
      <p class="recipes__eyebrow">À cuisiner</p>
      <h1 class="recipes__title">Recettes</h1>
      <p class="recipes__intro">
        Les ingrédients disponibles sont reconnus par correspondance avec votre inventaire.
        Les quantités ne sont pas fournies par ce catalogue.
      </p>
    </header>

    <ul class="recipes__list" aria-label="Recettes locales">
      <li v-for="{ recipe, missing } in recipeCards" :key="recipe.id" class="recipes__card">
        <h2>{{ recipe.name }}</h2>
        <p v-if="missing.length === 0" class="recipes__available" role="status">
          Tous les ingrédients sont disponibles.
        </p>
        <template v-else>
          <h3>Ingrédients manquants</h3>
          <ul class="recipes__ingredients">
            <li v-for="ingredient in missing" :key="ingredient.name">
              <span>{{ ingredient.name }}</span>
              <span class="recipes__quantity">quantité à préciser</span>
            </li>
          </ul>
          <button
            class="recipes__add"
            type="button"
            :aria-label="`Ajouter les ingrédients manquants de ${recipe.name} à la liste`"
            @click="emit('addMissing', recipe, missing)"
          >
            Ajouter les ingrédients manquants à la liste
          </button>
        </template>
      </li>
    </ul>
  </main>
</template>

<style scoped src="./Recipes.css"></style>
