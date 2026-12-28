<script setup lang="ts">
import type { Place } from "@bipo/shared";

const { data: places, status, refresh } = usePlaces();
const search = ref("");
const results = computed(() => {
  const needle = search.value.trim().toLowerCase();
  return places.value.filter(({ name, address }) =>
    `${name} ${address ?? ""}`.toLowerCase().includes(needle),
  );
});
const groups = computed(() =>
  [
    {
      title: "Bekannte Orte",
      places: results.value.filter(({ isFixed }) => isFixed),
    },
    {
      title: "Weitere Orte",
      places: results.value.filter(({ isFixed }) => !isFixed),
    },
  ].filter((group) => group.places.length),
);
const getText = ({ address, approx, games }: Place) =>
  [
    games === 1 ? "1 Spiel" : `${games} Spiele`,
    approx && "nur ungefähr",
    address,
  ]
    .filter(Boolean)
    .join(" · ");

const selected = shallowRef<Place>();
const isOpen = ref(false);
const open = (place?: Place) => {
  selected.value = place;
  isOpen.value = true;
};
</script>

<template>
  <div class="places">
    <header class="head">
      <div>
        <h1 class="bp-title">Orte</h1>
        <p class="bp-subtitle">
          Spiele in der Nähe eines bekannten Ortes bekommen seinen Namen
        </p>
      </div>
      <button type="button" class="bp-btn bp-btn--primary" @click="open()">
        <i class="pi pi-plus" /> Neuer Ort
      </button>
    </header>
    <SearchField v-model="search" placeholder="Ort suchen" />
    <div
      v-if="!places.length && status !== 'error'"
      aria-busy="true"
      class="bp-skeleton"
      style="height: 420px"
    />
    <p v-else-if="!results.length" class="bp-empty">Kein Ort gefunden</p>
    <section v-for="group in groups" :key="group.title">
      <h2 class="title">{{ group.title }}</h2>
      <div class="bp-card">
        <button
          v-for="place in group.places"
          :key="place.id"
          type="button"
          class="bp-row"
          @click="open(place)"
        >
          <i class="pi" :class="place.isFixed ? 'pi-star' : 'pi-map-marker'" />
          <span class="bp-row-main">
            <span class="bp-row-title">{{ place.name }}</span>
            <span class="bp-row-text">{{ getText(place) }}</span>
          </span>
          <i class="pi pi-chevron-right" />
        </button>
      </div>
    </section>
    <PlaceSheet
      v-model:visible="isOpen"
      :place="selected"
      :places="places"
      @changed="refresh()"
    />
  </div>
</template>

<style scoped>
.places {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.head .bp-btn {
  flex-shrink: 0;
}
.title {
  margin: 6px 0 8px;
  color: var(--bp-text-strong);
  font-size: 16px;
  font-weight: 800;
}
</style>
