<script setup lang="ts">
import {
  getAccuracy,
  getAwards,
  getThrowTimes,
  type GameDetail,
  type Pair,
  type ThrowStats,
} from "@bipo/shared";

// Spieler eines gezaehlten Spiels mit Bechern, Elo und Titel. Antippen zeigt Wuerfe, Quote und den Weg zum Profil
const props = defineProps<{
  game: GameDetail;
  stats: ThrowStats[][];
  colors: Pair<string>;
}>();

const openKey = ref<string>();
const { playerPath } = useAppConfig();

const teams = computed(() => {
  const { sides, elo, events } = props.game;
  const names = getShortNames(sides);
  const getTime = getThrowTimes(events);
  const entries = sides.flatMap(({ players }, side) =>
    players.map(({ score }, position) => ({
      ...props.stats[side]![position]!,
      side,
      points: score ?? 0,
    })),
  );
  const awards = getAwards(entries);
  let index = 0;
  return ([0, 1] as const).map((side) => ({
    side,
    players: sides[side].players.map(({ player }, position) => {
      const stats = entries[index]!;
      const { average, count } = getTime(side, position);
      return {
        key: `${side}-${position}`,
        player,
        name: player?.name ?? UNKNOWN_PLAYER,
        shortName: names[side]![position],
        points: stats.points,
        throws: stats.throws,
        accuracy: getAccuracy(stats),
        throwTime:
          average === null
            ? null
            : `${average.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`,
        timeCount: count,
        elo:
          player && elo?.[side].find(({ playerId }) => playerId === player.id),
        award: awards[index++],
      };
    }),
  }));
});
</script>

<template>
  <div class="MatchPlayers">
    <div
      v-for="{ side, players } in teams"
      :key="side"
      class="team"
      :style="{ '--side-color': colors[side] }"
    >
      <div
        v-for="{
          key,
          player,
          name,
          shortName,
          points,
          throws,
          accuracy,
          throwTime,
          timeCount,
          elo,
          award,
        } in players"
        :key="key"
        class="player"
        :class="{ 'is-open': openKey === key }"
      >
        <button
          type="button"
          class="summary"
          :aria-expanded="openKey === key"
          @click="openKey = openKey === key ? undefined : key"
        >
          <PlayerAvatar
            :name="name"
            :image-id="player?.imageId"
            class="avatar"
          />
          <span class="main">
            <span class="name">{{ name }}</span>
            <EloChip v-if="elo" :rating="elo.rating" :delta="elo.delta" />
            <span v-if="award" class="award"
              ><b
                ><span aria-hidden="true">{{ award.icon }}</span>
                {{ award.title }}</b
              ><span v-fit-text class="detail">{{ award.detail }}</span></span
            >
          </span>
          <span class="cups"
            ><b>{{ formatScore(points) }}</b
            ><small>Becher</small></span
          >
          <i
            class="pi chevron"
            :class="openKey === key ? 'pi-chevron-up' : 'pi-chevron-down'"
          />
        </button>
        <div v-if="openKey === key" class="details">
          <div class="stats">
            <span
              ><b>{{ throws }}</b
              ><small>Würfe</small></span
            >
            <span
              ><b>{{ accuracy }} %</b><small>Quote</small></span
            >
            <span v-if="throwTime"
              ><b>{{ throwTime }}</b
              ><small>Ø Haltezeit ({{ timeCount }} gemessen)</small></span
            >
          </div>
          <NuxtLink
            v-if="player && playerPath"
            :to="`${playerPath}/${player.slug}`"
            class="profile"
            >Zum Profil von {{ shortName }} <i class="pi pi-angle-right"
          /></NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.MatchPlayers {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.team {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 8px;
  border-left: 3px solid var(--side-color);
}
.player {
  border-radius: 12px;
  transition: background 0.15s;
}
.player.is-open {
  background: color-mix(in srgb, var(--side-color) 12%, var(--bp-surface));
}
.summary {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border: 0;
  background: none;
  text-align: left;
}
.avatar {
  align-self: flex-start;
}
.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  font-size: 12px;
  color: var(--bp-text-muted);
}
.name {
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
  color: var(--bp-text-strong);
  overflow-wrap: anywhere;
}
.award {
  display: flex;
  flex-direction: column;
  margin-top: 2px;
  line-height: 1.35;
}
.award b {
  color: var(--bp-text);
}
.detail {
  overflow: hidden;
  white-space: nowrap;
}
.cups {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.cups b {
  font-size: 26px;
  font-weight: 900;
  line-height: 1;
  color: var(--side-color);
  font-variant-numeric: tabular-nums;
}
.cups small {
  font-size: 11px;
  font-weight: 700;
  color: var(--bp-text-muted);
}
.chevron {
  font-size: 10px;
  color: var(--bp-text-subtle);
}
.details {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 8px 10px 54px;
}
.stats {
  display: flex;
  gap: 22px;
}
.stats span {
  display: flex;
  flex-direction: column;
}
.stats b {
  font-size: 15px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.stats small {
  font-size: 11px;
  color: var(--bp-text-muted);
}
.profile {
  color: var(--main-color);
  font-size: 13px;
  font-weight: 800;
  text-decoration: none;
}
</style>
