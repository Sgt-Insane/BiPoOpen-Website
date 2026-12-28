<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
usePageMeta(
  () => `League Cup ${formatSeason(props.data.detail.competition.season!)}`,
  () => {
    const { detail, standings } = props.data;
    const winnerName = getWinnerName(props.data);
    if (winnerName) return `Pokalsieger: ${winnerName}`;
    const stage = detail.stages.at(-1);
    if (!stage) return "Der League Cup startet in Kürze";
    const pairings = stage.matchups.filter(({ isBye }) => !isBye);
    const decided = pairings.filter(
      ({ id }) =>
        standings.matchups.find(({ matchupId }) => matchupId === id)
          ?.winnerTeamId,
    );
    return `${stage.name}: ${decided.length} von ${pairings.length} Paarungen entschieden`;
  },
  () => getLeaguePreview(props.data),
);
</script>

<template>
  <LeagueCup :data="data" @changed="emit('changed')" />
</template>
