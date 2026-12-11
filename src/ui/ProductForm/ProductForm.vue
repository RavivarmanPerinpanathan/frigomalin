<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import type { StockItem } from '../../domain/types'
import {
  BarcodeDetectorUnavailableError,
  scanBarcodeFromCamera,
} from '../../data/barcodeScanner'
import type { BarcodeVideoPreview } from '../../data/barcodeScanner'
import { lookupProductByBarcode, type ProductLookupResult } from '../../data/off'
import { applyProductSuggestion } from './formDefaults'

defineOptions({ name: 'ProductForm' })

type AbortControllerInstance = InstanceType<typeof globalThis.AbortController>

const props = defineProps<{
  saving: boolean
  saveError: string | null
}>()

const emit = defineEmits<{
  save: [item: StockItem]
  cancel: []
}>()

const barcode = ref('')
const name = ref('')
const quantity = ref('')
const unit = ref<StockItem['unit']>('pièce')
const expiresOn = ref('')
const dateKind = ref<StockItem['dateKind']>('DLC')
const location = ref<StockItem['location']>('frigo')
const nameTouched = ref(false)
const quantityTouched = ref(false)
const unitTouched = ref(false)
const searching = ref(false)
const scanning = ref(false)
const feedback = ref('')
const sourceUrl = ref('')
const video = ref<BarcodeVideoPreview | null>(null)

let lookupController: AbortControllerInstance | undefined
let scanController: AbortControllerInstance | undefined

const hasStaleCache = ref(false)

function isNonEmptyBarcode(value: string): boolean {
  return /^\d{8,14}$/.test(value.trim())
}

function formatRetrievedDate(value: string): string {
  const date = new globalThis.Date(value)

  return Number.isNaN(date.getTime())
    ? 'date inconnue'
    : date.toLocaleDateString('fr-FR')
}

function applyLookupResult(result: ProductLookupResult): void {
  switch (result.kind) {
    case 'found': {
      const prefilled = applyProductSuggestion({
        name: name.value,
        quantity: quantity.value,
        unit: unit.value,
        nameTouched: nameTouched.value,
        quantityTouched: quantityTouched.value,
        unitTouched: unitTouched.value,
      }, result.product)
      name.value = prefilled.name
      quantity.value = prefilled.quantity
      unit.value = prefilled.unit
      sourceUrl.value = result.product.source
      hasStaleCache.value = result.cached && result.stale
      feedback.value = result.stale
        ? `Suggestion locale ancienne, récupérée le ${formatRetrievedDate(result.product.retrievedAt)}. Vérifiez-la ou actualisez les données Open Food Facts.`
        : result.cached
          ? `Suggestion locale récupérée le ${formatRetrievedDate(result.product.retrievedAt)}. Vérifiez les informations avant de continuer.`
          : 'Produit trouvé. Vérifiez les suggestions avant de continuer.'
      break
    }
    case 'not-found':
      feedback.value = 'Produit inconnu dans Open Food Facts. Vous pouvez continuer la saisie manuelle.'
      hasStaleCache.value = false
      break
    case 'invalid-code':
      feedback.value = 'Saisissez un code-barres numérique valide (8 à 14 chiffres).'
      hasStaleCache.value = false
      break
    case 'invalid-response':
      feedback.value = 'La réponse Open Food Facts est invalide. Vous pouvez continuer manuellement.'
      hasStaleCache.value = false
      break
    case 'offline':
      feedback.value = 'Open Food Facts est inaccessible (réseau hors ligne ou indisponible). Saisissez le produit manuellement.'
      hasStaleCache.value = false
      break
    case 'http-error':
      feedback.value = `Open Food Facts a répondu avec l’erreur HTTP ${result.status}. Vous pouvez continuer manuellement.`
      hasStaleCache.value = false
      break
    case 'timeout':
      feedback.value = 'La recherche a dépassé 5 secondes et a été annulée. Vous pouvez continuer manuellement.'
      hasStaleCache.value = false
      break
    case 'cancelled':
      break
  }
}

