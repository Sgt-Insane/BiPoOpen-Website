<template>
  <!-- Mirror Match und Symmetry Match: der ganze Tisch von oben. Unten das eigene Rack des werfenden Teams, oben das Ziel.
         Mirror: an der Mittellinie gespiegelt. Symmetry: um den Mittelpunkt des Tischs gedreht. -->
  <svg
    class="KnechtMatchFormation"
    :class="`kmf--${kind}`"
    :viewBox="`${-WIDTH / 2} ${-HEIGHT / 2} ${WIDTH} ${HEIGHT}`"
    aria-hidden="true"
  >
    <rect
      class="kmf-table"
      :x="-WIDTH / 2 + 2"
      :y="-HEIGHT / 2 + 2"
      :width="WIDTH - 4"
      :height="HEIGHT - 4"
      rx="10"
    />
    <circle
      v-for="cup in cups"
      :key="cup.key"
      :cx="cup.x"
      :cy="cup.y"
      r="11"
      class="kmf-cup"
      :class="{ 'kmf-cup--on': cup.standing }"
      :style="{ '--d': cup.delay }"
    />
    <line
      class="kmf-axis"
      :x1="-WIDTH / 2 + 8"
      y1="0"
      :x2="WIDTH / 2 - 8"
      y2="0"
    />
    <g v-if="kind === 'symmetry-match'" class="kmf-turn">
      <circle r="4.5" class="kmf-center" />
      <path d="M-15 -4a15.5 15.5 0 0 1 27 -5M15 4a15.5 15.5 0 0 1 -27 5" />
      <path d="M13.5 -16v7.5h-7.5M-13.5 16v-7.5h7.5" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { MatchFormationKind } from "@bipo/shared";

// target: stehende Becher, auf die das werfende Team zielt, own: die eigenen (Nummern 1-10, jeweils aus Sicht des Werfers)
const props = defineProps<{
  kind: MatchFormationKind;
  target: number[];
  own: number[];
}>();

const WIDTH = 132;
const HEIGHT = 222;
const STEP = 27;
const ROWS = [[1], [2, 3], [4, 5, 6], [7, 8, 9, 10]]; // Becher 1 steht am naechsten an der Mittellinie

const place = (number: number) => {
  const row = ROWS.findIndex((entry) => entry.includes(number));
  return {
    x: (ROWS[row]!.indexOf(number) - (ROWS[row]!.length - 1) / 2) * STEP,
    y: -(24 + row * STEP * 0.87),
  };
};
const cups = computed(() =>
  [props.target, props.own].flatMap((standing, side) =>
    ROWS.flat().map((number) => {
      const { x, y } = place(number);
      // Das eigene Rack sieht man von hinten: beide Achsen gedreht
      const turned = side === 0 ? { x, y } : { x: -x, y: -y };
      const isStanding = standing.includes(number);
      return {
        key: `${side}-${number}`,
        ...turned,
        standing: isStanding,
        delay: `${(0.15 + side * 0.35 + (isStanding ? standing.indexOf(number) * 0.05 : 0)).toFixed(2)}s`,
      };
    }),
  ),
);
</script>

<style scoped>
.KnechtMatchFormation {
  display: block;
  height: min(46cqh, 222px);
  margin-bottom: 6px;
  overflow: visible;
}
.kmf-table {
  fill: rgba(255, 255, 255, 0.1);
  stroke: rgba(255, 255, 255, 0.5);
  stroke-width: 2;
}
.kmf-cup {
  fill: rgba(255, 255, 255, 0.08);
  stroke: rgba(255, 255, 255, 0.28);
  stroke-width: 1.5;
  transform-box: fill-box;
  transform-origin: center;
}
.kmf-cup--on {
  fill: #e5484d;
  stroke: #ffffff;
  stroke-width: 3;
  animation: kmf-pop 0.35s cubic-bezier(0.3, 1.6, 0.5, 1) var(--d) backwards;
}
.kmf-axis {
  stroke: #ffffff;
  stroke-width: 3;
  stroke-dasharray: 7 6;
  animation: kmf-axis 0.5s ease 0.1s backwards;
}
.kmf--symmetry-match .kmf-axis {
  stroke-width: 1.5;
  opacity: 0.45;
}
.kmf-center {
  fill: #ffffff;
}
.kmf-turn path {
  fill: none;
  stroke: #ffffff;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.kmf-turn {
  animation: kmf-turn 0.9s cubic-bezier(0.4, 0, 0.2, 1) 0.5s backwards;
}

@keyframes kmf-pop {
  from {
    transform: scale(0);
  }
}
@keyframes kmf-axis {
  from {
    transform: scaleX(0);
  }
}
@keyframes kmf-turn {
  from {
    transform: rotate(-180deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .kmf-cup--on,
  .kmf-axis,
  .kmf-turn {
    animation: none;
  }
}
</style>
