<script setup lang="ts">
import type { TournamentSettings } from "@bipo/shared";

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();

const groups = computed(() => getGroups(props.data));
const settings = computed(
  () => props.data.detail.competition.settings as TournamentSettings,
);
// Steht in der Adresse, damit man eine Gruppe verschicken kann: ?gruppe=B
const route = useRoute();
const index = computed(() =>
  Math.max(
    0,
    groups.value.findIndex(
      (_, position) =>
        getGroupLetter(position) === String(route.query.gruppe).toUpperCase(),
    ),
  ),
);
const tabs = computed(() =>
  groups.value.map(({ stage }, position) => ({
    value: getGroupLetter(position),
    label: getGroupLetter(position),
    title: stage.name,
  })),
);
const group = computed(() => groups.value[index.value]);
const nextRound = computed(
  () => props.data.detail.stages.find(({ type }) => type === "ko")?.name,
);
const zones = computed(() =>
  group.value?.rows.map((_, place): Zone =>
    place < settings.value.advancingTeamsPerGroup ? "qualify" : null,
  ),
);

const top = useTemplateRef("top");
// Wer weiter unten war, faengt bei der neuen Gruppe wieder oben an
const show = async (newIndex: number) => {
  if (!groups.value[newIndex]) return;
  await navigateTo(
    { query: { ...route.query, gruppe: getGroupLetter(newIndex) } },
    { replace: true },
  );
  if (top.value && top.value.getBoundingClientRect().top < 0)
    top.value.scrollIntoView();
};
const swipe = useSwipe((direction) => show(index.value + direction));

const teamId = ref<string>();
const isTeamOpen = ref(false);
const openTeam = (id: string) => {
  teamId.value = id;
  isTeamOpen.value = true;
};
</script>

<template>
  <p v-if="!group" class="bp-empty">Die Gruppen stehen noch nicht fest.</p>
  <div v-else ref="top" class="TournamentGroups">
    <GroupTabs
      :model-value="getGroupLetter(index)"
      :options="tabs"
      @update:model-value="
        show(tabs.findIndex(({ value }) => value === $event))
      "
    />
    <div :key="group.stage.id" class="group" v-on="swipe">
      <h2>{{ group.stage.name }}</h2>
      <StandingsTable
        :rows="group.rows"
        :teams="data.detail.teams"
        :zones="zones"
        :show-difference="settings.hasScores"
        show-players
        @select="openTeam"
      >
        <span v-if="nextRound" class="bp-zone-qualify">{{ nextRound }}</span>
      </StandingsTable>
      <h2 class="games-title">Spiele</h2>
      <TournamentMatch
        v-for="matchup in group.stage.matchups"
        :key="matchup.id"
        :data="data"
        :matchup="matchup"
        @changed="emit('changed')"
      />
    </div>
    <TournamentTeamSheet
      v-model:visible="isTeamOpen"
      :data="data"
      :team-id="teamId"
      @changed="emit('changed')"
    />
  </div>
</template>

<style scoped>
.TournamentGroups {
  --group-tabs-top: calc(var(--app-header-height) + 45px);
  scroll-margin-top: var(--group-tabs-top);
}
.group {
  animation: appear 0.2s ease;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
h2 {
  margin: 4px 0 10px;
  color: var(--main-color);
  font-size: 22px;
  line-height: 1.3;
}
.games-title {
  margin-top: 24px;
}
</style>
