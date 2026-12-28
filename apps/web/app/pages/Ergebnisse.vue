<script setup lang="ts">
definePageMeta({ isGray: true });
usePageMeta(
  "Ergebnisse",
  "Alle Ergebnisse aus Liga, Cup und offenen Spielen, sortiert nach Spieleabenden",
  { icon: "results" },
);

const PAGE_SIZE = 60;

// /Ergebnisse?typ=league, so laesst sich die Auswahl auch teilen
const route = useRoute();
const filter = computed<GameFilter>({
  get: () =>
    GAME_FILTERS.find(({ value }) => value === route.query.typ)?.value ?? "all",
  set: (value) =>
    void navigateTo(
      { query: value === "all" ? {} : { typ: value } },
      { replace: true },
    ),
});
const search = ref("");
const query = refDelayed(search, 250);

const api = useApi();
const loadGames = (offset: number) =>
  unwrap(
    api.games.get({
      query: {
        limit: PAGE_SIZE,
        offset,
        withoutTournaments: true,
        kind: filter.value === "all" ? undefined : filter.value,
        search: query.value.trim() || undefined,
      },
    }),
  );
const { data, status, refresh } = await useAsyncData(
  "results",
  () => loadGames(0),
  { watch: [filter, query] },
);

// Weitere Seiten haengen an der ersten. Aendert sich die, geht es wieder oben los
const more = shallowRef<NonNullable<typeof data.value>["games"]>([]);
watch(data, () => {
  more.value = [];
});
const games = computed(() => [...(data.value?.games ?? []), ...more.value]);
const hasMore = computed(() => games.value.length < (data.value?.total ?? 0));
const { isBusy, run } = useAction();
const loadMore = () =>
  run(async () => {
    const first = data.value;
    const { games: next } = await loadGames(games.value.length);
    if (first === data.value) more.value = [...more.value, ...next];
  });

// Der letzte Abend kann noch unvollstaendig sein. Er erscheint, sobald aeltere Spiele geladen sind
const entries = computed(() => {
  const timeline = buildGameTimeline(games.value);
  return hasMore.value && timeline.length > 1
    ? timeline.slice(0, -1)
    : timeline;
});
</script>

<template>
  <div class="results">
    <PageHeader title="Ergebnisse" />
    <SearchField
      v-model="search"
      placeholder="Spieler filtern …"
      class="search"
    />
    <ChipTabs v-model="filter" :options="GAME_FILTERS" label="Spielart" />

    <p v-if="!data" class="bp-empty">
      Die Ergebnisse konnten nicht geladen werden.
    </p>
    <p v-else-if="!games.length" class="bp-empty">
      {{
        query.trim()
          ? `Keine Spiele mit „${query.trim()}“`
          : "Noch keine Spiele"
      }}
    </p>
    <div v-else :class="{ 'is-loading': status === 'pending' }">
      <GameTimeline
        class="timeline"
        :entries="entries"
        show-chip
        @changed="refresh()"
      >
        <template #session="{ entry, expanded, setExpanded }">
          <GameSessionCard
            :session="entry"
            :title="formatWeekday(entry.day)"
            noun="Spieler"
            show-chip
            :expanded="expanded"
            @update:expanded="setExpanded"
            @changed="refresh()"
          />
        </template>
      </GameTimeline>
      <button
        v-if="hasMore"
        type="button"
        class="bp-more-button"
        :disabled="isBusy"
        @click="loadMore"
      >
        <i v-if="isBusy" class="pi pi-spin pi-spinner" />Ältere Spiele laden
      </button>
    </div>
  </div>
</template>

<style scoped>
.results {
  max-width: 640px;
  margin: 0 auto;
  padding-top: 8px;
}
.search {
  margin-bottom: 12px;
}
.timeline {
  margin-top: 14px;
}
.is-loading {
  opacity: 0.5;
}
</style>
