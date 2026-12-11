<script setup lang="ts">
import { ref, watch } from 'vue'
import type { ShoppingListItem, ShoppingListUnit } from '../../domain/shoppingList'

defineOptions({ name: 'ShoppingList' })

interface ShoppingListDraft {
  name: string
  quantity: number
  unit: ShoppingListUnit
}

const props = defineProps<{
  items: ShoppingListItem[]
  loading: boolean
  error: string | null
  saving: boolean
  saveError: string | null
}>()

const emit = defineEmits<{
  retry: []
  add: [draft: ShoppingListDraft]
  update: [id: string, changes: ShoppingListDraft]
  toggle: [id: string]
  remove: [id: string]
}>()

const units: readonly ShoppingListUnit[] = ['pièce', 'g', 'kg', 'mL', 'L']
const newName = ref('')
const newQuantity = ref('')
const newUnit = ref<ShoppingListUnit>('pièce')
const editingId = ref<string | null>(null)
const editName = ref('')
const editQuantity = ref('')
const editUnit = ref<ShoppingListUnit | ''>('')
const formError = ref<string | null>(null)
let pendingEditSubmission = false

watch(() => props.saving, (saving, wasSaving) => {
  if (!wasSaving || saving) {
    return
  }

  if (props.saveError) {
    pendingEditSubmission = false
    return
  }

  if (pendingEditSubmission) {
    pendingEditSubmission = false
    cancelEdit()
    return
  }

  newName.value = ''
  newQuantity.value = ''
  newUnit.value = 'pièce'
})

function isValidDraft(
  name: string,
  quantity: string,
  unit: ShoppingListUnit | '',
): unit is ShoppingListUnit {
  return name.trim().length > 0
    && Number.isFinite(Number(quantity))
    && Number(quantity) > 0
    && unit !== ''
}

function submitNewItem(): void {
  if (!isValidDraft(newName.value, newQuantity.value, newUnit.value)) {
    formError.value = 'Saisissez un nom, une quantité positive et une unité.'
    return
  }

  emit('add', {
    name: newName.value.trim(),
    quantity: Number(newQuantity.value),
    unit: newUnit.value,
  })
  formError.value = null
}

function beginEdit(item: ShoppingListItem): void {
  editingId.value = item.id
  editName.value = item.name
  editQuantity.value = item.quantity === null ? '' : String(item.quantity)
  editUnit.value = item.unit ?? ''
  formError.value = null
}

function cancelEdit(): void {
  editingId.value = null
  pendingEditSubmission = false
  formError.value = null
}

function submitEdit(): void {
  const id = editingId.value
  if (id === null || !isValidDraft(editName.value, editQuantity.value, editUnit.value)) {
    formError.value = 'Saisissez un nom, une quantité positive et une unité.'
    return
  }

  emit('update', id, {
    name: editName.value.trim(),
    quantity: Number(editQuantity.value),
    unit: editUnit.value,
  })
  pendingEditSubmission = true
}
</script>

