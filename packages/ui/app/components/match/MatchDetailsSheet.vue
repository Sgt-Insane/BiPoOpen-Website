<script setup lang="ts">
// Einzelheiten zu einem gespielten Spiel: Spielverlauf vom Knecht, sonst die Wuerfe je Spieler. Geoeffnet von MatchElement
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ match: Match }>();

const hasTimeline = computed(() => hasMatchTimeline(props.match));
const isTeamGame = computed(() => isTeamMatch(props.match));
const nameGroup = createFitTextGroup();
</script>

<template>
  <BottomSheet v-model:visible="visible" :fit="!hasTimeline">
    <template #header>
      <div>
        <h2 class="sheet-title">Spieldetails</h2>
        <div v-if="match.playedAt" class="date">
          {{ formatGameTime(match.playedAt) }}
        </div>
      </div>
      <MatchShare v-if="match.id" :match="match" :game-id="match.id" />
    </template>
    <!-- Knecht-Spiele zeigen die Spieler im Verlauf, sonst stehen sie unter ihrem Team -->
    <MatchElementSide
      v-for="side in [0, 1] as const"
      :key="side"
      class="side"
      :side="match.sides[side]"
      :elo="match.elo?.[side]"
      :is-winner="isWinningSide(match, side)"
      :is-loser="isWinningSide(match, side ? 0 : 1)"
      :win-color="
        match.hasEvents ? getSideColor(match.cupColors, side) : undefined
      "
      :is-detailed="!(hasTimeline && isTeamGame)"
      :name-group="nameGroup"
    />
    <MatchVideo v-if="match.hasVideo && match.id" :game-id="match.id" />
    <MatchTimeline v-if="hasTimeline" :game-id="match.id!" />
  </BottomSheet>
</template>

<style scoped>
.date {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.side ~ * {
  margin-top: 6px;
}
</style>
