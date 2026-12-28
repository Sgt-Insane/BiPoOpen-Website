<script setup lang="ts">
// Eine Paarung mit gewonnenen Spielen, Antippen zeigt die Spiele
const props = defineProps<{ series: Series; isFinal?: boolean }>();
const emit = defineEmits<{ open: [] }>();
const isClickable = computed(() => props.series.teams.every((team) => team));
const rows = computed(() =>
  props.series.teams.map((team, side) => ({
    team,
    name: team?.name ?? props.series.placeholders[side]!,
    wins: props.series.wins[side],
    isWinner: props.series.winner === side,
    isLoser: props.series.winner !== null && props.series.winner !== side,
  })),
);
</script>

<template>
  <component
    :is="isClickable ? 'button' : 'div'"
    :type="isClickable ? 'button' : undefined"
    class="LeagueSeriesCard"
    :class="{ 'is-champion': isFinal && series.winner !== null }"
    @click="isClickable && emit('open')"
  >
    <span
      v-for="({ team, name, wins, isWinner, isLoser }, side) in rows"
      :key="side"
      class="team"
      :class="{ 'is-winner': isWinner, 'is-loser': isLoser, 'is-open': !team }"
    >
      <PlayerAvatar
        v-if="team"
        is-team
        :name="name"
        :image-id="team.logoId"
        :grayscale="isLoser"
      />
      <span v-fit-text class="name">{{ name }}</span>
      <span v-if="series.games.length" class="wins">{{ wins }}</span>
    </span>
    <span class="footer">
      <template v-if="series.games.length"
        >{{ formatGameCount(series.games.length)
        }}<i class="pi pi-chevron-right"
      /></template>
      <template v-else>Best of {{ series.bestOf }}</template>
    </span>
  </component>
</template>

<style scoped>
.LeagueSeriesCard {
  display: block;
  width: 100%;
  padding: 4px 8px 0;
  border: 1px solid var(--bp-border);
  border-radius: 10px;
  background: var(--bp-surface);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
  color: inherit;
  text-align: left;
  transition: border-color 0.2s ease;
}
button.LeagueSeriesCard:hover {
  border-color: var(--bp-border-strong);
}
.LeagueSeriesCard.is-champion {
  border: 1.5px solid #e2b93b;
  box-shadow: 0 2px 10px rgba(226, 185, 59, 0.25);
}
.team {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  font-size: 13px;
  --avatar-size: 24px;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--bp-text);
  white-space: nowrap;
}
.is-winner .name {
  color: var(--bp-text-strong);
  font-weight: 700;
}
.is-loser .name {
  color: var(--bp-text-subtle);
}
.is-open .name {
  color: var(--bp-text-subtle);
  font-size: 12px;
  font-style: italic;
}
.wins {
  flex-shrink: 0;
  min-width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--bp-fill);
  color: var(--bp-text-strong);
  font-weight: 600;
  line-height: 22px;
  text-align: center;
}
.is-winner .wins {
  background: var(--main-color);
  color: white;
  font-weight: 700;
}
.footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 2px -8px 0;
  padding: 5px 0;
  border-top: 1px solid var(--bp-border);
  color: var(--bp-text-subtle);
  font-size: 11px;
}
.footer .pi {
  font-size: 9px;
}
</style>
