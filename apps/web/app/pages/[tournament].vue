<script setup lang="ts">
import type { TournamentSettings } from "@bipo/shared";

// Rahmen aller Turnierseiten: laedt das Turnier einmal, die Reiter liegen als Unterseiten im Ordner daneben
definePageMeta({ isGray: true });

const route = useRoute();
const slug = getTournamentSlug(String(route.params.tournament));
const { data: competitions } = await useCompetitions();
// Hier landet jede Adresse, die es sonst nicht gibt
if (
  !competitions.value.some(
    ({ type, slug: other }) => type === "tournament" && other === slug,
  )
)
  throw createError({ statusCode: 404, fatal: true });
const { data, refresh } = await useCompetition(slug);
if (!data.value)
  throw createError({
    statusCode: 500,
    message: "Das Turnier konnte nicht geladen werden.",
    fatal: true,
  });

const competition = computed(() => data.value!.detail.competition);
const path = getTournamentPath(slug);
const tabs = computed(() =>
  [
    { page: "Gruppenphase", label: "Gruppenphase" },
    { page: "K.o.Phase", label: "K.o.-Phase" },
    ...((competition.value.settings as TournamentSettings).trackPlayerShots
      ? [{ page: "MVP", label: "MVP" }]
      : []),
    ...(hasPhotos(slug) ? [{ page: "Fotos", label: "Fotos" }] : []),
  ].map(({ page, label }) => ({
    to: `${path}/${page}`,
    label,
    isActive: route.name === `tournament-${page}`,
  })),
);

const isDrawn = computed(() => data.value!.detail.stages.length > 0);

// Am Turniertag kommen die Ergebnisse von selbst
const isLive = computed(
  () =>
    !data.value!.standings.ranking.length &&
    competition.value.startsAt?.getFullYear() === new Date().getFullYear(),
);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => {
    if (isLive.value && !document.hidden) void refresh();
  }, 60_000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div v-if="data">
    <h1 class="bp-title title bp-white-band bp-white-band--top">
      {{ competition.name }}
    </h1>
    <PushPrompt
      v-if="isDrawn && isLive"
      title="Ergebnisse live aufs Handy?"
      text="Nachricht zu jedem Spiel in Gruppe und K.o.-Phase"
      :query="{ kategorie: 'tournamentResults' }"
      :storage-key="`bp-push-prompt-${slug}`"
    />
    <template v-if="isDrawn">
      <div class="bar bp-white-band">
        <UnderlineTabs :tabs="tabs" label="Turnier" />
      </div>
      <NuxtPage :data="data" @changed="refresh()" />
    </template>
    <TournamentUpcoming v-else :data="data" />
  </div>
</template>

<style scoped>
.title {
  padding: 10px 0 8px;
}
.bar {
  position: sticky;
  z-index: 4;
  top: var(--app-header-height);
}
</style>
