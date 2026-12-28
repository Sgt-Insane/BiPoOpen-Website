<script setup lang="ts">
const GAME_COUNT = 6;
const filter = ref<GameFilter>("all");
const api = useApi();
const { data, status, refresh } = await useAsyncData(
  "home-games",
  () =>
    unwrap(
      api.games.get({
        query: {
          limit: GAME_COUNT,
          withoutTournaments: true,
          kind: filter.value === "all" ? undefined : filter.value,
        },
      }),
    ),
  { watch: [filter] },
);
</script>

<template>
  <section class="HomeRecentGames">
    <h2 class="title">Zuletzt gespielt</h2>
    <ChipTabs v-model="filter" :options="GAME_FILTERS" label="Spielart" />
    <p v-if="!data" class="bp-empty">
      Die Spiele konnten nicht geladen werden.
    </p>
    <p v-else-if="!data.games.length" class="bp-empty">Noch keine Spiele</p>
    <div v-else class="games" :class="{ 'is-loading': status === 'pending' }">
      <GameCard
        v-for="game in data.games"
        :key="game.id"
        :game="game"
        show-chip
        show-elo
        @changed="refresh()"
      />
    </div>
    <NuxtLink
      :to="{
        path: '/Ergebnisse',
        query: filter === 'all' ? {} : { typ: filter },
      }"
      class="bp-more-button"
      >Alle Ergebnisse<i class="pi pi-chevron-right"
    /></NuxtLink>
  </section>
</template>

<style scoped>
.title {
  margin-bottom: 12px;
  color: var(--bp-text-strong);
  font-size: 22px;
  font-weight: 800;
}
.games {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  column-gap: 10px;
  margin-top: 12px;
}
.is-loading {
  opacity: 0.5;
}
@media (width <= 900px) {
  .title {
    font-size: 20px;
  }
  .games {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
