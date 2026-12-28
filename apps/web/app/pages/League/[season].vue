<script setup lang="ts">
import wheelIcon from "../../assets/league/wheel.png";

// Rahmen einer Saison: Auswahl von Saison und Liga, laedt die Liga oder den Pokal. Die Reiter liegen im Ordner daneben.
// Fester Schluessel: Beim Wechsel der Saison bleibt der Rahmen stehen
definePageMeta({ key: "league" });

const route = useRoute();
const { shownCompetition } = useSheets();
const { data: competitions } = await useCompetitions();

const seasons = computed(() =>
  [
    ...new Set(
      competitions.value.flatMap(({ type, season }) =>
        type === "league" && season ? season : [],
      ),
    ),
  ]
    .sort()
    .reverse(),
);
const season = computed(() => String(route.params.season));
if (!seasons.value.includes(season.value))
  await navigateTo("/League", { replace: true });
const leagues = computed(() =>
  competitions.value
    .filter(
      ({ type, season: other }) => type === "league" && other === season.value,
    )
    .sort((a, b) => a.division! - b.division!),
);
const cup = computed(() =>
  competitions.value.find(
    ({ type, season: other }) => type === "cup" && other === season.value,
  ),
);
const isCup = computed(() => route.name === "League-season-Pokal");
const division = computed(() =>
  String(route.params.league || leagues.value[0]?.division),
);
const competition = computed(() =>
  isCup.value
    ? cup.value
    : leagues.value.find(
        (league) => String(league.division) === division.value,
      ),
);
if (seasons.value.includes(season.value) && !competition.value)
  throw createError({ statusCode: 404, fatal: true });
const { data, status, refresh } = await useCompetition(
  () => competition.value?.slug,
);

watch(
  competition,
  (value) => {
    shownCompetition.value = value ? { id: value.id, type: value.type } : null;
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  shownCompetition.value = null;
});
// Unter dem Pokal liegt kein grauer Grund
useHead({ bodyAttrs: { class: () => (isCup.value ? "" : "bp-gray-page") } });

// ─── Auswahl ───
const seasonOptions = computed(() =>
  seasons.value.map((value) => ({ value, label: formatSeason(value) })),
);
const leagueOptions = computed(() => [
  ...leagues.value.map(({ division }) => ({
    value: String(division),
    label: `${division}. Liga`,
  })),
  ...(cup.value ? [{ value: CUP_PATH_SEGMENT, label: "League Cup" }] : []),
]);
const isGames = computed(() => route.name === "League-season-league-Spiele");
const league = computed({
  get: () => (isCup.value ? CUP_PATH_SEGMENT : division.value),
  // Wer bei den Spielen ist, bleibt dort
  set: (value) =>
    navigateTo(
      `/League/${season.value}/${value}${isGames.value && value !== CUP_PATH_SEGMENT ? "/Spiele" : ""}`,
      { replace: true },
    ),
});

// Nach einem Wechsel stehen kurz noch die Daten der vorigen Liga da
const shownData = computed(() =>
  data.value && data.value.detail.competition.id === competition.value?.id
    ? data.value
    : null,
);
const tabs = computed(() =>
  [
    { page: "Tabelle", path: "", label: "Tabelle" },
    { page: "Spiele", path: "/Spiele", label: "Spiele" },
    ...(shownData.value && hasFinalFour(shownData.value)
      ? [{ page: "Final-4", path: "/Final-4", label: "Final 4" }]
      : []),
  ].map(({ page, path, label }) => ({
    to: `/League/${season.value}/${division.value}${path}`,
    label,
    isActive: route.name === `League-season-league-${page}`,
  })),
);

const isDrawOpen = ref(false);

// Gilt nur, wenn die Unterseite nicht geladen werden konnte
usePageMeta(
  () => `BiPo League ${formatSeason(season.value)}`,
  "Tabelle, Spieltage und Final 4 der BiPo League",
  { icon: "trophy" },
);
</script>

<template>
  <div
    :style="{
      '--league-bar-height': `${(leagueOptions.length > 1 ? 48 : 0) + (isCup ? 0 : 45)}px`,
    }"
  >
    <header class="head bp-white-band bp-white-band--top">
      <h1 class="bp-title">
        BiPo League
        <InfoWord term="liga" class="info"
          ><i class="pi pi-info-circle"
        /></InfoWord>
      </h1>
      <PillSelect
        v-if="seasonOptions.length > 1"
        :model-value="season"
        :options="seasonOptions"
        label="Saison"
        @update:model-value="navigateTo(`/League/${$event}`)"
      />
    </header>
    <div class="bar bp-white-band">
      <SegmentTabs
        v-if="leagueOptions.length > 1"
        v-model="league"
        :options="leagueOptions"
        label="Liga"
        class="leagues"
      />
      <UnderlineTabs v-if="!isCup" :tabs="tabs" label="Ansicht" />
    </div>

    <template v-if="shownData">
      <p v-if="!isCup && !shownData.detail.teams.length" class="bp-empty">
        Für diese Liga sind noch keine Teams eingetragen.
      </p>
      <NuxtPage v-else :data="shownData" @changed="refresh()" />
      <template v-if="!isCup && shownData.detail.teams.length">
        <FloatingButton
          label="Spiele auslosen"
          :image="wheelIcon"
          @click="isDrawOpen = true"
        />
        <LeagueDrawSheet
          v-model:visible="isDrawOpen"
          :data="shownData"
          :leagues="leagues"
        />
      </template>
    </template>
    <p v-else-if="status === 'error'" class="bp-empty">
      Die Liga konnte nicht geladen werden.
    </p>
    <div v-else class="skeletons" aria-busy="true">
      <div v-for="index in 10" :key="index" class="bp-skeleton" />
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0 14px;
}
.head .bp-title {
  white-space: nowrap;
}
.info {
  min-width: 32px;
  min-height: 32px;
  margin: -6px 0 -6px -8px;
  font-size: 0.55em;
  opacity: 0.55;
  vertical-align: middle;
}
.bar {
  position: sticky;
  z-index: 4;
  top: var(--app-header-height);
}
.leagues {
  margin-bottom: 4px;
}
@media (width <= 350px) {
  .head .bp-title {
    font-size: 25px;
  }
}
.skeletons {
  padding-top: 12px;
}
.skeletons .bp-skeleton {
  height: 52px;
  margin-bottom: 6px;
}
</style>
