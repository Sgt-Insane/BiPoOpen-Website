<script setup lang="ts">
import type { PlayerPlaces } from "@bipo/shared";

// Lieblingsorte: Karte mit den eigenen Orten und Bilanz je Ort
const props = defineProps<{ places: PlayerPlaces }>();
const MAX_COUNT = 3;
// Waerme nach den eigenen Spielen, nicht nach allen am Ort
const mapPlaces = computed(() =>
  props.places.map(({ place, games }) => ({ ...place, games })),
);
</script>

<template>
  <section v-if="places.length">
    <div class="bp-section-head">
      <h2>Lieblingsorte</h2>
      <span class="count">{{ formatCount(places.length, "Ort", "Orte") }}</span>
    </div>
    <div class="bp-card card">
      <NuxtLink to="/Karte" class="map" aria-label="Karte öffnen"
        ><MapPreview :places="mapPlaces"
      /></NuxtLink>
      <NuxtLink
        v-for="({ place, games, wins, losses, isBest }, index) in places.slice(
          0,
          MAX_COUNT,
        )"
        :key="place.id"
        :to="getPlacePath(place)"
        class="row"
      >
        <span class="rank">{{ index + 1 }}</span>
        <span class="main">
          <b>{{ getPlaceLabel(place) }}</b>
          <span class="meta"
            >{{ formatCount(games, "Spiel", "Spiele") }} ·
            {{ Math.round((wins / games) * 100) }} % gewonnen</span
          >
          <span v-if="isBest" class="best">👑 Bester Spieler hier</span>
        </span>
        <span class="score"
          ><span class="bp-value-up">{{ wins }}</span> :
          <span class="bp-value-down">{{ losses }}</span></span
        >
      </NuxtLink>
      <NuxtLink to="/Karte" class="bp-more-button"
        >Karte öffnen<i class="pi pi-chevron-right"
      /></NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.count {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.card {
  padding: 12px;
}
.map {
  --preview-height: 150px;
  display: block;
  margin-bottom: 6px;
  overflow: hidden;
  border-radius: 12px;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 2px;
  color: var(--bp-text-strong);
  line-height: 1.35;
  text-decoration: none;
}
.row + .row {
  border-top: 1px solid var(--bp-border);
}
.row:hover {
  background: var(--bp-surface-soft);
}
.rank {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--bp-fill);
  font-size: 13px;
  font-weight: 800;
}
.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.meta,
.best {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.best {
  color: var(--bp-gold);
  font-weight: 700;
}
.score {
  flex-shrink: 0;
  color: var(--bp-text-faint);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
}
@media (width > 900px) {
  .map {
    --preview-height: 260px;
  }
}
</style>
