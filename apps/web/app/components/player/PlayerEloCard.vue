<script setup lang="ts">
import { ELO_MIN_GAMES, type PlayerProfile } from "@bipo/shared";

// Rang, aktuelles Elo und Verlauf. Finger oder Maus ueber der Kurve zeigt den Stand nach dem Spiel
const props = defineProps<{ elo: NonNullable<PlayerProfile["elo"]> }>();
type Point = (typeof props.elo.history)[number];

const WIDTH = 300;
const HEIGHT = 90;
const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [
  { label: "3 M", text: "letzte 3 Monate", days: 90 },
  { label: "1 J", text: "letztes Jahr", days: 365 },
  { label: "Alle", text: "insgesamt", days: Infinity },
];

const rankLabel = computed(() =>
  props.elo.rank !== null
    ? "Weltrangliste"
    : props.elo.isInactive
      ? "inaktiv"
      : `ab ${ELO_MIN_GAMES} Spielen`,
);
const formatRating = (rating: number) => rating.toLocaleString("de-DE");
const formatDate = (time: number) =>
  new Date(time).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

const period = ref(PERIODS[0]!);
const active = ref<Point>();
watch(period, () => {
  active.value = undefined;
});
// Mindestens zwei Spiele, damit immer eine Linie entsteht
const points = computed(() => {
  const { history } = props.elo;
  const inRange = history.filter(
    ({ time }) => time >= Date.now() - period.value.days * DAY,
  );
  return inRange.length > 1 ? inRange : history.slice(-2);
});
const change = computed(
  () =>
    points.value.at(-1)!.rating -
    points.value[0]!.rating +
    points.value[0]!.delta,
);

const range = computed(() => {
  const ratings = points.value.map(({ rating }) => rating);
  return { min: Math.min(...ratings), max: Math.max(...ratings) };
});
const getX = (index: number) =>
  (index / Math.max(1, points.value.length - 1)) * WIDTH;
const getY = (rating: number) =>
  HEIGHT -
  6 -
  ((rating - range.value.min) /
    Math.max(1, range.value.max - range.value.min)) *
    (HEIGHT - 12);
const line = computed(() =>
  points.value
    .map(
      ({ rating }, index) =>
        `${index ? "L" : "M"}${getX(index).toFixed(1)},${getY(rating).toFixed(1)}`,
    )
    .join(" "),
);
const activeX = computed(() =>
  active.value ? getX(points.value.indexOf(active.value)) : null,
);
const onPointer = (event: PointerEvent) => {
  const { left, width } = (
    event.currentTarget as Element
  ).getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (event.clientX - left) / width));
  active.value = points.value[Math.round(ratio * (points.value.length - 1))];
};
</script>

<template>
  <section class="PlayerEloCard">
    <div class="top">
      <NuxtLink to="/Weltrangliste" class="rank" aria-label="Zur Weltrangliste">
        <b>{{ elo.rank !== null ? `#${elo.rank}` : "–" }}</b>
        <span>{{ rankLabel }} <i class="pi pi-chevron-right" /></span>
      </NuxtLink>
      <div class="main">
        <div class="rating">
          <EloChip
            :rating="active?.rating ?? elo.rating"
            :delta="active?.delta ?? change"
          /><span>Elo</span>
        </div>
        <div class="caption">
          {{
            active
              ? `${formatDate(active.time)} · ${active.won ? "Sieg" : "Niederlage"}`
              : `${period.text} · Bestwert ${formatRating(elo.peak)}`
          }}
        </div>
      </div>
    </div>
    <template v-if="points.length > 1">
      <svg
        class="chart"
        :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
        preserveAspectRatio="none"
        role="img"
        aria-label="Verlauf des Elo-Ratings"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="active = undefined"
      >
        <defs>
          <linearGradient id="elo-fill" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stop-color="var(--secondary-color)"
              stop-opacity=".35"
            />
            <stop
              offset="100%"
              stop-color="var(--secondary-color)"
              stop-opacity="0"
            />
          </linearGradient>
        </defs>
        <line
          v-for="rating in range"
          :key="rating"
          x1="0"
          :x2="WIDTH"
          :y1="getY(rating)"
          :y2="getY(rating)"
          class="grid"
          vector-effect="non-scaling-stroke"
        />
        <path
          :d="`${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`"
          fill="url(#elo-fill)"
        />
        <path :d="line" class="line" vector-effect="non-scaling-stroke" />
        <line
          v-if="activeX !== null"
          :x1="activeX"
          :x2="activeX"
          y1="0"
          :y2="HEIGHT"
          class="cursor"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <div class="foot">
        <span>{{ formatDate(points[0]!.time) }}</span>
        <div class="periods" role="radiogroup" aria-label="Zeitraum">
          <button
            v-for="option in PERIODS"
            :key="option.label"
            type="button"
            role="radio"
            :aria-checked="option.label === period.label"
            @click="period = option"
          >
            {{ option.label }}
          </button>
        </div>
        <span>{{ formatDate(points.at(-1)!.time) }}</span>
      </div>
    </template>
  </section>
</template>

<style scoped>
.PlayerEloCard {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 12px;
  border-radius: 16px;
  background: linear-gradient(135deg, #14213d 0%, #1e3a6b 100%);
  box-shadow: 0 4px 14px rgba(20, 33, 61, 0.25);
  color: white;
  --elo-muted: rgba(255, 255, 255, 0.65);
}
.top {
  display: flex;
  align-items: center;
  gap: 14px;
}
.rank {
  flex-shrink: 0;
  min-width: 72px;
  padding-right: 14px;
  border-right: 1px solid rgba(255, 255, 255, 0.15);
  color: inherit;
  text-align: center;
  text-decoration: none;
}
.rank b {
  display: block;
  font-size: 28px;
  font-weight: 800;
  line-height: 1.1;
}
.rank span,
.caption {
  margin-top: 2px;
  color: var(--elo-muted);
  font-size: 11px;
}
.rank .pi {
  font-size: 8px;
}
.main {
  flex: 1;
  min-width: 0;
}
.rating {
  --elo-chip-size: 20px;
  --bp-fill: rgba(255, 255, 255, 0.12);
  --bp-text: white;
  --bp-text-subtle: var(--elo-muted);
  --bp-text-muted: var(--elo-muted);
  --bp-success: #4ade80;
  --bp-danger: #f87171;

  display: flex;
  align-items: baseline;
  gap: 6px;
  color: var(--elo-muted);
  font-size: 13px;
}
.chart {
  display: block;
  width: 100%;
  height: 90px;
  cursor: crosshair;
  touch-action: pan-y;
}
.grid {
  stroke: rgba(255, 255, 255, 0.15);
  stroke-dasharray: 3 4;
}
.line {
  fill: none;
  stroke: var(--secondary-color);
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.cursor {
  stroke: rgba(255, 255, 255, 0.6);
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--elo-muted);
  font-size: 11px;
}
.periods {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
}
.periods button {
  padding: 4px 12px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: rgba(255, 255, 255, 0.7);
  font-size: 12px;
  font-weight: 600;
}
.periods button[aria-checked="true"] {
  background: white;
  color: #14213d;
}
</style>
