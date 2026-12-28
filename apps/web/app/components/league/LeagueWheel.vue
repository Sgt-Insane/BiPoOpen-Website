<script setup lang="ts">
import { getMediaUrl } from "@bipo/shared";
import leagueLogo from "../../assets/league/BiPo-League-Logo.webp";

const props = defineProps<{ entries: Team[]; disabled?: boolean }>();
const emit = defineEmits<{ start: []; done: [team: Team] }>();

// Masse im viewBox (500 x 500)
const CENTER = 250;
const RADIUS = 247;
const HUB_RADIUS = 45;
const LOGO_DISTANCE = (HUB_RADIUS + RADIUS) / 2;
const MAX_LOGO_SIZE = 110;
// Das Rad gibt es nur im Fenster, also nie auf dem Server
const DURATION = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ? 1500
  : 5000;
const RED = "#EA5160";
const BLUE = "#2F9BD6";
const LIGHT_BLUE = "#7CC3E8"; // letztes Feld bei ungerader Anzahl, sonst laegen zwei rote nebeneinander

const rotation = ref(0);
const isSpinning = ref(false);
const winnerId = ref<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

const angle = computed(() => 360 / Math.max(props.entries.length, 1));
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
// So gross, dass das Logo noch in sein Feld passt
const logoSize = computed(() =>
  Math.min(
    MAX_LOGO_SIZE,
    2 *
      LOGO_DISTANCE *
      (props.entries.length > 1 ? Math.sin(toRadians(angle.value / 2)) : 1) *
      0.8,
  ),
);
const getPoint = (degrees: number) =>
  `${CENTER + RADIUS * Math.cos(toRadians(degrees))} ${CENTER + RADIUS * Math.sin(toRadians(degrees))}`;
const segments = computed(() =>
  props.entries.map((team, index) => ({
    team,
    fill:
      props.entries.length > 1 &&
      props.entries.length % 2 &&
      index === props.entries.length - 1
        ? LIGHT_BLUE
        : index % 2
          ? BLUE
          : RED,
    middle: (index + 0.5) * angle.value,
    path: `M ${CENTER} ${CENTER} L ${getPoint(index * angle.value)} A ${RADIUS} ${RADIUS} 0 ${angle.value > 180 ? 1 : 0} 1 ${getPoint((index + 1) * angle.value)} Z`,
  })),
);
const winnerSegment = computed(() =>
  segments.value.length > 1
    ? segments.value.find(({ team }) => team.id === winnerId.value)
    : undefined,
);
watch(
  () => props.entries.map(({ id }) => id).join(),
  () => {
    winnerId.value = undefined;
  },
);

const spin = () => {
  if (props.disabled || isSpinning.value || !props.entries.length) return;
  const index = Math.floor(Math.random() * props.entries.length);
  const winner = props.entries[index]!;
  // Ein zufaelliger Punkt im Feld des Siegers steht am Ende unter dem Zeiger (rechts, 0 Grad)
  const target = (index + 0.1 + Math.random() * 0.8) * angle.value;
  const turns = 5 + Math.floor(Math.random() * 3);
  winnerId.value = undefined;
  isSpinning.value = true;
  emit("start");
  rotation.value +=
    turns * 360 + ((((-target - rotation.value) % 360) + 360) % 360);
  timer = setTimeout(() => {
    isSpinning.value = false;
    winnerId.value = winner.id;
    emit("done", winner);
  }, DURATION);
};
defineExpose({ spin });
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="LeagueWheel" @click="spin">
    <svg
      viewBox="0 0 500 500"
      :style="{
        transform: `rotate(${rotation}deg)`,
        transitionDuration: `${DURATION}ms`,
      }"
    >
      <g v-for="{ team, fill, middle, path } in segments" :key="team.id">
        <circle
          v-if="segments.length === 1"
          :cx="CENTER"
          :cy="CENTER"
          :r="RADIUS"
          :fill="fill"
        />
        <path v-else class="segment" :d="path" :fill="fill" />
        <g :transform="`rotate(${middle} ${CENTER} ${CENTER})`">
          <image
            v-if="team.logoId"
            :href="getMediaUrl(team.logoId)"
            :x="CENTER + LOGO_DISTANCE - logoSize / 2"
            :y="CENTER - logoSize / 2"
            :width="logoSize"
            :height="logoSize"
          />
          <text
            v-else
            :x="CENTER + LOGO_DISTANCE"
            :y="CENTER"
            :font-size="logoSize / 2.5"
          >
            {{ getInitials(team.name) }}
          </text>
        </g>
      </g>
      <path v-if="winnerSegment" class="winner" :d="winnerSegment.path" />
      <circle class="rim" :cx="CENTER" :cy="CENTER" :r="RADIUS" />
    </svg>
    <img :src="leagueLogo" alt="" class="hub" />
    <div class="pointer" />
  </div>
</template>

<style scoped>
.LeagueWheel {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  cursor: pointer;
  --navy: #1c2541;
}
svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible; /* Umrandung des Siegers ragt ueber den Rand */
  transition: transform cubic-bezier(0.17, 0.67, 0.12, 0.99);
  will-change: transform;
}
.segment {
  stroke: white;
  stroke-width: 3;
}
text {
  fill: white;
  font-weight: 800;
  text-anchor: middle;
  dominant-baseline: central;
}
.winner {
  fill: none;
  stroke: var(--navy);
  stroke-width: 7;
  stroke-linejoin: round;
}
.rim {
  fill: none;
  stroke: var(--navy);
  stroke-width: 6;
}
.hub {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 18%;
  height: 18%;
  padding: 2%;
  border: 3px solid var(--navy);
  border-radius: 50%;
  background: var(--bp-surface);
  object-fit: contain;
  transform: translate(-50%, -50%);
}
.pointer {
  position: absolute;
  top: 50%;
  right: -2.5%;
  width: 8%;
  height: 7%;
  background: var(--navy);
  clip-path: polygon(0 50%, 100% 0, 100% 100%);
  transform: translateY(-50%);
}
:global(html.bp-dark .LeagueWheel) {
  --navy: #0b1020;
}
</style>
