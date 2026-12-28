<script setup lang="ts">
// Kacheln mit zufaelligen Fotos. In der grossen Ansicht geht es dahinter weiter
defineProps<{ ids: string[] }>();
// Fuellt das Raster genau: breit 6x3, schmal 3x6 (siehe CSS)
const TILE_COUNT = 11;
const openIndex = ref<number>();
</script>

<template>
  <section v-if="ids.length >= TILE_COUNT" aria-label="Fotos">
    <div class="tiles">
      <button
        v-for="(id, index) in ids.slice(0, TILE_COUNT)"
        :key="id"
        type="button"
        :aria-label="`Foto ${index + 1} groß anzeigen`"
        @click="openIndex = index"
      >
        <img
          :src="getPhotoUrl(id, 600)"
          alt=""
          loading="lazy"
          referrerpolicy="no-referrer"
        />
      </button>
    </div>
    <PhotoViewer
      v-if="openIndex !== undefined"
      :ids="ids"
      :start-index="openIndex"
      @close="openIndex = undefined"
    />
  </section>
</template>

<style scoped>
.tiles {
  display: grid;
  grid-auto-flow: dense;
  grid-auto-rows: 150px;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
}
button {
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 10px;
  background: var(--bp-fill);
  cursor: zoom-in;
}
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}
button:hover img {
  transform: scale(1.04);
}
@media (width > 900px) {
  button:nth-child(1),
  button:nth-child(4) {
    grid-area: span 2 / span 2;
  }
  button:nth-child(7) {
    grid-column: span 2;
  }
}
@media (width <= 900px) {
  .tiles {
    grid-auto-rows: 104px;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
  }
  button:nth-child(1),
  button:nth-child(10) {
    grid-area: span 2 / span 2;
  }
  button:nth-child(5) {
    grid-row: span 2;
  }
}
</style>
