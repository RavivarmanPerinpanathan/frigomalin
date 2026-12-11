<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadStockItems } from './data/inventory'
import {
  addShoppingListItemToDatabase,
  addShoppingListItemsToDatabase,
  loadShoppingListItems,
  removeShoppingListItemFromDatabase,
  toggleShoppingListItemInDatabase,
  updateShoppingListItemInDatabase,
} from './data/shoppingList'
import { db } from './data/db'
import type { ShoppingListItem, ShoppingListItemChanges } from './domain/shoppingList'
import type { StockItem } from './domain/types'
import type { Recipe, RecipeIngredient } from './domain/recipes'
import { createShoppingListItem } from './domain/shoppingList'
import { selectInStockItems } from './domain/inventory'
import { getUrgencyStatus } from './domain/urgency'
import InventoryView from './ui/Inventory/Inventory.vue'
import ProductForm from './ui/ProductForm/ProductForm.vue'
import ShoppingList from './ui/ShoppingList/ShoppingList.vue'
import RecipesView from './ui/Recipes/Recipes.vue'
import './App.css'

const stockItems = ref<StockItem[]>([])
const shoppingListItems = ref<ShoppingListItem[]>([])
const selectedLocation = ref<StockItem['location'] | ''>('')
const loading = ref(true)
const error = ref<string | null>(null)
const shoppingListLoading = ref(true)
const shoppingListError = ref<string | null>(null)
const shoppingListSaving = ref(false)
const shoppingListSaveError = ref<string | null>(null)
const activeView = ref<'inventory' | 'recipes' | 'shopping-list'>('inventory')
const addingProduct = ref(false)
const savingProduct = ref(false)
const saveError = ref<string | null>(null)
const today = getLocalDate()

const entries = computed(() =>
  selectInStockItems(
    stockItems.value,
    selectedLocation.value === '' ? undefined : selectedLocation.value,
  ).map(item => ({
    item,
    statutUrgence: getUrgencyStatus(item.expiresOn, today),
  })),
)

async function refreshInventory(): Promise<void> {
  loading.value = true
  error.value = null

  try {
    stockItems.value = await loadStockItems()
  } catch (cause) {
    globalThis.console.error('Échec de lecture de l’inventaire IndexedDB.', cause)
    error.value = 'La lecture de l’inventaire a échoué.'
  } finally {
    loading.value = false
  }
}

async function refreshShoppingList(): Promise<void> {
  shoppingListLoading.value = true
  shoppingListError.value = null

  try {
    shoppingListItems.value = await loadShoppingListItems()
  } catch (cause) {
    globalThis.console.error('Échec de lecture de la liste de courses IndexedDB.', cause)
    shoppingListError.value = 'La lecture de la liste de courses a échoué.'
  } finally {
    shoppingListLoading.value = false
  }
}

function getLocalDate(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

async function saveProduct(item: StockItem): Promise<void> {
  savingProduct.value = true
  saveError.value = null

  try {
    await db.stockItems.add(item)
    addingProduct.value = false
    await refreshInventory()
  } catch (cause) {
    globalThis.console.error('Échec de l’enregistrement du produit.', cause)
    saveError.value = 'Le produit n’a pas pu être enregistré. Vérifiez vos données et réessayez.'
  } finally {
    savingProduct.value = false
  }
}

async function persistShoppingListChange(change: () => Promise<void>): Promise<boolean> {
  shoppingListSaving.value = true
  shoppingListSaveError.value = null

  try {
    await change()
    await refreshShoppingList()
    return true
  } catch (cause) {
    globalThis.console.error('Échec de modification de la liste de courses.', cause)
    shoppingListSaveError.value = 'La modification de la liste de courses a échoué. Réessayez.'
    return false
  } finally {
    shoppingListSaving.value = false
  }
}

async function addShoppingItem(draft: {
  name: string
  quantity: number
  unit: ShoppingListItem['unit']
}): Promise<void> {
  const item = createShoppingListItem({
    id: globalThis.crypto.randomUUID(),
    ...draft,
    checked: false,
  })

  await persistShoppingListChange(() => addShoppingListItemToDatabase(item))
}

async function updateShoppingItem(id: string, changes: ShoppingListItemChanges): Promise<void> {
  await persistShoppingListChange(() => updateShoppingListItemInDatabase(id, changes))
}

async function toggleShoppingItem(id: string): Promise<void> {
  await persistShoppingListChange(() => toggleShoppingListItemInDatabase(id))
}

async function removeShoppingItem(id: string): Promise<void> {
  await persistShoppingListChange(() => removeShoppingListItemFromDatabase(id))
}

async function addRecipeMissingIngredients(
  _recipe: Recipe,
  ingredients: readonly RecipeIngredient[],
): Promise<void> {
  const items = ingredients.map(ingredient => createShoppingListItem({
    id: globalThis.crypto.randomUUID(),
    name: ingredient.name,
    quantity: null,
    unit: null,
  }))

  const saved = await persistShoppingListChange(() => addShoppingListItemsToDatabase(items))
  if (saved) {
    activeView.value = 'shopping-list'
  }
}

onMounted(() => {
  void refreshInventory()
  void refreshShoppingList()
})
</script>

<template>
  <div class="app-shell">
    <nav class="app-navigation" aria-label="Navigation principale">
      <button
        class="app-navigation__button"
        type="button"
        :aria-current="activeView === 'inventory' ? 'page' : undefined"
        @click="activeView = 'inventory'"
      >
        Inventaire
      </button>
      <button
        class="app-navigation__button"
        type="button"
        :aria-current="activeView === 'recipes' ? 'page' : undefined"
        @click="activeView = 'recipes'"
      >
        Recettes
      </button>
      <button
        class="app-navigation__button"
        type="button"
        :aria-current="activeView === 'shopping-list' ? 'page' : undefined"
        @click="activeView = 'shopping-list'"
      >
        Liste de courses
      </button>
    </nav>

    <ProductForm
      v-if="addingProduct && activeView === 'inventory'"
      :saving="savingProduct"
      :save-error="saveError"
      @save="saveProduct"
      @cancel="addingProduct = false"
    />
    <InventoryView
      v-else-if="activeView === 'inventory'"
      v-model:location="selectedLocation"
      :entries="entries"
      :loading="loading"
      :error="error"
      @retry="refreshInventory"
      @add-product="addingProduct = true"
    />
    <RecipesView
      v-else-if="activeView === 'recipes'"
      :stock="stockItems"
      :today="today"
      @add-missing="addRecipeMissingIngredients"
    />
    <ShoppingList
      v-else
      :items="shoppingListItems"
      :loading="shoppingListLoading"
      :error="shoppingListError"
      :saving="shoppingListSaving"
      :save-error="shoppingListSaveError"
      @retry="refreshShoppingList"
      @add="addShoppingItem"
      @update="updateShoppingItem"
      @toggle="toggleShoppingItem"
      @remove="removeShoppingItem"
    />
  </div>
</template>
