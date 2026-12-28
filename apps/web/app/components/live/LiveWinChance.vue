<script setup lang="ts">
import {
  getEloExpectation,
  getWinChances,
  type GameDetail,
} from "@bipo/shared";

// Siegchance: aus der Elo vor dem Spiel und der Trefferquote im Spiel
const props = defineProps<{ game: GameDetail; nextSide: 0 | 1 }>();
const { data: players } = usePlayers();

const id = useId();
const getRating = (side: 0 | 1) => {
  const ratings = props.game.sides[side].players.flatMap(
    ({ player }) =>
      players.value.find(({ name }) => name === player?.name)?.elo?.rating ??
      [],
  );
  return ratings.length
    ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
    : null;
};
const line = computed(() => {
  const [own, enemy] = [getRating(0), getRating(1)];
  const points = getWinChances(
    props.game.events,
    props.nextSide,
    own === null || enemy === null ? undefined : getEloExpectation(own, enemy),
  );
  const start = props.game.playedAt?.getTime() ?? 0;
  const duration = (points.at(-1)!.time?.getTime() ?? start) - start;
  const coords = points.map(({ time, chance }, index) =>
    [
      duration > 0
        ? Math.max(0, (((time?.getTime() ?? start) - start) / duration) * 100)
        : (index / Math.max(1, points.length - 1)) * 100,
      40 - chance * 40,
    ]
      .map((value) => value.toFixed(2))
      .join(),
  );
  return {
    points: coords.join(" "),
    area: ["0,20", ...coords, "100,20"].join(" "),
    percent: Math.round(points.at(-1)!.chance * 100),
  };
});
const names = computed(() => getShortSideNames(props.game.sides));
const colors = computed(() => [
  getSideColor(props.game.cupColors, 0),
  getSideColor(props.game.cupColors, 1),
]);
</script>

<template>
  <section class="bp-card LiveWinChance">
    <header>
      <h2>Siegchance</h2>
      <span
        ><b :style="{ color: colors[0] }">{{ line.percent }} %</b> :
        <b :style="{ color: colors[1] }">{{ 100 - line.percent }} %</b></span
      >
    </header>
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <clipPath v-for="side in [0, 1]" :id="`${id}-${side}`" :key="side">
        <rect x="0" :y="side * 20" width="100" height="20" />
      </clipPath>
      <polygon
        v-for="side in [0, 1]"
        :key="side"
        :points="line.area"
        :fill="colors[side]"
        fill-opacity=".22"
        :clip-path="`url(#${id}-${side})`"
      />
      <line
        x1="0"
        x2="100"
        y1="20"
        y2="20"
        vector-effect="non-scaling-stroke"
      />
      <polyline :points="line.points" vector-effect="non-scaling-stroke" />
    </svg>
    <p>
      <span
        v-for="side in [0, 1]"
        :key="side"
        :style="{ '--side-color': colors[side] }"
        >{{ names[side] }} {{ side ? "unten" : "oben" }}</span
      ><small>aus Elo vor dem Spiel und Trefferquote im Spiel</small>
    </p>
  </section>
</template>

<style scoped>
.LiveWinChance {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
}
header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  color: var(--bp-text-muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
h2 {
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
}
svg {
  width: 100%;
  height: 90px;
}
line {
  stroke: var(--bp-border);
  stroke-dasharray: 3 4;
}
polyline {
  fill: none;
  stroke: var(--bp-text-strong);
  stroke-width: 2;
  stroke-linejoin: round;
}
p {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 0;
  color: var(--bp-text-muted);
  font-size: 12px;
}
p span::before {
  content: "";
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 5px;
  border-radius: 50%;
  background: var(--side-color);
}
</style>
