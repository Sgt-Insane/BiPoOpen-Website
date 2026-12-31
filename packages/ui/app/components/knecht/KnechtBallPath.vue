<template>
  <!-- Ball, der noch unterwegs ist: beruehrte Stellen, Lupe beim Halten und der Ring fuer "Wohin danach?".
         In Bildschirmkoordinaten ueber allem (das Spielfeld kann gedreht sein), nimmt keine Tipps an. -->
  <Teleport to="body">
    <div class="KnechtBallPath" aria-hidden="true">
      <svg v-if="arrows.length" class="kbp-arrows">
        <defs>
          <marker
            id="kbp-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 0L10 5L0 10z" />
          </marker>
        </defs>
        <line
          v-for="(arrow, index) in arrows"
          :key="index"
          :x1="arrow.x1"
          :y1="arrow.y1"
          :x2="arrow.x2"
          :y2="arrow.y2"
          marker-end="url(#kbp-arrow)"
        />
      </svg>

      <span
        v-for="(ball, index) in balls"
        :key="index"
        class="kbp-ball"
        :class="{ 'kbp-ball--old': index < balls.length - 1 }"
        :style="{
          left: `${ball.x}px`,
          top: `${ball.y}px`,
          width: `${ballSize}px`,
          height: `${ballSize}px`,
        }"
      ></span>

      <!-- Ring laeuft ab: danach ist der Ball weg. Steht der Countdown (Finger liegt), ist der Ring voll. -->
      <svg
        v-if="last && !holding"
        :key="countdown ?? 'still'"
        class="kbp-ring"
        viewBox="0 0 40 40"
        :style="{
          left: `${last.x}px`,
          top: `${last.y}px`,
          width: `${ringSize}px`,
          height: `${ringSize}px`,
        }"
      >
        <circle cx="20" cy="20" r="17" class="kbp-ring-back" />
        <circle
          cx="20"
          cy="20"
          r="17"
          v-bind="RING_LENGTH"
          class="kbp-ring-time"
          :class="{ 'kbp-ring-time--running': countdown !== null }"
          :style="{ '--kbp-time': `${AFTER_HOLD_MS}ms` }"
        />
      </svg>

      <!-- Lupe: vom Werfer aus hinter dem Finger (am Rand davor), damit der Ball nicht unter dem Finger verschwindet -->
      <div v-if="holding && last" class="kbp-loupe" :style="loupeStyle">
        <svg :viewBox="viewBox" class="kbp-loupe-view">
          <circle
            v-for="cup in cups"
            :key="cup.index"
            :cx="cup.x"
            :cy="cup.y"
            :r="geometry.radius * 0.92"
            class="kbp-cup"
            :class="{ 'kbp-cup--on': cup.index === activeCup }"
            :stroke-width="geometry.radius * 0.16"
          />
          <circle
            :cx="last.x"
            :cy="last.y"
            :r="ballSize / 2"
            class="kbp-loupe-ball"
          />
        </svg>
        <span class="kbp-loupe-label">{{
          activeCup === null ? "Bouncer" : `Kante ${activeCup + 1}`
        }}</span>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
const props = defineProps<{
  path: BallContact[];
  holding: boolean; // Finger liegt gerade auf (letzte Stelle bewegt sich mit)
  countdown: number | null; // laufender Countdown, null = steht
  geometry: RackGeometry;
  ballSize: number;
  flipped?: boolean; // Werfer sitzt am oberen Rand des Bildschirms
}>();

// Fast zwei Drittel der Breite, quer gut die halbe Hoehe
const LOUPE_SIZE = Math.round(
  Math.min(window.innerWidth * 0.64, window.innerHeight * 0.55, 270),
);
const LOUPE_SMALL = 180; // ueber dem Tisch reicht eine kleine Lupe, am Becher waechst sie
// Als Objekt, weil im Template path-length daraus wird. Das kennt SVG nicht, und der Ring zerfaellt in Striche
const RING_LENGTH = { pathLength: 1 };
const LOUPE_GAP = 40;
const LOUPE_CUPS = 2.2; // so viele Becher passen nebeneinander hinein: man sieht, zwischen welchen der Ball liegt

const balls = computed(() =>
  props.path.map((contact) => contactPoint(contact, props.geometry)),
);
const last = computed(() => balls.value[balls.value.length - 1]!);
const ringSize = computed(() => Math.max(props.ballSize * 2.1, 40));

// Pfeil vom Rand des einen Balls zum Rand des naechsten
const arrows = computed(() =>
  balls.value.slice(1).flatMap((ball, index) => {
    const from = balls.value[index]!;
    const dx = ball.x - from.x,
      dy = ball.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const gap = props.ballSize / 2 + 3;
    // Fast dieselbe Stelle noch einmal: kein Platz fuer einen Pfeil
    if (length <= gap * 2) return [];
    return {
      x1: from.x + (dx / length) * gap,
      y1: from.y + (dy / length) * gap,
      x2: ball.x - (dx / length) * gap,
      y2: ball.y - (dy / length) * gap,
    };
  }),
);

