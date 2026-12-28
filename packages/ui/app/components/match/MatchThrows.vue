<script setup lang="ts">
import type { Pair } from "@bipo/shared";

// Alle Wuerfe als Tabelle: Spielzeit | Team 1 | Stand | Team 2. Re-Rack, Nachwurf und Verlaengerung als eigene Zeile
const props = defineProps<{
  game: ThrowGame;
  rows: LogRow[];
  colors: Pair<string>;
}>();

const sideNames = computed(() => getShortSideNames(props.game.sides));
const isTeamGame = computed(() =>
  props.game.sides.some(({ players }) => players.length > 1),
);
const moments = computed(
  () => new Set(getCupMoments(props.game.events).map(({ index }) => index)),
);

// Zuerst nur die Treffer, die Liste der Fehlwuerfe ist lang. Die Wahl bleibt auf dem Geraet
const FILTER_KEY = "bp-timeline-only-hits";
const readFilter = () => {
  try {
    return localStorage.getItem(FILTER_KEY) !== "0";
  } catch {
    return true;
  }
};
const onlyHits = ref(readFilter());
const setOnlyHits = (value: boolean) => {
  onlyHits.value = value;
  try {
    localStorage.setItem(FILTER_KEY, value ? "1" : "0");
  } catch {
    /* bleibt nur bis zum Neuladen */
  }
};
const isQuiet = (row: LogRow) => row.kind === "throw" && row.isQuiet;
const throwCount = computed(
  () => props.rows.filter(({ kind }) => kind === "throw").length,
);
const quietCount = computed(() => props.rows.filter(isQuiet).length);
const shownRows = computed(() =>
  props.rows.filter((row) => !onlyHits.value || !isQuiet(row)),
);

// Aus dem Diagramm: zur Zeile springen und sie kurz aufleuchten lassen
const list = useTemplateRef("list");
const flashIndex = ref<number>();
const show = async (index: number) => {
  if (props.rows.some((row) => row.index === index && isQuiet(row)))
    onlyHits.value = false;
  flashIndex.value = undefined;
  await nextTick();
  flashIndex.value = index;
  list.value
    ?.querySelector(`[data-index="${index}"]`)
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
};
defineExpose({ show });
</script>

<template>
  <div class="MatchThrows">
    <div
      v-if="quietCount"
      class="filter"
      role="radiogroup"
      aria-label="Würfe filtern"
    >
      <button
        type="button"
        role="radio"
        :aria-checked="!onlyHits"
        @click="setOnlyHits(false)"
      >
        Alle Würfe <small>{{ throwCount }}</small>
      </button>
      <button
        type="button"
        role="radio"
        :aria-checked="onlyHits"
        @click="setOnlyHits(true)"
      >
        Nur Treffer <small>{{ throwCount - quietCount }}</small>
      </button>
    </div>

    <div ref="list" class="list" :class="{ 'is-single': !isTeamGame }">
      <div class="head">
        <span
          v-for="side in [0, 1] as const"
          :key="side"
          :style="{ '--side-color': colors[side] }"
          >{{ sideNames[side] }}</span
        >
      </div>
      <div
        v-for="row in shownRows"
        :key="row.index"
        :data-index="row.index"
        class="row"
        :class="[
          row.kind,
          {
            'is-hit': row.kind === 'throw' && !row.isQuiet,
            'is-second': row.side === 1,
            'is-flashing': flashIndex === row.index,
          },
        ]"
        :style="{ '--side-color': colors[row.side] }"
      >
        <span class="time">{{ row.clock }}</span>
        <span v-if="row.kind === 'marker'" class="marker-label">
          <KnechtIcon :name="row.icon" /><span
            ><template v-for="({ text, term }, index) in row.parts" :key="index"
              >{{ index ? " · " : ""
              }}<InfoWord v-if="term" :term="term">{{ text }}</InfoWord
              ><template v-else>{{ text }}</template></template
            ></span
          >
        </span>
        <template v-else>
          <div class="side">
            <span class="text">
              <span v-if="isTeamGame" class="name">{{ row.name }}</span>
              <span class="action"
                ><KnechtIcon :name="row.icon" class="icon" /><span class="label"
                  ><template
                    v-for="({ text, term }, index) in row.parts"
                    :key="index"
                    >{{ index ? " · " : ""
                    }}<InfoWord v-if="term" :term="term">{{ text }}</InfoWord
                    ><template v-else>{{ text }}</template></template
                  ></span
                ></span
              >
            </span>
            <span
              class="dot"
              :class="{ 'is-moment': moments.has(row.index) }"
            />
          </div>
          <span class="score"
            ><span
              v-for="side in [0, 1] as const"
              :key="side"
              :style="
                row.scoringSide === side ? { color: colors[side] } : undefined
              "
              >{{ formatScore(row.score[side]) }}</span
            ></span
          >
        </template>
      </div>
      <div class="final">
        Endstand
        <b>{{
          game.sides.map(({ score }) => formatScore(score)).join(" : ")
        }}</b>
      </div>
    </div>
  </div>
