<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadStockItems } from './data/inventory'
import type { StockItem } from './domain/types'
import { selectInStockItems } from './domain/inventory'
import { getUrgencyStatus } from './domain/urgency'
import InventoryView from './ui/Inventory/Inventory.vue'

const stockItems = ref<StockItem[]>([])
const selectedLocation = ref<StockItem['location'] | ''>('')
const loading = ref(true)
const error = ref<string | null>(null)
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

function getLocalDate(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

onMounted(() => {
  void refreshInventory()
})
</script>

<template>
  <InventoryView
    v-model:location="selectedLocation"
    :entries="entries"
    :loading="loading"
    :error="error"
    @retry="refreshInventory"
  />
</template>