// ─── Lupe ───
const activeCup = computed(() => {
  const contact = props.path[props.path.length - 1];
  return contact?.kind === "rim" ? contact.cup : null;
});
const cups = computed(() =>
  props.geometry.standing.map((index) => ({
    index,
    ...props.geometry.centers[index]!,
  })),
);
const viewBox = computed(() => {
  const span = props.geometry.radius * LOUPE_CUPS;
  return `${last.value.x - span} ${last.value.y - span} ${span * 2} ${span * 2}`;
});
// Vom Werfer aus hinter dem Finger. Reicht der Platz dort nicht, weicht die Lupe fliessend zur freieren Seite aus,
// aber nie auf die Seite der Hand (die wuerde sie verdecken)
const toRight = ref(true);
const SIDE_SLIP = 30; // erst deutlich hinter der Mitte die Seite wechseln
watch(
  () => [props.holding, last.value?.x] as const,
  ([holding, x], before) => {
    if (!holding || x === undefined) return;
    const offset = x - window.innerWidth / 2;
    if (!before?.[0]) toRight.value = offset < 0;
    else if (Math.abs(offset) > SIDE_SLIP) toRight.value = offset < 0;
  },
  { immediate: true, flush: "sync" },
);
const loupeStyle = computed(() => {
  const { x, y } = last.value;
  const clamp = (value: number, size: number) =>
    Math.min(Math.max(value, 8), size - LOUPE_SIZE - 8);
  const wanted = props.flipped ? y + LOUPE_GAP : y - LOUPE_SIZE - LOUPE_GAP;
  const top = clamp(wanted, window.innerHeight);
  const aside = Math.min(Math.abs(wanted - top) / 80, 1);
  const centered = clamp(x - LOUPE_SIZE / 2, window.innerWidth);
  const beside = clamp(
    toRight.value ? x + LOUPE_GAP : x - LOUPE_GAP - LOUPE_SIZE,
    window.innerWidth,
  );
  const left = centered + (beside - centered) * aside;
  // Beim Wachsen bleibt der Rand am Finger, wo er ist
  const center = { x: left + LOUPE_SIZE / 2, y: top + LOUPE_SIZE / 2 };
  const distance = Math.hypot(x - center.x, y - center.y) || 1;
  const origin = (from: number, to: number) =>
    `${LOUPE_SIZE / 2 + (((to - from) / distance) * LOUPE_SIZE) / 2}px`;
  return {
    left: `${left}px`,
    transform: `scale(${activeCup.value === null ? Math.min(LOUPE_SMALL / LOUPE_SIZE, 1) : 1})`,
    transformOrigin: `${origin(center.x, x)} ${origin(center.y, y)}`,
    top: `${top}px`,
    width: `${LOUPE_SIZE}px`,
    height: `${LOUPE_SIZE}px`,
    "--kbp-turn": props.flipped ? "180deg" : "0deg",
  };
});
</script>

<style scoped>
.KnechtBallPath {
  position: fixed;
  inset: 0;
  /* ueber dem Knecht (fixed, z-index 1000), unter Dialogen der Seite */
  z-index: 1050;
  pointer-events: none;
}
.kbp-arrows {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.kbp-arrows line {
  stroke: #1f2328;
  stroke-width: 2.5;
  stroke-dasharray: 6 5;
  stroke-linecap: round;
  filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.9));
}
.kbp-arrows marker path {
  fill: #1f2328;
}
.kbp-ball {
  position: absolute;
  transform: translate(-50%, -50%);
  border: 2px solid #1f2328;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 35%,
    #ffffff 0%,
    #fff7e6 55%,
    #e4d9c0 100%
  );
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
}
.kbp-ball--old {
  opacity: 0.6;
}
.kbp-ring {
  position: absolute;
  transform: translate(-50%, -50%) rotate(-90deg);
  overflow: visible;
}
.kbp-ring circle {
  fill: none;
  stroke-width: 5;
}
.kbp-ring-back {
  stroke: rgba(31, 35, 40, 0.35);
}
.kbp-ring-time {
  stroke: #f5a524;
  stroke-dasharray: 1;
}
/* Kein "weniger Bewegung": der Ring ist die Uhr und keine Verzierung */
.kbp-ring-time--running {
  animation: kbp-countdown var(--kbp-time) linear forwards !important;
}
@keyframes kbp-countdown {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: 1;
  }
}
.kbp-loupe {
  position: absolute;
  border: 3px solid #1f2328;
  border-radius: 50%;
  overflow: hidden;
  background: #dde6ec;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  transition: transform 0.15s ease-out;
}
.kbp-loupe-view {
  width: 100%;
  height: 100%;
}
.kbp-cup {
  fill: #f4f8fa;
  stroke: #8fa3b3;
}
.kbp-cup--on {
  stroke: #f5a524;
}
.kbp-loupe-ball {
  fill: #fff7e6;
  stroke: #1f2328;
  stroke-width: 1.5;
}
.kbp-loupe-label {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%) rotate(var(--kbp-turn));
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(31, 35, 40, 0.85);
  color: white;
  font-size: 16px;
  font-weight: 700;
  white-space: nowrap;
}
</style>
