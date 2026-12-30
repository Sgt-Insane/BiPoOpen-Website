<script setup lang="ts">
import {
  getNachwurfThrowsLeft,
  MATCH_FORMATION_NAMES,
  type LiveGame,
  type TeamIndex,
} from "@bipo/shared";

// Spielfeld des Knechts zum Zuschauen, nichts antippbar.
// Immer quer: links leftSide, rechts das andere Team, darunter jeweils die eigenen Becher. Nur im Browser
const props = defineProps<{
  live: LiveGame;
  leftSide: TeamIndex;
  status: string | null; // statt "Am Zug", z.B. "Pausiert"
  lastThrow: string | null;
  isTableFirst: boolean; // Tisch ueber den Spielern, direkt unter dem Live-Video
}>();
// Der neue Stand passt nicht zum angezeigten Spiel: Feld neu aufbauen
const emit = defineEmits<{ reset: [] }>();

animationMode.value = "player";
const { cupColors, rules } = props.live.state;
const match = reactive({
  ...toKnechtMatch(props.live.game),
  cupColors,
  rules,
});
const field = useKnechtGame(
  match,
  props.live.state.startSide,
  props.live.state.actions,
);
watch(
  () => props.live.state,
  ({ startSide, actions, cupColors }) => {
    match.cupColors = cupColors;
    field.startTeamIndex.value ??= startSide;
    // Animationen wie auf den Handys am Tisch, aber ohne Ton
    if (
      field.startTeamIndex.value !== startSide ||
      field.syncActions(actions, true)
    )
      emit("reset");
  },
);

const owners = computed(() => getCupOwners(field.state.value));
// Name bleibt stehen, solange die Becher so stehen
const formations = computed(() =>
  ([0, 1] as const).map((side) => getRackFormation(field.state.value, side)),
);
const matchFormation = computed(() => getLiveMatchFormation(field.state.value));
const isTarget = (side: TeamIndex) =>
  field.state.value.status === "playing" &&
  field.state.value.activeTeamIndex !== side;

const order = computed(() => [props.leftSide, getEnemy(props.leftSide)]);
const activeSide = computed(() =>
  field.state.value.status === "playing"
    ? field.state.value.activeTeamIndex
    : null,
);
const turnLabel = computed(() => {
  if (activeSide.value === null) return "";
  const badge = getTurnBadge(field.state.value, match, activeSide.value);
  if (badge !== "Nachwurf") return badge;
  const left = getNachwurfThrowsLeft(field.state.value);
  return `${badge} · noch ${left} ${left === 1 ? "Wurf" : "Würfe"}`;
});
</script>

<template>
  <div class="LiveField" :class="{ 'is-table-first': isTableFirst }">
    <div class="teams">
      <LivePlayers
        v-for="side in order"
        :key="side"
        :game="field"
        :sides="live.game.sides"
        :team-index="side"
        :is-right="side !== leftSide"
      />
    </div>
    <div class="turn">
      <span v-if="status" class="turn-label is-status">{{ status }}</span>
      <!-- Der Pfeil zeigt, wohin gerade geworfen wird -->
      <span
        v-else-if="activeSide !== null"
        class="turn-label"
        :style="{ '--side-color': getTeamColor(match, activeSide) }"
        ><i v-if="activeSide !== leftSide" class="pi pi-arrow-left" />{{
          turnLabel
        }}<i v-if="activeSide === leftSide" class="pi pi-arrow-right"
      /></span>
      <span v-if="lastThrow" class="last-throw">{{ lastThrow }}</span>
    </div>
    <div class="table">
      <div v-for="side in order" :key="side" class="rack">
        <KnechtRack
          :game="field"
          :team-index="side"
          :direction="side === leftSide ? 'left' : 'right'"
          :is-target="isTarget(side)"
          :owners="owners.racks[side]"
          show-drinkers
          readonly
        />
        <span v-if="formations[side]" class="formation">{{
          formations[side]!.name
        }}</span>
      </div>
      <span v-if="matchFormation" class="formation is-match">{{
        MATCH_FORMATION_NAMES[matchFormation]
      }}</span>
    </div>
    <KnechtCelebration
      :celebration="field.celebration.value"
      class="celebration"
    />
  </div>
</template>

<style scoped>
.LiveField {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--bp-surface);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06);
  overflow: hidden;
}
.teams {
  display: flex;
}
.is-table-first {
  flex-direction: column-reverse;
}
.turn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px;
}
.last-throw {
  color: var(--bp-text-muted);
  font-size: 13px;
  text-align: center;
}
.turn-label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  border-radius: 15px;
  background: var(--side-color);
  color: white;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}
.is-status {
  background: var(--bp-inverse-bg);
  color: var(--bp-inverse-text);
}
.turn-label .pi {
  font-size: 11px;
}
/* Ein gemeinsamer Tisch, die Linie trennt die Seiten */
.table {
  position: relative;
  display: flex;
  height: clamp(180px, 54vw, 320px);
  margin: 0 8px 8px;
  border-radius: 10px;
  background: var(--bp-fill);
  box-shadow: inset 0 0 0 2px var(--bp-border-strong);
}
.rack {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
}
.rack + .rack {
  border-left: 2px dashed var(--bp-border-strong);
}
.is-table-first .table {
  margin: 8px 8px 0;
}
/* Name der Stellung unter den Bechern */
.formation {
  position: absolute;
  bottom: 6px;
  left: 50%;
  z-index: 2;
  max-width: calc(100% - 12px);
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--bp-surface);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  color: var(--bp-text-strong);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
/* Beide Tische zusammen: mittig zwischen den Racks */
.formation.is-match {
  top: 50%;
  bottom: auto;
  transform: translate(-50%, -50%);
}
/* Zuschauer muessen weiter scrollen koennen, auch waehrend einer Animation */
.celebration {
  pointer-events: none;
}
</style>
