<script setup lang="ts">
import { CUP_SPOTS, type ThrowSpot } from "@bipo/shared";

// Trefferkarte: Tisch von oben aus Sicht des Werfers, Aufprallstellen der Fehlwuerfe und getroffene Becher
const props = defineProps<{ throws: ThrowSpot[] }>();

type View = "all" | "hits" | "misses";
const VIEWS: { value: View; label: string }[] = [
  { value: "all", label: "Beides" },
  { value: "hits", label: "Treffer" },
  { value: "misses", label: "Daneben" },
];
const GAMES: { value: ThrowFilter["games"]; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "recent", label: `Letzte ${RECENT_GAMES}` },
];
const STANDING: { value: ThrowFilter["standing"]; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "many", label: "10–7" },
  { value: "some", label: "6–4" },
  { value: "few", label: "3–1" },
];
const KINDS: { value: ThrowFilter["kind"]; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "direct", label: "Direkt" },
  { value: "bouncer", label: "Bouncer" },
  { value: "edge", label: "Kante" },
];
const view = ref<View>("all");
const filter = reactive<ThrowFilter>({
  games: "all",
  standing: "all",
  kind: "all",
});

const id = useId();
const gradientId = `throw-heat-${id}`;
const clipId = `throw-table-${id}`;
const TABLE = {
  x: -MAP_SIZE / 2,
  y: -MAP_BACK,
  width: MAP_SIZE,
  height: MAP_SIZE,
};
const VIEW_BOX = `${TABLE.x - 0.04} ${TABLE.y - 0.04} ${MAP_SIZE + 0.08} ${MAP_SIZE + 0.08}`;

const shown = computed(() => filterThrows(props.throws, filter));
const getByResult = (result: ThrowSpot["result"]) =>
  shown.value.filter((entry) => entry.result === result);
const hits = computed(() => getByResult("hit"));
const misses = computed(() => getByResult("miss"));
const airballs = computed(() => getByResult("airball"));

const hitCounts = computed(() => getHitCounts(hits.value));
const cups = computed(() => {
  const max = Math.max(1, ...hitCounts.value);
  return CUP_SPOTS.map(({ x, y }, cup) => {
    const count = view.value === "misses" ? 0 : hitCounts.value[cup]!;
    return {
      x,
      y: -y,
      count,
      style: { "--share": `${Math.round(20 + (count / max) * 70)}%` },
    };
  });
});

const missSpots = computed(() =>
  view.value === "hits"
    ? []
    : misses.value.map(({ spot }) => spot!).filter(isOnMap),
);
const isHeat = computed(() => missSpots.value.length >= MIN_HEAT_SPOTS);
const heatBlobs = computed(() =>
  isHeat.value ? getHeatBlobs(missSpots.value) : [],
);
// Wo getroffene Bouncer aufkamen: nur auf Wunsch, sonst wird die Karte unuebersichtlich
const bounceSpots = computed(() =>
  view.value === "misses" || filter.kind !== "bouncer"
    ? []
    : hits.value.flatMap(({ spot }) => (spot && isOnMap(spot) ? [spot] : [])),
);

const countLabel = computed(() =>
  [
    view.value !== "misses" &&
      formatCount(hits.value.length, "Treffer", "Treffer"),
    view.value !== "hits" &&
      formatCount(misses.value.length, "Fehlwurf", "Fehlwürfe"),
  ]
    .filter(Boolean)
    .join(" · "),
);
const facts = computed(() => {
  if (view.value === "hits") return [];
  const countSide = (side: ThrowSpot["side"]) =>
    airballs.value.filter((entry) => entry.side === side).length;
  const [left, right] = [countSide("links"), countSide("rechts")];
  const outside = misses.value.length - missSpots.value.length;
  return [
    getMissTendency(misses.value),
    airballs.value.length > 0 &&
      formatCount(airballs.value.length, "Airball", "Airballs") +
        (left || right ? ` (${left} links, ${right} rechts)` : ""),
    outside > 0 &&
      `${formatCount(outside, "Fehlwurf", "Fehlwürfe")} außerhalb der Karte`,
  ].filter((fact): fact is string => !!fact);
});
</script>

