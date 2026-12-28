<script setup lang="ts">
const route = useRoute();
const { data, error, refresh } = useCompetition(String(route.params.slug));

const TABS = {
  tournament: [
    { value: "schedule", label: "Spielplan" },
    { value: "groups", label: "Gruppen" },
    { value: "teams", label: "Teams" },
    { value: "registrations", label: "Anmeldungen" },
    { value: "settings", label: "Einstellungen" },
  ],
  league: [
    { value: "games", label: "Spiele" },
    { value: "teams", label: "Teams" },
    { value: "settings", label: "Einstellungen" },
  ],
  cup: [
    { value: "rounds", label: "Runden" },
    { value: "teams", label: "Teams" },
    { value: "settings", label: "Einstellungen" },
  ],
};
const tabs = computed(() =>
  data.value ? TABS[data.value.detail.competition.type] : [],
);
// Der Reiter steht in der Adresse, damit Neuladen und Zurueck funktionieren
const tab = computed({
  get: () => {
    const wanted = String(route.query.reiter ?? "");
    if (tabs.value.some(({ value }) => value === wanted)) return wanted;
    // Neu angelegt: erst Teams eintragen
    return data.value?.detail.stages.some(
      ({ matchups, type }) => matchups.length || type === "season",
    ) && data.value.detail.teams.length
      ? tabs.value[0]!.value
      : "teams";
  },
  set: (value) =>
    navigateTo({ query: { ...route.query, reiter: value } }, { replace: true }),
});
const reload = () => refresh();
</script>

<template>
  <div class="competition">
    <header>
      <NuxtLink to="/wettbewerbe" class="back"
        ><i class="pi pi-chevron-left" />Wettbewerbe</NuxtLink
      >
      <h1 v-if="data" class="bp-title">{{ data.detail.competition.name }}</h1>
      <p v-if="data" class="bp-subtitle">
        {{ data.detail.teams.length }} Teams · {{ data.games.length }} Spiele
      </p>
    </header>
    <p v-if="error" class="bp-empty">{{ error.message }}</p>
    <div
      v-else-if="!data"
      class="bp-skeleton"
      style="height: 420px"
      aria-busy="true"
    />
    <template v-else>
      <ChipTabs v-model="tab" :options="tabs" label="Bereich" />
      <TeamsTab v-if="tab === 'teams'" :data="data" @changed="reload" />
      <RegistrationsTab
        v-else-if="tab === 'registrations'"
        :data="data"
        @changed="reload"
      />
      <SettingsTab
        v-else-if="tab === 'settings'"
        :data="data"
        @changed="reload"
      />
      <GroupsTab v-else-if="tab === 'groups'" :data="data" @changed="reload" />
      <CupTab v-else-if="tab === 'rounds'" :data="data" @changed="reload" />
      <ScheduleTab v-else :data="data" @changed="reload" />
    </template>
  </div>
</template>

<style scoped>
.competition {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--bp-text-muted);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}
.back .pi {
  font-size: 11px;
}
</style>
