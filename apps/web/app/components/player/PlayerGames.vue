<script setup lang="ts">
import type { Game } from "@bipo/shared";

// Letzte Spiele, neueste zuerst. Weitere kommen seitenweise nach
const props = defineProps<{ playerId: string }>();
const emit = defineEmits<{ changed: [] }>();
const { request, games, total, remaining, hasMore, isBusy, loadMore, reload } =
  useGamePages(
    `player-games-${props.playerId}`,
    { playerId: props.playerId, onlyRanked: true },
    { previewCount: 5 },
  );
await request;
const onChanged = async () => {
  await reload();
  emit("changed");
};
const hasWon = ({ sides: [side1, side2] }: Game) =>
  side1.players.some(({ player }) => player?.id === props.playerId)
    ? side1.score > side2.score
    : side2.score > side1.score;
</script>

<template>
  <section v-if="games.length">
    <div class="bp-section-head">
      <h2>Letzte Spiele</h2>
      <button
        v-if="!hasMore && remaining > 0"
        type="button"
        class="all"
        :disabled="isBusy"
        @click="loadMore"
      >
        Alle {{ total.toLocaleString("de-DE") }} <i class="pi pi-angle-right" />
      </button>
    </div>
    <GameCard
      v-for="game in games"
      :key="game.id"
      :game="game"
      show-chip
      show-elo
      @changed="onChanged"
    >
      <template #meta
        ><span class="result" :class="hasWon(game) ? 'is-win' : 'is-loss'">{{
          hasWon(game) ? "Sieg" : "Niederlage"
        }}</span></template
      >
    </GameCard>
    <button
      v-if="hasMore && remaining > 0"
      type="button"
      class="bp-more-button"
      :disabled="isBusy"
      @click="loadMore"
    >
      Mehr anzeigen ({{ remaining.toLocaleString("de-DE") }} weitere)
    </button>
  </section>
</template>

<style scoped>
.all {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--main-color);
  font-size: 14px;
  font-weight: 700;
}
.result {
  margin-left: auto;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}
.is-win {
  background: color-mix(in srgb, var(--bp-success) 15%, transparent);
  color: var(--bp-success);
}
.is-loss {
  background: color-mix(in srgb, var(--bp-danger) 15%, transparent);
  color: var(--bp-danger);
}
</style>
