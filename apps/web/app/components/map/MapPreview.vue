<script setup lang="ts">
// Standbild der Karte mit Waerme-Flecken
const props = defineProps<{ places: MapPlace[] }>();
const focus = computed(() => getFocusPlaces(props.places));
const map = computed(() =>
  focus.value.length ? getStaticMap(focus.value) : null,
);
const spots = computed(() =>
  map.value?.points
    .filter(({ place }) => place.games)
    .map(({ place, left, top }) => {
      const heat = getHeat(place, focus.value);
      return {
        id: place.id,
        style: {
          left: `${left}%`,
          top: `${top}%`,
          width: `${5 + 6 * heat}%`,
          opacity: 0.6 + 0.4 * heat,
        },
      };
    }),
);
</script>

<template>
  <div class="MapPreview" aria-hidden="true">
    <div v-if="map" class="image" :style="{ aspectRatio: IMAGE_RATIO }">
      <img :src="map.url" alt="" loading="lazy" decoding="async" />
      <span
        v-for="{ id, style } in spots"
        :key="id"
        class="heat"
        :style="style"
      />
    </div>
  </div>
</template>

<style scoped>
.MapPreview {
  position: relative;
  height: var(--preview-height, 150px);
  overflow: hidden;
  background: #3c4a3a;
}
/* Immer mindestens so hoch wie der Kasten, auf breiten Bildschirmen oben und unten beschnitten */
.image {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100%, calc(var(--preview-height, 150px) * 2.4));
  transform: translate(-50%, -50%);
}
img {
  display: block;
  width: 100%;
  height: 100%;
}
.heat {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 45, 70, 0.95) 0%,
    rgba(255, 90, 60, 0.75) 25%,
    rgba(255, 190, 70, 0.4) 48%,
    rgba(255, 220, 90, 0) 70%
  );
  transform: translate(-50%, -50%);
}
</style>
