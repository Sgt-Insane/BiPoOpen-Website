<script setup lang="ts">
import type { Game } from "@bipo/shared";

const PAGE_SIZE = 30;
const FILTERS = [
  { value: "all", label: "Alle" },
  { value: "open", label: "Offen" },
  { value: "league", label: "Liga" },
  { value: "cup", label: "Pokal" },
  { value: "tournament", label: "Turnier" },
  { value: "deleted", label: "Gelöscht" },
  { value: "videos", label: "Videos" },
] as const;

const api = useApi();
const { isBusy, run } = useAction();
const { openEntry } = useGameSheets();
const filter = ref<(typeof FILTERS)[number]["value"]>("all");
const search = ref("");
const games = shallowRef<Game[]>();
const total = ref(0);

const load = async (offset: number, limit: number) => {
  const kind =
    filter.value === "all" ||
    filter.value === "deleted" ||
    filter.value === "videos"
      ? undefined
      : filter.value;
  return unwrap(
    api.games.get({
      query: {
        kind,
        deleted: filter.value === "deleted" || undefined,
        search: search.value.trim() || undefined,
        limit,
        offset,
      },
    }),
  );
};
// Nur die Antwort auf die letzte Eingabe zaehlt
let request = 0;
const reload = async (limit = PAGE_SIZE) => {
  const current = ++request;
  try {
    const result = await load(0, limit);
    if (current !== request) return;
    ({ games: games.value, total: total.value } = result);
  } catch (error) {
    if (current === request) await run(() => Promise.reject(error));
  }
};
// Nach einer Aenderung bleibt die Liste so lang, wie sie war
const refresh = () =>
  reload(Math.min(200, Math.max(PAGE_SIZE, games.value?.length ?? 0)));
const loadMore = () =>
  run(async () => {
    const current = request;
    const result = await load(games.value!.length, PAGE_SIZE);
    if (current === request) games.value = [...games.value!, ...result.games];
  });

watch(
  filter,
  () => {
    games.value = undefined;
    if (filter.value !== "videos") void reload();
  },
  { immediate: true },
);
let timer: ReturnType<typeof setTimeout> | undefined;
watch(search, () => {
  clearTimeout(timer);
  timer = setTimeout(reload, 250);
});
</script>

<template>
  <div class="games">
    <header class="page-head">
      <div>
        <h1 class="bp-title">Verwaltung</h1>
        <p class="bp-subtitle">
          {{
            filter === "videos"
              ? "Highlight-Videos"
              : games
                ? `${total.toLocaleString("de-DE")} Spiele · neueste zuerst`
                : "Spiele werden geladen"
          }}
        </p>
      </div>
      <button
        type="button"
        class="bp-btn bp-btn--primary"
        @click="openEntry({}, refresh)"
      >
        <i class="pi pi-plus" />Offenes Spiel
      </button>
    </header>
    <SearchField
      v-if="filter !== 'videos'"
      v-model="search"
      placeholder="Spieler oder Team suchen"
    />
    <ChipTabs v-model="filter" :options="[...FILTERS]" label="Art der Spiele" />

    <GameVideos v-if="filter === 'videos'" />
    <div v-else-if="!games" aria-busy="true">
      <div
        v-for="index in 6"
        :key="index"
        class="bp-skeleton bp-skeleton-match"
      />
    </div>
    <p v-else-if="!games.length" class="bp-empty">
      {{
        search.trim() ? `Keine Spiele mit „${search.trim()}“` : "Keine Spiele"
      }}
    </p>
    <div v-else>
      <GameCard
        v-for="game in games"
        :key="game.id"
        :game="game"
        editable
        show-chip
        @changed="refresh"
      />
      <button
        v-if="games.length < total"
        type="button"
        class="bp-btn bp-btn--wide"
        :disabled="isBusy"
        @click="loadMore"
      >
        Mehr laden
      </button>
    </div>
  </div>
</template>

<style scoped>
.games {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
