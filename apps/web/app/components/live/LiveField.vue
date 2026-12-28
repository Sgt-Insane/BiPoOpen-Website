<script setup lang="ts">
import {
  MATCH_FORMATION_NAMES,
  type LiveGame,
  type TeamIndex,
} from "@bipo/shared";

// Spielfeld des Knechts zum Zuschauen, nichts antippbar.
// Schmal: Teams oben und unten wie im Spielermodus. Breit: links und rechts wie beim Schiri. Nur im Browser
const props = defineProps<{ live: LiveGame }>();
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

const wideQuery = window.matchMedia("(min-width: 700px)");
const isWide = ref(wideQuery.matches);
const onWideChange = (event: MediaQueryListEvent) => {
  isWide.value = event.matches;
};
onMounted(() => wideQuery.addEventListener("change", onWideChange));
onBeforeUnmount(() => wideQuery.removeEventListener("change", onWideChange));
</script>

<template>
  <div class="LiveField" :class="{ 'is-wide': isWide }">
    <template v-if="isWide">
      <div
        v-for="side in [0, 1] as const"
        :key="side"
        class="side"
        :class="{ 'is-target': isTarget(side) }"
      >
        <KnechtPlayers
          :game="field"
          :team-index="side"
          :compact="isTarget(side)"
          readonly
        />
        <div class="rack">
          <KnechtRack
            :game="field"
            :team-index="side"
            :direction="side ? 'right' : 'left'"
            :is-target="isTarget(side)"
            :owners="owners.racks[side]"
            show-drinkers
            readonly
          />
          <span v-if="formations[side]" class="formation">{{
            formations[side]!.name
          }}</span>
        </div>
      </div>
    </template>
    <template v-else>
      <KnechtPlayers
        :game="field"
        :team-index="1"
        :compact="isTarget(1)"
        readonly
      />
      <div
        v-for="side in [1, 0] as const"
        :key="side"
        class="rack"
        :class="{ 'is-target': isTarget(side) }"
      >
        <KnechtRack
          :game="field"
          :team-index="side"
          :direction="side ? 'up' : 'down'"
          :is-target="isTarget(side)"
          :owners="owners.racks[side]"
          show-drinkers
          readonly
        />
        <span v-if="formations[side]" class="formation">{{
          formations[side]!.name
        }}</span>
      </div>
      <KnechtPlayers
        :game="field"
        :team-index="0"
        :compact="isTarget(0)"
        readonly
      />
    </template>
    <span v-if="matchFormation" class="formation is-match">{{
      MATCH_FORMATION_NAMES[matchFormation]
    }}</span>
    <KnechtCelebration
      :celebration="field.celebration.value"
      class="celebration"
    />
  </div>
</template>

<style scoped>
/* Masse wie im Knecht: Der Tisch, auf den geworfen wird, ist groesser */
.LiveField {
  position: relative;
  display: flex;
  flex-direction: column;
  height: clamp(380px, 50svh, 480px);
  border-radius: 16px;
  background: var(--bp-surface);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06);
  overflow: hidden;
}
.LiveField.is-wide {
  flex-direction: row;
  height: 340px;
}
/* Name der Stellung in der Ecke neben den Bechern */
.formation {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 2;
  max-width: calc(100% - 16px);
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--bp-surface);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  color: var(--bp-text-strong);
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
}
/* Beide Tische zusammen: mittig zwischen den Racks */
.formation.is-match {
  right: auto;
  bottom: auto;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.rack {
  position: relative;
}
.rack,
.side {
  flex: 2 1 0;
  min-width: 0;
  min-height: 0;
  transition: flex-grow 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}
.side {
  display: flex;
  flex-direction: column;
}
.is-target {
  flex-grow: 3;
}
.rack + .rack {
  border-top: 2px solid var(--bp-surface);
}
.side + .side {
  border-left: 2px solid var(--bp-surface);
}
/* Zuschauer muessen weiter scrollen koennen, auch waehrend einer Animation */
.celebration {
  pointer-events: none;
}
</style>
