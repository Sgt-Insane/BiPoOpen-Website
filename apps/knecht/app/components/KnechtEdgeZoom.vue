<template>
  <div class="KnechtEdgeZoom" @pointerdown="$emit('activity')">
    <div class="kn-zoom-header">
      <span class="kn-zoom-title">{{ formatEdge(edge) }}</span>
      <span class="kn-zoom-hint">{{ hint }}</span>
    </div>

    <!-- Nahansicht aus Sicht des Werfers: Spitze unten, der Werfer steht unter dem Bild -->
    <svg class="kn-zoom-svg" :viewBox="viewBox" @click="onTap">
      <g v-for="cup in visibleCups" :key="cup.index">
        <circle
          :cx="cup.x"
          :cy="cup.y"
          :r="RADIUS * EDGE_REACH"
          class="kn-zoom-reach"
        />
        <circle
          :cx="cup.x"
          :cy="cup.y"
          :r="RADIUS"
          class="kn-zoom-cup"
          :class="{
            'kn-zoom-cup--gone': !cup.standing,
            'kn-zoom-cup--active': cup.index === edge.cup,
          }"
        />
        <!-- Innen: Ball ist nach der Kante doch reingegangen -->
        <circle
          v-if="canHit"
          :cx="cup.x"
          :cy="cup.y"
          :r="RADIUS * INSIDE"
          class="kn-zoom-inside"
        />
        <text
          :x="cup.x"
          :y="cup.y - (canHit ? 0.18 : 0)"
          class="kn-zoom-number"
        >
          {{ cup.index + 1 }}
        </text>
        <text
          v-if="canHit"
          :x="cup.x"
          :y="cup.y + 0.32"
          class="kn-zoom-inside-label"
        >
          rein = Treffer
        </text>
      </g>
      <g v-for="(contact, index) in contactPoints" :key="index">
        <circle
          :cx="contact.x"
          :cy="contact.y"
          :r="RADIUS * BALL_TO_CUP"
          class="kn-zoom-ball"
        />
        <text
          v-if="contactPoints.length > 1"
          :x="contact.x"
          :y="contact.y"
          class="kn-zoom-ball-number"
        >
          {{ index + 1 }}
        </text>
      </g>
    </svg>

    <button
      type="button"
      role="switch"
      class="kn-zoom-spin"
      :aria-checked="!!edge.spinOut"
      @click="toggleSpinOut"
    >
      🌀 Ball dreht im Becher und fliegt wieder raus
    </button>

    <div class="kn-zoom-footer">
      <span class="kn-zoom-thrower">↓ Werfer</span>
      <button type="button" class="kn-zoom-button" @click="reset">
        Zurücksetzen
      </button>
      <button
        type="button"
        class="kn-zoom-button kn-zoom-button--primary"
        @click="$emit('close')"
      >
        Fertig
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EdgeHit } from "@bipo/shared";

// Knecht Pro: Nahansicht des Bechers, an dessen Kante der Ball war. Jeder Tipp auf den Rand ist eine Kantenberuehrung
// (beliebig oft: Kante, Doppelkante, 3x Kante ...). Ein Tipp in den Becher: der Ball ist danach doch reingegangen,
// das zaehlt als Treffer (canHit: der Becher darf gerade getroffen werden). "Rein und wieder raus": Ball hat sich im
// Becher gedreht und ist rausgeflogen (bleibt ein Fehlwurf).
const props = defineProps<{
  edge: EdgeHit;
  standing: number[];
  canHit?: boolean;
}>();
const emit = defineEmits<{
  update: [edge: EdgeHit];
  inside: [cup: number];
  close: [];
  activity: [];
}>();

const RADIUS = 1;
const INSIDE = 0.72; // innerhalb dieses Anteils des Radius: Ball ist im Becher
const BALL_TO_CUP = 0.42;
const STEP = 2.3; // Abstand der Bechermitten in Becherradien
const ROWS = [[6, 7, 8, 9], [3, 4, 5], [1, 2], [0]]; // hinten (oben) nach vorne (unten)

const positions = ROWS.flatMap((row, rowIndex) =>
  row.map((index, position) => ({
    index,
    x: (position - (row.length - 1) / 2) * STEP,
    y: rowIndex * STEP * 0.87,
  })),
);
const positionOf = (index: number) =>
  positions.find((position) => position.index === index)!;

// Nur der Becher mit der Kante, gross in der Mitte (Becher wechseln: Zuruecksetzen und auf dem Tisch neu tippen)
const center = computed(() => positionOf(props.edge.cup));
const visibleCups = computed(() => [{ ...center.value, standing: true }]);
const viewBox = computed(() => {
  const size = RADIUS * EDGE_REACH * 2.3;
  return `${center.value.x - size / 2} ${center.value.y - size / 2} ${size} ${size}`;
});

