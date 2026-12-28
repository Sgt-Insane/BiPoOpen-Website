<script setup lang="ts">
import type { Place } from "@bipo/shared";

// Zahlen, beste Spieler und letzte Spiele an einem Ort
const props = defineProps<{ place: Place }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const { data: detail, refresh } = useAsyncData(`place-${props.place.id}`, () =>
  unwrap(api.places({ id: props.place.id }).get()),
);
const { games, remaining, isBusy, loadMore, reload } = useGamePages(
  `place-games-${props.place.id}`,
  { locationId: props.place.id },
  { previewCount: 3 },
);
const { games: allLiveGames } = useLiveGames();
const liveGames = computed(() =>
  allLiveGames.value.filter(({ game }) => game.location?.id === props.place.id),
);
const onChanged = async () => {
  await Promise.all([refresh(), reload()]);
  emit("changed");
};
const formatTally = ({ games, wins }: { games: number; wins: number }) =>
  `${Math.round((wins / games) * 100)} % · ${wins} von ${games} gewonnen`;
</script>

<template>
  <LiveGameCard v-for="live in liveGames" :key="live.id" :live="live" />
  <p v-if="!place.games" class="bp-empty">
    Hier wurde noch kein Spiel mit Standort eingetragen.
  </p>
  <div v-else>
    <div class="stats">
      <div>
        <b>{{ place.games.toLocaleString("de-DE") }}</b><span>{{
          place.games === 1 ? "Spiel hier" : "Spiele hier"
        }}</span>
      </div>
      <div>
        <b>{{ detail?.playerCount ?? "–" }}</b><span>Spieler</span>
      </div>
      <div>
        <b>{{ detail?.hits.toLocaleString("de-DE") ?? "–" }}</b><span
          >Treffer hier</span
        >
      </div>
    </div>
    <template v-if="detail?.best.length">
      <template
        v-for="({ player, rank, ...tally }, index) in detail.best"
        :key="player.id"
      >
        <NuxtLink v-if="!index" :to="getPlayerPath(player)" class="best">
          <PlayerAvatar :name="player.name" :image-id="player.imageId" />
          <span
            ><span class="best-label">👑 Bester Spieler hier</span
            ><b>{{ player.name }}</b
            ><small>{{ formatTally(tally) }}</small></span
          >
        </NuxtLink>
        <NuxtLink v-else :to="getPlayerPath(player)" class="player"
          ><span class="rank">{{ rank }}</span
          ><b>{{ player.name }}</b
          ><small>{{ formatTally(tally) }}</small></NuxtLink
        >
      </template>
      <p class="hint">Nach Siegquote, ab {{ detail.minGames }} Spielen hier</p>
    </template>
    <h3 class="bp-section-title">Letzte Spiele hier</h3>
    <GameCard
      v-for="game in games"
      :key="game.id"
      :game="game"
      show-chip
      show-elo
      @changed="onChanged"
    />
    <button
      v-if="remaining > 0"
      type="button"
      class="bp-more-button"
      :disabled="isBusy"
      @click="loadMore"
    >
      Ältere Spiele laden
    </button>
  </div>
</template>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.stats div {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-fill-soft);
  line-height: 1.35;
}
.stats b {
  font-size: 19px;
  font-weight: 800;
}
.stats span,
small,
.hint {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.best {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 14px;
  background: var(--bp-gold-card);
  color: var(--bp-text-strong);
  line-height: 1.35;
  text-decoration: none;
  --avatar-size: 44px;
}
.best > span:last-child {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.best-label {
  color: var(--bp-gold);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.best b {
  overflow-wrap: anywhere;
}
.player {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 4px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text-strong);
  font-size: 14px;
  text-decoration: none;
}
.player b {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.rank {
  width: 14px;
  color: var(--bp-text-muted);
}
.hint {
  margin-top: 8px;
}
.bp-section-title {
  margin-top: 16px;
}
</style>