async function searchProduct(forceRefresh = false): Promise<void> {
  const requestedBarcode = barcode.value.trim()
  if (!isNonEmptyBarcode(requestedBarcode)) {
    feedback.value = 'Saisissez un code-barres numérique valide (8 à 14 chiffres).'
    return
  }

  lookupController?.abort()
  const controller = new globalThis.AbortController()
  lookupController = controller
  searching.value = true
  feedback.value = ''

  try {
    const result = await lookupProductByBarcode(requestedBarcode, {
      signal: controller.signal,
      forceRefresh,
    })
    if (lookupController === controller) {
      applyLookupResult(result)
    }
  } catch (cause) {
    globalThis.console.error('Échec de la lecture du cache produit local.', cause)
    if (lookupController === controller) {
      feedback.value = 'Le cache produit local est indisponible. Vous pouvez continuer manuellement.'
      hasStaleCache.value = false
    }
  } finally {
    if (lookupController === controller) {
      lookupController = undefined
      searching.value = false
    }
  }
}

async function startBarcodeScan(): Promise<void> {
  scanController?.abort()
  const controller = new globalThis.AbortController()
  scanController = controller
  scanning.value = true
  feedback.value = 'Autorisez la caméra si le navigateur le demande.'

  try {
    const detectedBarcode = await scanBarcodeFromCamera({
      video: await getPreviewElement(),
      signal: controller.signal,
    })
    barcode.value = detectedBarcode
    feedback.value = 'Code détecté. Recherche du produit…'
    await searchProduct()
  } catch (cause) {
    if (controller.signal.aborted) {
      return
    }
    if (cause instanceof BarcodeDetectorUnavailableError) {
      feedback.value = 'Le scan n’est pas pris en charge par ce navigateur. Saisissez le code manuellement.'
    } else if (cause instanceof globalThis.DOMException && cause.name === 'NotAllowedError') {
      feedback.value = 'Accès caméra refusé. Saisissez le code manuellement.'
    } else {
      globalThis.console.error('Échec du scan code-barres.', cause)
      feedback.value = 'Le scan a échoué. Vous pouvez saisir le code manuellement.'
    }
  } finally {
    if (scanController === controller) {
      scanController = undefined
      scanning.value = false
    }
  }
}

async function getPreviewElement(): Promise<BarcodeVideoPreview> {
  await nextTick()
  if (!video.value) {
    throw new Error('L’aperçu caméra n’est pas disponible.')
  }
  return video.value
}

function stopBarcodeScan(): void {
  scanController?.abort()
}

function submitProduct(): void {
  const amount = Number(quantity.value)
  if (!name.value.trim() || !Number.isFinite(amount) || amount <= 0 || !expiresOn.value) {
    return
  }

  emit('save', {
    id: globalThis.crypto.randomUUID(),
    name: name.value.trim(),
    ...(barcode.value.trim() ? { barcode: barcode.value.trim() } : {}),
    quantity: amount,
    unit: unit.value,
    expiresOn: expiresOn.value,
    dateKind: dateKind.value,
    location: location.value,
    status: 'en-stock',
  })
}

onBeforeUnmount(() => {
  lookupController?.abort()
  scanController?.abort()
})
</script>

