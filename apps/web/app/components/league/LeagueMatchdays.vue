<script setup lang="ts">
const props = defineProps<{ data: CompetitionData; slots: LeagueSlots }>();
const matchdays = computed(() => getMatchdays(props.data.games));
const seasonGames = computed(() => getSeasonGames(props.data.games));
const formatSingles = (count: number) =>
  count === 1 ? "1 Einzelspiel" : `${count} Einzelspiele`;
</script>

<template>
  <GameTimeline
    :entries="matchdays"
    :format-singles-count="formatSingles"
    class="matchdays"
  >
    <template #session="{ entry, expanded, setExpanded }">
      <LeagueMatchdayCard
        :matchday="entry"
        :teams="data.detail.teams"
        :season-games="seasonGames"
        :slots="slots"
        :expanded="expanded"
        @update:expanded="setExpanded"
      />
    </template>
  </GameTimeline>
</template>

<style scoped>
.matchdays {
  padding: 12px 0 76px;
}
</style>
