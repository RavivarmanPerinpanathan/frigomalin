<script setup lang="ts">
import type { StockItem } from '../../domain/types'
import type { UrgencyStatus } from '../../domain/urgency'
import BadgeUrgence from '../BadgeUrgence/BadgeUrgence.vue'

defineProps<{
  item: StockItem
  statutUrgence: UrgencyStatus
}>()

const emplacementLibelles: Record<StockItem['location'], string> = {
  frigo: 'Frigo',
  congélateur: 'Congélateur',
  placard: 'Placard',
}
</script>

<template>
  <article class="stock-item-card">
    <header class="stock-item-card__header">
      <h2 class="stock-item-card__name">{{ item.name }}</h2>
      <BadgeUrgence :statut="statutUrgence" />
    </header>

    <dl class="stock-item-card__details">
      <div>
        <dt>Quantité</dt>
        <dd>{{ item.quantity }} {{ item.unit }}</dd>
      </div>
      <div>
        <dt>Date de péremption</dt>
        <dd><time :datetime="item.expiresOn">{{ item.expiresOn }}</time></dd>
      </div>
      <div>
        <dt>Emplacement</dt>
        <dd>{{ emplacementLibelles[item.location] }}</dd>
      </div>
    </dl>
  </article>
</template>

<style scoped src="./StockItemCard.css"></style>
