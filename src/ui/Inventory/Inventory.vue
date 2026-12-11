<script setup lang="ts">
import type { StockItem } from '../../domain/types'
import type { UrgencyStatus } from '../../domain/urgency'
import StockItemCard from '../StockItemCard/StockItemCard.vue'

defineOptions({ name: 'InventoryView' })

interface InventoryEntry {
  item: StockItem
  statutUrgence: UrgencyStatus
}

defineProps<{
  entries: InventoryEntry[]
  loading: boolean
  error: string | null
}>()

const location = defineModel<StockItem['location'] | ''>('location', { required: true })
const emit = defineEmits<{
  retry: []
  addProduct: []
}>()
</script>

<template>
  <main class="inventory" :aria-busy="loading">
    <header class="inventory__header">
      <h1 class="inventory__title">Inventaire</h1>
      <button class="inventory__add" type="button" @click="emit('addProduct')">
        Ajouter un produit
      </button>
    </header>

    <p v-if="loading" class="inventory__message" role="status" aria-live="polite">
      Chargement de l’inventaire…
    </p>

    <div v-else-if="error" class="inventory__error" role="alert">
      <p>Impossible de charger l’inventaire. Réessayez.</p>
      <button class="inventory__retry" type="button" @click="emit('retry')">Réessayer</button>
    </div>

    <section v-else class="inventory__content" aria-label="Produits en stock">
      <div class="inventory__filters">
        <label for="inventory-location">Filtrer par emplacement</label>
        <select id="inventory-location" v-model="location">
          <option value="">Tous les emplacements</option>
          <option value="frigo">Frigo</option>
          <option value="congélateur">Congélateur</option>
          <option value="placard">Placard</option>
        </select>
      </div>

      <p v-if="entries.length === 0" class="inventory__message" role="status">
        {{ location ? 'Aucun produit dans cet emplacement.' : 'Aucun produit en stock.' }}
      </p>

      <ul v-else class="inventory__list" aria-label="Produits en stock">
        <li v-for="entry in entries" :key="entry.item.id">
          <StockItemCard :item="entry.item" :statut-urgence="entry.statutUrgence" />
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped src="./Inventory.css"></style>
