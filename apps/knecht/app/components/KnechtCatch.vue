<template>
  <!-- Nach einem Nullwurf: hat jemand aus dem Team den Ball gefangen? Ein Tipp auf das Gesicht = er wirft den Trickshot.
         Nicht gefangen: nichts tun, mit dem naechsten Eintrag sind die Gesichter weg. -->
  <div
    class="KnechtCatch"
    :class="{ 'kn-catch--many': players.length > 2 }"
    role="group"
    :aria-label="`${thrower} hat verfehlt. Ball zurück?`"
    :style="{ '--kn-team-color': getTeamColor(game.match, team) }"
    @click.stop
  >
    <span class="kn-catch-label">Ball zurück?</span>
    <button
      v-for="(player, playerIndex) in players"
      :key="playerIndex"
      type="button"
      class="kn-catch-face"
      :aria-label="`${player.name} hat den Ball zurück`"
      @click="$emit('catch', playerIndex)"
    >
      <PlayerAvatar
        :name="player.name"
        :image-id="getPlayerImage(game.match, team, playerIndex).imageId"
        class="kn-catch-avatar"
      />
      <span v-if="players.length <= 2" class="kn-catch-name">{{
        shortNames[playerIndex]
      }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { TeamIndex } from "@bipo/shared";

const props = defineProps<{ game: KnechtGame; team: TeamIndex }>();
defineEmits<{ catch: [player: number] }>();

const players = computed(() => props.game.match.sides[props.team].players);
// Vorname, bei gleichem Vornamen im Spiel mit Initiale
const shortNames = computed(
  () =>
    getShortNames(
      props.game.match.sides.map(({ players }) => ({
        players: players.map(({ name }) => ({ player: { name } })),
      })),
    )[props.team]!,
);
const thrower = computed(() =>
  getPlayerName(
    props.game.match,
    props.team,
    props.game.catchOffer.value?.player ?? 0,
  ),
);
</script>

<style scoped>
.KnechtCatch {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: 100%;
}
.kn-catch-label {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-catch-face {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  height: 44px;
  padding: 0 5px;
  border: 2px solid var(--kn-team-color);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
  pointer-events: auto;
}
.kn-catch-face:active {
  transform: scale(0.95);
}
/* 3-4 Gesichter: enger, sonst reichen sie auf schmalen Handys unter die Knoepfe am Rand */
.kn-catch--many {
  gap: 4px;
}
.kn-catch--many .kn-catch-label {
  font-size: 11px;
}
.kn-catch--many .kn-catch-face {
  padding: 0 4px;
}
.kn-catch-avatar {
  flex-shrink: 0;
  width: 32px !important;
  height: 32px !important;
  min-width: 32px;
  font-size: 12px !important;
}
.kn-catch-name {
  min-width: 0;
  max-width: 78px;
  padding-right: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
