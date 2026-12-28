<script setup lang="ts">
const props = defineProps<{ data: CompetitionData; slots: LeagueSlots }>();
const emit = defineEmits<{ changed: [] }>();

type Round = "all" | "first" | "second";
const ROUNDS: { value: Round; label: string }[] = [
  { value: "all", label: "Gesamt" },
  { value: "first", label: "Hinrunde" },
  { value: "second", label: "Rückrunde" },
];
const round = ref<Round>("all");

const seasonGames = computed(() => getSeasonGames(props.data.games));
const rounds = computed(() => splitByRound(seasonGames.value));
// Erst mit dem ersten Rueckrundenspiel gibt es etwas zu trennen
const hasSecondRound = computed(() => rounds.value[1].length > 0);
const games = computed(() =>
  !hasSecondRound.value || round.value === "all"
    ? seasonGames.value
    : rounds.value[round.value === "first" ? 0 : 1],
);
// Aufstieg, Final 4 und Abstieg entscheidet nur die Gesamttabelle. Zurueckgezogene Teams stehen nur dort
const isTotal = computed(() => games.value === seasonGames.value);
const teams = computed(() =>
  isTotal.value
    ? props.data.detail.teams
    : getActiveTeams(props.data.detail.teams),
);

const rows = computed(() =>
  getLeagueTable({ teams: teams.value }, games.value),
);
const zones = computed(() =>
  isTotal.value
    ? rows.value.map((_, index) =>
        getZone(index, rows.value.length, props.slots),
      )
    : undefined,
);
const forms = computed(
  () =>
    new Map(teams.value.map(({ id }) => [id, getRecentForm(games.value, id)])),
);

const teamId = ref<string>();
const isTeamOpen = ref(false);
const openTeam = (id: string) => {
  teamId.value = id;
  isTeamOpen.value = true;
};
</script>

<template>
  <div>
    <ChipTabs
      v-if="hasSecondRound"
      v-model="round"
      :options="ROUNDS"
      label="Runde"
      class="rounds"
    />
    <StandingsTable
      :rows="rows"
      :teams="teams"
      :zones="zones"
      :forms="forms"
      class="table"
      :class="{ 'table--first': !hasSecondRound }"
      @select="openTeam"
    >
      <template
        v-if="
          isTotal &&
          (slots.promotionSlots ||
            slots.highlightTopSlots ||
            slots.relegationSlots)
        "
        #default
      >
        <span v-if="slots.promotionSlots" class="bp-zone-promotion"
          >Aufstieg in die 1. Liga</span
        >
        <span
          v-if="slots.highlightTopSlots > slots.promotionSlots"
          class="bp-zone-qualify"
          >Final 4</span
        >
        <span v-if="slots.relegationSlots" class="bp-zone-relegation"
          >Abstieg in die 2. Liga</span
        >
      </template>
    </StandingsTable>
    <LeagueTeamSheet
      v-model:visible="isTeamOpen"
      :data="data"
      :team-id="teamId"
      @changed="emit('changed')"
    />
  </div>
</template>

<style scoped>
.rounds {
  position: sticky;
  z-index: 3;
  top: calc(var(--app-header-height) + var(--league-bar-height));
  padding: 12px 0;
  background: var(--page-gray);
}
.table {
  margin-bottom: 76px; /* Platz fuer den schwebenden Knopf */
}
.table--first {
  margin-top: 12px;
}
</style>
