<script setup lang="ts">
import {
  countAirballs,
  getFinalPlayerPoints,
  getFireState,
  getPlayerOpenThrows,
  getTeamPoints,
  type LiveGame,
  type TeamIndex,
} from "@bipo/shared";

// Wer auf dieser Seite des Tischs steht und wie viel getroffen hat. Rechts ist gespiegelt: Bilder aussen, Treffer innen
const props = defineProps<{
  game: KnechtGame;
  sides: LiveGame["game"]["sides"];
  teamIndex: TeamIndex;
  isRight: boolean;
}>();

const state = computed(() => props.game.state.value);
const side = computed(() => props.sides[props.teamIndex]);
const isActive = computed(
  () =>
    state.value.status === "playing" &&
    state.value.activeTeamIndex === props.teamIndex,
);
const score = computed(() =>
  formatPoints(getTeamPoints(state.value)[props.teamIndex]),
);
// Airballs bis zum naechsten Shot
const airballs = computed(
  () => countAirballs(state.value.turns, props.teamIndex) % 3,
);
const players = computed(() => {
  const names = getShortNames(props.sides)[props.teamIndex]!;
  const points = getFinalPlayerPoints(state.value)[props.teamIndex]!;
  const allowed = isActive.value ? props.game.allowedThrowers.value : [];
  return side.value.players.map(({ player }, index) => ({
    name: names[index]!,
    fullName: player?.name ?? names[index]!,
    imageId: player?.imageId,
    points: formatPoints(points[index] ?? 0),
    fire: getFireState(state.value, props.teamIndex, index),
    // Solange beide werfen koennten, ist noch nicht bekannt, wer wirft
    isThrower: allowed.length === 1 && allowed[0] === index,
    isDone:
      isActive.value &&
      props.game.playersDone.value.includes(index) &&
      !getPlayerOpenThrows(state.value, props.teamIndex, index).length,
  }));
});
</script>

<template>
  <div
    class="LivePlayers"
    :class="{ 'is-active': isActive, 'is-right': isRight }"
    :style="{ '--side-color': getTeamColor(game.match, teamIndex) }"
  >
    <div class="team">
      <PlayerAvatar
        v-if="side.team?.logoId"
        :name="side.team.name"
        :image-id="side.team.logoId"
        is-team
      />
      <span v-fit-text class="team-name">{{
        side.team?.name ?? "Treffer"
      }}</span>
      <span
        v-if="airballs"
        class="airballs"
        :title="`${airballs} von 3 Airballs bis zum Shot`"
        >🥃 {{ airballs }}/3</span
      >
      <b class="score">{{ score }}</b>
    </div>
    <div
      v-for="(player, index) in players"
      :key="index"
      class="player"
      :class="{ 'is-thrower': player.isThrower, 'is-done': player.isDone }"
      :title="player.fullName"
    >
      <PlayerAvatar :name="player.fullName" :image-id="player.imageId" />
      <span v-fit-text class="name">{{ player.name }}</span>
      <KnechtIcon
        v-if="player.fire"
        :name="player.fire === 'on-fire' ? 'onfire' : 'heating'"
        class="fire"
        role="img"
        :aria-label="player.fire === 'on-fire' ? 'On Fire' : 'Heaten Up'"
      />
      <b class="points" :aria-label="`${player.points} getroffen`">{{
        player.points
      }}</b>
    </div>
  </div>
</template>

<style scoped>
.LivePlayers {
  --avatar-size: 30px;
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 6px;
  border-top: 4px solid var(--side-color);
  transition: background 0.25s ease;
}
.is-active {
  background: color-mix(in srgb, var(--side-color) 14%, var(--bp-surface));
}
.team {
  --avatar-size: 24px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px 0;
}
.team-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.airballs {
  flex-shrink: 0;
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 700;
}
/* Beide Zahlen stehen innen nebeneinander, wie auf einer Anzeigetafel */
.score {
  flex-shrink: 0;
  min-width: 28px;
  color: var(--bp-text-strong);
  font-size: 28px;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: 1.1;
  text-align: center;
}
.player {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px 8px;
  border-radius: 12px;
  transition: opacity 0.2s ease;
}
.is-right .player,
.is-right .team {
  flex-direction: row-reverse;
}
.is-right .name,
.is-right .team-name {
  text-align: right;
}
/* Rand in Teamfarbe: So gehoert das Bild sichtbar zu den Bechern darunter */
.player .PlayerAvatar {
  box-shadow:
    0 0 0 2px var(--bp-surface),
    0 0 0 4px var(--side-color);
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}
.fire {
  flex-shrink: 0;
  color: #f76b15;
  font-size: 16px;
}
.points {
  flex-shrink: 0;
  min-width: 22px;
  color: var(--bp-text-muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.is-thrower {
  background: var(--bp-surface);
  box-shadow: 0 0 0 2px var(--side-color);
}
.is-done {
  opacity: 0.5;
}
@media (min-width: 700px) {
  .LivePlayers {
    --avatar-size: 36px;
    padding: 12px;
  }
  .name,
  .points {
    font-size: 16px;
  }
  .score {
    font-size: 36px;
  }
}
</style>
