<script setup lang="ts">
import type { LeagueSettings } from "@bipo/shared";

// Auch unter /League/2026-27/2 und, fuer die 1. Liga, /League/2026-27
definePageMeta({ alias: ["", ":league?"] });
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const slots = computed(
  () => props.data.detail.competition.settings as LeagueSettings,
);
usePageMeta(
  () => getLeagueTitle(props.data),
  () => {
    const { detail, games } = props.data;
    const winnerName = getWinnerName(props.data);
    if (winnerName) return `Meister: ${winnerName}`;
    if (!games.length)
      return `${detail.teams.length} Teams kämpfen um die Meisterschaft`;
    const [first, second, third] = getLeagueTable(
      detail,
      getSeasonGames(games),
    ).map(({ teamId }) => detail.teams.find(({ id }) => id === teamId)?.name);
    return `Tabellenführer ist ${first}${third ? ` vor ${second} und ${third}` : ""}`;
  },
  () => getLeaguePreview(props.data),
);
</script>

<template>
  <LeagueStandings :data="data" :slots="slots" @changed="emit('changed')" />
</template>