</template>

<style scoped>
.MatchThrows {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.filter {
  display: flex;
  gap: 6px;
}
.filter button {
  padding: 6px 12px;
  border: 1.5px solid var(--bp-border);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text);
  font-size: 13px;
  font-weight: 700;
}
.filter button[aria-checked="true"] {
  border-color: var(--bp-text-strong);
  background: var(--bp-text-strong);
  color: var(--bp-surface);
}
.filter small {
  margin-left: 3px;
  font-weight: 500;
  opacity: 0.75;
}
.list {
  display: flex;
  flex-direction: column;
}
.head,
.row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) 50px minmax(0, 1fr);
  column-gap: 6px;
  align-items: center;
  padding: 5px 6px;
  border-bottom: 1px solid var(--bp-border);
}
/* Wer auf welcher Seite steht, bleibt beim Scrollen sichtbar */
.head {
  position: sticky;
  z-index: 1;
  top: var(--sheet-top, var(--app-header-height));
  align-items: end;
  background: var(--bp-surface);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
}
.head span {
  grid-column: 2;
  color: var(--side-color);
  text-align: right;
  overflow-wrap: anywhere;
}
.head span + span {
  grid-column: 4;
  text-align: left;
}
.row {
  min-height: 34px;
}
.is-hit {
  min-height: 44px;
  background: color-mix(in srgb, var(--side-color) 12%, var(--bp-surface));
}
.time {
  font-size: 11px;
  color: var(--bp-text-muted);
  font-variant-numeric: tabular-nums;
}
.side {
  display: flex;
  grid-row: 1;
  grid-column: 2;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
}
.text {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  min-width: 0;
  line-height: 1.2;
}
/* Team 2 gespiegelt, der Punkt steht immer zur Mitte hin */
.is-second .side {
  grid-column: 4;
  flex-direction: row-reverse;
}
.is-second .text {
  align-items: flex-start;
}
.dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--bp-border-strong);
}
.is-hit .dot {
  width: 9px;
  height: 9px;
  background: var(--side-color);
}
.is-moment {
  box-shadow:
    0 0 0 2px var(--bp-surface),
    0 0 0 3.5px var(--side-color);
}
.name {
  font-size: 13px;
  font-weight: 600;
  color: var(--bp-text-muted);
}
.is-hit .name {
  font-weight: 800;
  color: var(--bp-text-strong);
}
.action {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  font-size: 11px;
  color: var(--bp-text-muted);
}
.icon {
  width: 13px;
  height: 13px;
}
.is-hit .icon {
  color: var(--side-color);
}
.label {
  min-width: 0;
}
.is-hit .label {
  font-weight: 600;
  color: var(--bp-text);
}
.is-single .action {
  font-size: 12px;
}
.is-single .icon {
  width: 15px;
  height: 15px;
}
.score {
  grid-row: 1;
  grid-column: 3;
  text-align: center;
  font-size: 14px;
  font-weight: 800;
  color: var(--bp-text-subtle);
  font-variant-numeric: tabular-nums;
}
.score span + span::before {
  content: ":";
  color: var(--bp-text-subtle);
}
.marker-label {
  display: inline-flex;
  grid-column: 2 / 5;
  justify-self: center;
  align-items: center;
  gap: 5px;
  padding: 2px 10px;
  border: 1.5px solid var(--side-color);
  border-radius: 999px;
  color: var(--bp-text);
  font-size: 11px;
  font-weight: 700;
}
.is-flashing {
  animation: flash 1.6s ease-out;
}
@keyframes flash {
  0%,
  40% {
    background: color-mix(in srgb, var(--side-color) 35%, var(--bp-surface));
  }
}
.final {
  align-self: center;
  margin-top: 6px;
  padding: 3px 12px;
  border-radius: 999px;
  background: var(--bp-fill-soft);
  font-size: 12px;
  color: var(--bp-text-muted);
}
.final b {
  color: var(--bp-text-strong);
}
</style>