<template>
  <main class="shopping-list" :aria-busy="loading">
    <header class="shopping-list__header">
      <div>
        <p class="shopping-list__eyebrow">FrigoMalin</p>
        <h1 class="shopping-list__title">Liste de courses</h1>
      </div>
    </header>

    <p v-if="loading" class="shopping-list__message" role="status" aria-live="polite">
      Chargement de la liste de courses…
    </p>

    <div v-else-if="error" class="shopping-list__error" role="alert">
      <p>Impossible de charger la liste de courses. Réessayez.</p>
      <button class="shopping-list__secondary" type="button" @click="emit('retry')">
        Réessayer
      </button>
    </div>

    <template v-else>
      <form class="shopping-list__form" @submit.prevent="submitNewItem">
        <h2>Ajouter un article</h2>
        <div class="shopping-list__fields">
          <div class="shopping-list__field">
            <label for="shopping-name">Nom de l’article</label>
            <input
              id="shopping-name"
              v-model="newName"
              type="text"
              maxlength="120"
              required
              autocomplete="off"
              :disabled="saving"
            >
          </div>
          <div class="shopping-list__field">
            <label for="shopping-quantity">Quantité</label>
            <input
              id="shopping-quantity"
              v-model="newQuantity"
              type="number"
              min="0.001"
              step="any"
              required
              inputmode="decimal"
              :disabled="saving"
            >
          </div>
          <div class="shopping-list__field">
            <label for="shopping-unit">Unité</label>
            <select id="shopping-unit" v-model="newUnit" :disabled="saving">
              <option v-for="unit in units" :key="unit" :value="unit">{{ unit }}</option>
            </select>
          </div>
        </div>
        <button class="shopping-list__primary" type="submit" :disabled="saving">
          {{ saving ? 'Enregistrement…' : 'Ajouter à la liste' }}
        </button>
      </form>

      <p v-if="formError" class="shopping-list__error" role="alert">{{ formError }}</p>
      <p v-if="saveError" class="shopping-list__error" role="alert">{{ saveError }}</p>

      <section class="shopping-list__content" aria-label="Articles de la liste">
        <p v-if="items.length === 0" class="shopping-list__message" role="status">
          Liste de courses vide. Ajoutez votre premier article ci-dessus.
        </p>

        <ul v-else class="shopping-list__items">
          <li v-for="item in items" :key="item.id" class="shopping-list__item">
            <template v-if="editingId === item.id">
              <form class="shopping-list__edit-form" @submit.prevent="submitEdit">
                <label :for="`shopping-edit-name-${item.id}`">Nom de l’article</label>
                <input
                  :id="`shopping-edit-name-${item.id}`"
                  v-model="editName"
                  type="text"
                  maxlength="120"
                  required
                  :disabled="saving"
                >
                <label :for="`shopping-edit-quantity-${item.id}`">Quantité</label>
                <input
                  :id="`shopping-edit-quantity-${item.id}`"
                  v-model="editQuantity"
                  type="number"
                  min="0.001"
                  step="any"
                  required
                  inputmode="decimal"
                  :disabled="saving"
                >
                <label :for="`shopping-edit-unit-${item.id}`">Unité</label>
                <select
                  :id="`shopping-edit-unit-${item.id}`"
                  v-model="editUnit"
                  required
                  :disabled="saving"
                >
                  <option value="" disabled>Choisir une unité</option>
                  <option v-for="unit in units" :key="unit" :value="unit">{{ unit }}</option>
                </select>
                <div class="shopping-list__actions">
                  <button class="shopping-list__primary" type="submit" :disabled="saving">
                    Enregistrer
                  </button>
                  <button
                    class="shopping-list__secondary"
                    type="button"
                    :disabled="saving"
                    @click="cancelEdit"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            </template>
            <template v-else>
              <div class="shopping-list__item-main">
                <input
                  :id="`shopping-check-${item.id}`"
                  type="checkbox"
                  :checked="item.checked"
                  :aria-label="item.checked ? `Décocher ${item.name}` : `Marquer ${item.name} comme acheté`"
                  :disabled="saving"
                  @change="emit('toggle', item.id)"
                >
                <label :for="`shopping-check-${item.id}`" :class="{ 'shopping-list__checked': item.checked }">
                  <span class="shopping-list__item-name">{{ item.name }}</span>
                  <span class="shopping-list__item-quantity">
                    {{ item.quantity === null || item.unit === null
                      ? 'quantité à préciser'
                      : `${item.quantity} ${item.unit}` }}
                  </span>
                </label>
              </div>
              <div class="shopping-list__actions">
                <button
                  class="shopping-list__secondary"
                  type="button"
                  :aria-label="`Modifier ${item.name}`"
                  :disabled="saving"
                  @click="beginEdit(item)"
                >
                  Modifier
                </button>
                <button
                  class="shopping-list__secondary"
                  type="button"
                  :aria-label="`Supprimer ${item.name}`"
                  :disabled="saving"
                  @click="emit('remove', item.id)"
                >
                  Supprimer
                </button>
              </div>
            </template>
          </li>
        </ul>
      </section>
    </template>
  </main>
</template>

<style scoped src="./ShoppingList.css"></style>