<template>
  <section>
    <div class="bp-section-head">
      <h2>Trefferkarte</h2>
      <span class="count">{{ countLabel }}</span>
    </div>
    <div class="card bp-card">
      <SegmentTabs v-model="view" :options="VIEWS" label="Anzeige" />
      <div class="map">
        <svg
          :viewBox="VIEW_BOX"
          role="img"
          :aria-label="`Tisch von oben: ${countLabel}`"
        >
          <defs>
            <radialGradient :id="gradientId">
              <stop offset="0" stop-color="var(--main-color)" />
              <stop
                offset=".45"
                stop-color="var(--main-color)"
                stop-opacity=".55"
              />
              <stop
                offset="1"
                stop-color="var(--main-color)"
                stop-opacity="0"
              />
            </radialGradient>
            <clipPath :id="clipId"><rect v-bind="TABLE" rx=".14" /></clipPath>
          </defs>
          <rect v-bind="TABLE" class="table" rx=".14" />
          <circle
            v-for="({ x, y, count, style }, cup) in cups"
            :key="cup"
            class="cup"
            :class="{ 'is-hit': count }"
            :cx="x"
            :cy="y"
            r=".47"
            :style="style"
          />
          <g :clip-path="`url(#${clipId})`">
            <circle
              v-for="{ key, x, y, opacity } in heatBlobs"
              :key="key"
              :cx="x"
              :cy="-y"
              :r="HEAT_RADIUS"
              :fill="`url(#${gradientId})`"
              :opacity="opacity"
            />
            <circle
              v-for="({ x, y }, index) in isHeat ? [] : missSpots"
              :key="index"
              class="dot"
              :cx="x"
              :cy="-y"
              r=".11"
            />
            <circle
              v-for="({ x, y }, index) in bounceSpots"
              :key="index"
              class="dot is-bounce"
              :cx="x"
              :cy="-y"
              r=".11"
            />
          </g>
          <template v-for="({ x, y, count }, cup) in cups" :key="cup">
            <text v-if="count" :x="x" :y="y">{{ count }}</text>
          </template>
        </svg>
        <span class="thrower">▲ Blick des Werfers</span>
      </div>
      <div class="legend">
        <span v-if="view !== 'misses'"
          ><i class="hit" />getroffener Becher</span
        >
        <span v-if="view !== 'hits'"
          ><i class="miss" />Fehlwurf aufgekommen</span
        >
        <span v-if="bounceSpots.length"
          ><i class="bounce" />Bouncer aufgekommen</span
        >
      </div>

      <!-- Jede Zeile eine Auswahl, alle zusammen gelten -->
      <div class="filters">
        <span>Spiele</span>
        <SegmentTabs v-model="filter.games" :options="GAMES" label="Spiele" />
        <span>Becher</span>
        <SegmentTabs
          v-model="filter.standing"
          :options="STANDING"
          label="Stehende Becher"
        />
        <span>Wurf</span>
        <SegmentTabs v-model="filter.kind" :options="KINDS" label="Wurf" />
      </div>
      <p v-for="fact in facts" :key="fact" class="fact">{{ fact }}</p>
    </div>
  </section>
</template>

<style scoped>
.count {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.card {
  padding: 14px;
}
.map {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 12px 0 10px;
}
svg {
  width: 100%;
  max-width: 340px;
}
.table {
  fill: var(--bp-fill-soft);
  stroke: var(--bp-border);
  stroke-width: 0.04;
}
.cup {
  fill: var(--bp-surface);
  stroke: var(--bp-text-muted);
  stroke-opacity: 0.45;
  stroke-width: 0.05;
}
.cup.is-hit {
  fill: color-mix(in srgb, var(--bp-success) var(--share), var(--bp-surface));
  stroke: var(--bp-success);
  stroke-opacity: 1;
}
/* Kontur in Flaechenfarbe: die Zahl bleibt auch auf kraeftigem Gruen oder unter der Heatmap lesbar */
text {
  fill: var(--bp-text-strong);
  stroke: var(--bp-surface);
  stroke-width: 0.1;
  stroke-linejoin: round;
  paint-order: stroke;
  font-size: 0.38px;
  font-weight: 800;
  text-anchor: middle;
  dominant-baseline: central;
}
.dot {
  fill: var(--main-color);
  stroke: var(--bp-surface);
  stroke-width: 0.03;
}
.dot.is-bounce {
  fill: var(--bp-success);
}
.thrower {
  margin-top: 4px;
  color: var(--bp-text-muted);
  font-size: 11px;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 14px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.legend i {
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 5px;
  border-radius: 50%;
}
.hit {
  background: color-mix(in srgb, var(--bp-success) 60%, var(--bp-surface));
  outline: 1.5px solid var(--bp-success);
}
.miss {
  background: var(--main-color);
}
.bounce {
  background: var(--bp-success);
}
.filters {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 8px 10px;
  margin-top: 14px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.card :deep(.SegmentTabs button) {
  min-width: 0;
  min-height: 32px;
  padding: 0 4px;
  font-size: 13px;
  white-space: nowrap;
}
.fact {
  margin: 4px 0 0;
  color: var(--bp-text-secondary);
  font-size: 13px;
}
.filters + .fact {
  margin-top: 12px;
}
</style>