// Winkel: 0 = vorne (zum Werfer, im Bild unten), positiv = rechts
const toPoint = (cup: number, angle: number) => {
  const { x, y } = positionOf(cup);
  const radians = (angle * Math.PI) / 180;
  const distance = RADIUS + RADIUS * BALL_TO_CUP * 0.6;
  return {
    x: x + Math.sin(radians) * distance,
    y: y + Math.cos(radians) * distance,
  };
};

const contacts = computed(() => getEdgeContacts(props.edge));
const hint = computed(() => {
  if (props.edge.spinOut) return "Rein und wieder raus – zählt als Fehlwurf";
  const count = contacts.value.length;
  const next =
    count === 0
      ? "Tippe auf den Rand, wo der Ball die Kante traf"
      : "Nochmal auf den Rand = weitere Kante";
  return props.canHit ? `${next} · in den Becher = doch Treffer` : next;
});
const contactPoints = computed(() =>
  contacts.value.map((contact) => toPoint(contact.cup, contact.angle)),
);

const onTap = (event: MouseEvent) => {
  const svg = event.currentTarget as SVGSVGElement;
  const matrix = svg.getScreenCTM();
  if (!matrix) return;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    matrix.inverse(),
  );
  // Naechster stehender Becher im Kantenbereich
  const target = visibleCups.value
    .filter((cup) => cup.standing)
    .map((cup) => ({
      cup,
      distance: Math.hypot(point.x - cup.x, point.y - cup.y),
    }))
    .filter((entry) => entry.distance <= RADIUS * EDGE_REACH)
    .sort((a, b) => a.distance - b.distance)[0];
  if (!target) return;
  if (props.canHit && target.distance < RADIUS * INSIDE)
    return emit("inside", target.cup.index);
  const angle = Math.round(
    (Math.atan2(point.x - target.cup.x, point.y - target.cup.y) * 180) /
      Math.PI,
  );
  emit("update", addEdgeContact(props.edge, { cup: target.cup.index, angle }));
};

const toggleSpinOut = () => {
  const { spinOut: _spinOut, ...rest } = props.edge;
  emit("update", props.edge.spinOut ? rest : { ...rest, spinOut: true });
};

const reset = () =>
  emit("update", resetEdge({ ...props.edge, spinOut: false }));
</script>

<style scoped>
.KnechtEdgeZoom {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: min(320px, calc(100% - 24px));
  padding: 12px;
  border-radius: 18px;
  background: var(--bp-surface);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.3);
}
.kn-zoom-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.kn-zoom-title {
  font-size: 15px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-zoom-hint {
  font-size: 12px;
  color: var(--bp-text-muted);
}
.kn-zoom-svg {
  width: 100%;
  max-height: 58vh;
  aspect-ratio: 1;
  touch-action: manipulation;
  cursor: crosshair;
}
.kn-zoom-reach {
  fill: transparent;
}
.kn-zoom-cup {
  fill: color-mix(in srgb, #2ea3c7 16%, var(--bp-surface));
  stroke: #2ea3c7;
  stroke-width: 0.2;
}
.kn-zoom-cup--active {
  stroke-width: 0.3;
  filter: drop-shadow(0 0 0.15px #2ea3c7);
}
.kn-zoom-cup--gone {
  fill: transparent;
  stroke: var(--bp-border-strong, #c9cdd2);
  stroke-width: 0.06;
  stroke-dasharray: 0.2 0.2;
}
.kn-zoom-number {
  font-size: 0.7px;
  font-weight: 800;
  fill: #2ea3c7;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.kn-zoom-cup--gone + .kn-zoom-number {
  fill: var(--bp-text-subtle);
}
.kn-zoom-inside {
  fill: color-mix(in srgb, #2ea3c7 22%, transparent);
  stroke: #2ea3c7;
  stroke-width: 0.04;
  stroke-dasharray: 0.12 0.1;
}
.kn-zoom-inside-label {
  font-size: 0.22px;
  font-weight: 700;
  fill: #2ea3c7;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.kn-zoom-ball-number {
  font-size: 0.3px;
  font-weight: 800;
  fill: #1f2328;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.kn-zoom-spin {
  padding: 9px 10px;
  border: 1.5px solid var(--bp-border);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.kn-zoom-spin[aria-checked="true"] {
  border-color: #2ea3c7;
  background: color-mix(in srgb, #2ea3c7 14%, var(--bp-surface));
}
.kn-zoom-ball {
  fill: white;
  stroke: rgba(31, 35, 40, 0.5);
  stroke-width: 0.05;
  filter: drop-shadow(0 0.05px 0.08px rgba(0, 0, 0, 0.4));
}
.kn-zoom-footer {
  display: flex;
  align-items: center;
  gap: 6px;
}
.kn-zoom-thrower {
  flex: 1;
  font-size: 12px;
  font-weight: 700;
  color: var(--bp-text-muted);
}
.kn-zoom-button {
  padding: 8px 12px;
  border: 1.5px solid var(--bp-border);
  border-radius: 10px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.kn-zoom-button--primary {
  border-color: var(--main-color);
  background: var(--main-color);
  color: white;
}
</style>