<template>
  <main class="product-form">
    <header class="product-form__header">
      <div>
        <p class="product-form__eyebrow">Inventaire</p>
        <h1 class="product-form__title">Ajouter un produit</h1>
      </div>
      <button class="product-form__secondary" type="button" @click="emit('cancel')">
        Retour à l’inventaire
      </button>
    </header>

    <form class="product-form__body" @submit.prevent="submitProduct">
      <section class="product-form__barcode" aria-labelledby="barcode-title">
        <h2 id="barcode-title">Préremplir avec un code-barres</h2>
        <p>Saisir le code manuellement ou demander l’accès à la caméra en démarrant le scan.</p>
        <label for="product-barcode">Code-barres</label>
        <div class="product-form__barcode-row">
          <input
            id="product-barcode"
            v-model="barcode"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            pattern="[0-9]{8,14}"
            aria-describedby="product-barcode-help"
          >
          <button
            class="product-form__secondary"
            type="button"
            :disabled="searching || barcode.trim().length === 0"
            @click="searchProduct()"
          >
            {{ searching ? 'Recherche…' : 'Rechercher le produit' }}
          </button>
        </div>
        <p id="product-barcode-help" class="product-form__hint">
          Saisir le code manuellement, sans espaces (8 à 14 chiffres).
        </p>
        <button
          v-if="hasStaleCache"
          class="product-form__text-button"
          type="button"
          :disabled="searching"
          @click="searchProduct(true)"
        >
          Actualiser depuis Open Food Facts
        </button>
        <p v-if="feedback" class="product-form__feedback" role="status" aria-live="polite">
          {{ feedback }}
          <a
            v-if="sourceUrl"
            class="product-form__source"
            :href="sourceUrl"
            target="_blank"
            rel="noreferrer"
          >
            Source Open Food Facts
          </a>
        </p>

        <div class="product-form__scan">
          <video
            v-show="scanning"
            ref="video"
            class="product-form__video"
            muted
            playsinline
            aria-label="Aperçu de la caméra pour scanner un code-barres"
          />
          <button
            v-if="!scanning"
            class="product-form__secondary"
            type="button"
            @click="startBarcodeScan"
          >
            Démarrer le scan
          </button>
          <button
            v-else
            class="product-form__secondary"
            type="button"
            @click="stopBarcodeScan"
          >
            Arrêter le scan
          </button>
        </div>
        <p class="product-form__attribution">
          Les suggestions Open Food Facts sont indicatives et peuvent être incomplètes ou erronées.
          Vérifiez-les avant de les enregistrer et saisissez vous-même la date de péremption.
          <a href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>
          · <a href="https://world.openfoodfacts.org/terms-of-use" target="_blank" rel="noreferrer">
            conditions et licences
          </a>
        </p>
      </section>

      <div class="product-form__fields">
        <label class="product-form__field" for="product-name">
          <span>Nom du produit</span>
          <input
            id="product-name"
            v-model="name"
            type="text"
            required
            maxlength="120"
            autocomplete="off"
            @input="nameTouched = true"
          >
        </label>

        <div class="product-form__field">
          <label for="product-quantity">Quantité</label>
          <div class="product-form__quantity-row">
            <input
              id="product-quantity"
              v-model="quantity"
              type="number"
              min="0.001"
              step="any"
              required
              @input="quantityTouched = true"
            >
            <label class="visually-hidden" for="product-unit">Unité</label>
            <select id="product-unit" v-model="unit" @change="unitTouched = true">
              <option value="pièce">pièce</option>
              <option value="g">g</option>
              <option value="kg">kg</option>
              <option value="mL">mL</option>
              <option value="L">L</option>
            </select>
          </div>
        </div>

        <label class="product-form__field" for="product-expires-on">
          <span>Date de péremption (à saisir)</span>
          <input
            id="product-expires-on"
            v-model="expiresOn"
            type="date"
            required
          >
        </label>

        <label class="product-form__field" for="product-date-kind">
          <span>Type de date</span>
          <select id="product-date-kind" v-model="dateKind">
            <option value="DLC">DLC</option>
            <option value="DDM">DDM</option>
          </select>
        </label>

        <label class="product-form__field" for="product-location">
          <span>Emplacement</span>
          <select id="product-location" v-model="location">
            <option value="frigo">Frigo</option>
            <option value="congélateur">Congélateur</option>
            <option value="placard">Placard</option>
          </select>
        </label>
      </div>

      <p v-if="props.saveError" class="product-form__error" role="alert">
        {{ props.saveError }}
      </p>

      <footer class="product-form__actions">
        <button class="product-form__primary" type="submit" :disabled="props.saving">
          {{ props.saving ? 'Enregistrement…' : 'Ajouter à l’inventaire' }}
        </button>
        <button class="product-form__secondary" type="button" @click="emit('cancel')">
          Annuler
        </button>
      </footer>
    </form>
  </main>
</template>

<style scoped src="./ProductForm.css"></style>
