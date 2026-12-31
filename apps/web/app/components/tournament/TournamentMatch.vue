<script setup lang="ts">
// Eine Paarung im Spielplan: ihr Spiel oder, solange es fehlt, wer dort antritt
const props = defineProps<{
  data: CompetitionData;
  matchup: Matchup;
  placeholders?: [string, string];
}>();
const games = computed(() =>
  props.data.games
    .filter(({ matchupId }) => matchupId === props.matchup.id)
    .reverse(),
);
</script>

<template>
  <div class="TournamentMatch">
    <!-- Das Datum ist fuer alle Spiele gleich -->
    <GameCard
      v-for="game in games"
      :key="game.id"
      :game="game"
      timestamp="none"
    />
    <MatchElement
      v-if="!games.length"
      :match="toOpenMatch(data.detail, matchup)"
      :placeholders="placeholders"
      compact
    />
  </div>
</template>
