<script setup lang="ts">
import type { Formation, FormationEffect } from "@bipo/shared";

const props = defineProps<{ formation: Formation; still?: boolean }>();

// Diese Effekte sind eine gezeichnete Szene hinter den Bechern
const SCENES: FormationEffect[] = [
  "wall",
  "checkpoint",
  "towers",
  "hair",
  "mankini",
  "letter",
  "pipeline",
  "van",
  "triangle",
  "diamond",
  "stripe",
  "bra",
];
const hasScene = computed(() => SCENES.includes(props.formation.effect));

const ROWS = [[7, 8, 9, 10], [4, 5, 6], [2, 3], [1]];
const CUP_SIZE = 40;
const CUP_STEP = 48;
const RACK_WIDTH = CUP_STEP * 3 + CUP_SIZE;
const RACK_HEIGHT = CUP_STEP * 0.87 * 3 + CUP_SIZE;
const cupCenter = (number: number) => {
  const row = ROWS.findIndex((entry) => entry.includes(number));
  const position = ROWS[row]!.indexOf(number);
  return {
    x: RACK_WIDTH / 2 + (position - (ROWS[row]!.length - 1) / 2) * CUP_STEP,
    y: CUP_SIZE / 2 + row * CUP_STEP * 0.87,
  };
};
const formationCups = computed(() => {
  const standing = new Set(props.formation.cups);
  let order = 0;
  return ROWS.flat().map((number) => {
    const { x, y } = cupCenter(number);
    const isStanding = standing.has(number);
    return {
      number,
      standing: isStanding,
      style: {
        left: `${x - CUP_SIZE / 2}px`,
        top: `${y - CUP_SIZE / 2}px`,
        "--d": `${isStanding ? 0.15 + order++ * 0.07 : 0}s`,
      },
    };
  });
});
// Windmuehle: dreht sich um Becher 5. Stehen 1 und 2, im Uhrzeigersinn, sonst (1 und 3) andersherum.
const spinStyle = computed(() => {
  if (props.formation.effect !== "spin") return undefined;
  const hub = cupCenter(5);
  const clockwise =
    props.formation.cups.includes(1) && props.formation.cups.includes(2);
  return {
    transformOrigin: `${hub.x}px ${hub.y}px`,
    "--fi-spin": clockwise ? "360deg" : "-360deg",
  };
});

// Linien von Becher zu Becher: das A vom A-Team
const EFFECT_LINES: Partial<Record<FormationEffect, number[][]>> = {
  van: [
    [7, 4, 2, 1, 3, 6, 10],
    [4, 5, 6],
  ],
};
const linePaths = computed(() =>
  (EFFECT_LINES[props.formation.effect] ?? []).map((cups) =>
    cups
      .map(cupCenter)
      .map(({ x, y }) => `${x},${y.toFixed(1)}`)
      .join(" "),
  ),
);

const rootStyle = computed(() => {
  const [color, dark] = FORMATION_COLORS[props.formation.effect];
  return { "--fi-color": color, "--fi-dark": dark, ...spinStyle.value };
});
</script>

<template>
  <!-- Kleines Becher-Dreieck mit Nummern aus Sicht des Werfers (Spitze unten), dazu der Effekt der Formation.
         Im Knecht animiert, als Bild (still) im Spielerprofil. Feste Groesse, verkleinern per zoom. -->
  <div
    class="fi-formation"
    :class="[
      `fi-formation--${formation.effect}`,
      { 'fi-formation--still': still, 'fi-formation--scene': hasScene },
    ]"
    :style="rootStyle"
  >
    <KnechtFormationScene
      v-if="hasScene"
      :formation="formation"
      :still="still"
    />
    <div v-if="formation.effect === 'donut'" class="fi-donut"></div>
    <div v-if="formation.effect === 'eye'" class="fi-sharingan">
      <span
        v-for="i in 3"
        :key="i"
        class="fi-tomoe"
        :style="{ '--i': i }"
      ></span>
    </div>
    <svg
      v-if="linePaths.length"
      class="fi-lines"
      :viewBox="`0 0 ${RACK_WIDTH} ${RACK_HEIGHT}`"
    >
      <polyline v-for="points in linePaths" :key="points" :points="points" />
    </svg>
    <!-- Illuminati: Auge hinter Becher 5, der als Iris stehen bleibt -->
    <svg
      v-if="formation.effect === 'pyramid'"
      class="fi-eye"
      viewBox="-60 -50 120 100"
    >
      <line
        v-for="i in 12"
        :key="i"
        class="fi-eye-ray"
        x1="0"
        y1="-37"
        x2="0"
        y2="-47"
        :transform="`scale(1.2 1) rotate(${i * 30})`"
      />
      <path class="fi-eye-ball" d="M-49 0 Q0 -58 49 0 Q0 58 -49 0 Z" />
    </svg>
    <span
      v-for="cup in formationCups"
      :key="cup.number"
      class="fi-fcup"
      :class="{
        'fi-fcup--on': cup.standing,
        'fi-fcup--iris':
          cup.standing && cup.number === 5 && formation.effect === 'pyramid',
        'fi-fcup--hole': !cup.standing && formation.effect === 'hole',
        'fi-fcup--gap5': !cup.standing && cup.number === 5,
      }"
      :style="cup.style"
      >{{ cup.number }}</span
    >
  </div>
</template>

<style scoped>
.fi-formation {
  position: relative;
  width: 184px;
  height: 165px;
}
.fi-fcup {
  position: absolute;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 2.5px dashed rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  color: rgba(255, 255, 255, 0.8);
  font-size: 14px;
  font-weight: 800;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
}
.fi-fcup--on {
  border: 4px solid white;
  background: var(--fi-color);
  color: white;
  box-shadow:
    0 5px 0 var(--fi-dark),
    0 10px 20px rgba(0, 0, 0, 0.3);
  animation: fi-fcup-pop 0.45s cubic-bezier(0.3, 1.7, 0.5, 1) both;
  animation-delay: var(--d);
}
@keyframes fi-fcup-pop {
  0% {
    transform: scale(0) translateY(-30px);
    opacity: 0;
  }
  100% {
    transform: scale(1) translateY(0);
    opacity: 1;
  }
}
/* Szenen ragen etwas ueber das Becher-Dreieck hinaus: im Knecht Platz bis zum Titel */
.fi-formation--scene:not(.fi-formation--still) {
  margin: 30px 0 36px;
}
.fi-formation--hair .fi-fcup--on {
  background: #54483e;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.4);
}
.fi-formation--mankini .fi-fcup--on {
  background: #4e9a06;
  box-shadow:
    0 4px 0 #2f6100,
    0 8px 14px rgba(0, 0, 0, 0.3);
}
.fi-formation--towers .fi-fcup--on {
  background: #4a5661;
  box-shadow:
    0 5px 0 #2a323a,
    0 8px 14px rgba(0, 0, 0, 0.3);
}
/* Fehlende Becher auf Haut und Logo: dunkler Rand, Weiss waere dort nicht zu sehen */
:is(.fi-formation--hair, .fi-formation--letter) .fi-fcup:not(.fi-fcup--on) {
  border-color: rgba(60, 10, 10, 0.4);
  color: rgba(60, 10, 10, 0.5);
  text-shadow: none;
}
/* Borat: Umrisse ueber dem Brusthaar */
.fi-formation--mankini .fi-fcup:not(.fi-fcup--on) {
  border-color: white;
  background: rgba(74, 48, 34, 0.35);
  color: white;
}
/* Bermudadreieck, Gazastreifen und BH: Umrisse auf hellem Meer, Sand und Himmel */
:is(.fi-formation--triangle, .fi-formation--stripe, .fi-formation--bra)
  .fi-fcup:not(.fi-fcup--on) {
  border-color: rgba(6, 43, 69, 0.5);
  color: rgba(6, 43, 69, 0.65);
  text-shadow: none;
}
/* Nord Stream: der gesprengte Platz liegt auf der hellen Explosion */
.fi-formation--pipeline .fi-fcup--gap5 {
  border-color: #5e1206;
  color: #5e1206;
  text-shadow: none;
}
/* Donut: glasierter Donut mit Streuseln um die Becher */
.fi-donut {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 210px;
  height: 210px;
  margin: -105px 0 0 -105px;
  border-radius: 50%;
  background:
    repeating-conic-gradient(
      from 7deg,
      transparent 0 11deg,
      #fff3b0 11deg 13deg,
      transparent 13deg 23deg,
      #2ea3c7 23deg 25deg,
      transparent 25deg 37deg,
      #ffffff 37deg 39deg,
      transparent 39deg 47deg
    ),
    radial-gradient(
      circle,
      transparent 0 55%,
      #f27baa 56% 69%,
      #d9935a 70% 74%,
      #b8743e 75%
    );
  -webkit-mask: radial-gradient(
    circle,
    transparent 54%,
    black 55%,
    black 72%,
    transparent 73%
  );
  mask: radial-gradient(
    circle,
    transparent 54%,
    black 55%,
    black 72%,
    transparent 73%
  );
  filter: drop-shadow(0 4px 10px rgba(122, 40, 72, 0.45));
  animation:
    fi-pop-in 0.5s ease-out both,
    fi-donut 3s linear infinite;
}
@keyframes fi-donut {
  100% {
    rotate: 360deg;
  }
}
@keyframes fi-pop-in {
  0% {
    transform: scale(0.3);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
/* Sharingan: rotes Auge, drei Tomoe kreisen, stehende Becher schwarz */
.fi-sharingan {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 200px;
  height: 200px;
  margin: -100px 0 0 -100px;
  border: 6px solid #111;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    #111 0 12%,
    #e5191f 13% 62%,
    #111 63% 65%,
    #e5191f 66%
  );
  box-shadow: 0 0 24px rgba(229, 25, 31, 0.7);
  animation:
    fi-pop-in 0.5s ease-out both,
    fi-sharingan 1.6s cubic-bezier(0.6, 0, 0.4, 1) 0.4s infinite;
}
.fi-tomoe {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 22px;
  height: 22px;
  margin: -11px 0 0 -11px;
  border-radius: 50% 50% 50% 0;
  background: #111;
  transform: rotate(calc(var(--i) * 120deg)) translateY(-62px) rotate(45deg);
}
@keyframes fi-sharingan {
  100% {
    rotate: 360deg;
  }
}
.fi-formation--eye .fi-fcup--on {
  background: #111;
  box-shadow:
    0 5px 0 #000,
    0 0 16px rgba(229, 25, 31, 0.8);
}

/* Windmuehle: dreht sich nach dem Aufploppen */
.fi-formation--spin {
  animation: fi-shuriken 1.1s cubic-bezier(0.5, 0, 0.3, 1) 0.9s both;
}
@keyframes fi-shuriken {
  100% {
    rotate: var(--fi-spin, 360deg);
  }
}

/* Arschlochbecher: das Loch in der Mitte pulsiert, die Becher drumherum wackeln */
.fi-fcup--hole {
  border: none;
  background: radial-gradient(circle, #1f1f1f 0%, #1f1f1f 45%, transparent 72%);
  color: transparent;
  animation: fi-hole 0.6s ease-in-out 0.5s 3 alternate both;
}
@keyframes fi-hole {
  0% {
    transform: scale(0.8);
  }
  100% {
    transform: scale(1.3);
  }
}
.fi-formation--hole .fi-fcup--on {
  animation:
    fi-fcup-pop 0.45s cubic-bezier(0.3, 1.7, 0.5, 1) both,
    fi-wobble 0.25s ease-in-out 4 alternate;
  animation-delay: var(--d), 1s;
}
@keyframes fi-wobble {
  0% {
    rotate: -8deg;
  }
  100% {
    rotate: 8deg;
  }
}
/* Linien hinter den Bechern: das A vom A-Team */
.fi-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.fi-lines polyline {
  fill: none;
  stroke: white;
  stroke-width: 16;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 520;
  stroke-dashoffset: 520;
  animation: fi-line-draw 0.8s ease-out 0.6s forwards;
}
/* Illuminati: das Auge geht auf, Becher 5 ist die Iris: gruen mit weissem Rand wie jeder stehende Becher */
.fi-eye {
  position: absolute;
  left: 50%;
  top: 62px;
  width: 120px;
  height: 100px;
  margin: -50px 0 0 -60px;
  overflow: visible;
  filter: drop-shadow(0 0 12px rgba(245, 213, 101, 0.9));
  animation: fi-pop-in 0.4s ease-out 0.7s both;
}
.fi-eye-ray {
  stroke: #f5d565;
  stroke-width: 4;
  stroke-linecap: round;
}
.fi-eye-ball {
  fill: #fff3c4;
  stroke: #f5d565;
  stroke-width: 5;
  stroke-linejoin: round;
}
.fi-fcup--iris {
  background: radial-gradient(circle, #111 0 38%, var(--fi-color) 44%);
}
/* Buttplug: wackelt */
.fi-formation--plug {
  animation: fi-wobble 0.25s ease-in-out 1s 6 alternate;
}
@keyframes fi-line-draw {
  100% {
    stroke-dashoffset: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fi-formation:not(.fi-formation--still) :is(.fi-donut, .fi-sharingan) {
    display: none;
  }
  .fi-formation--spin,
  .fi-formation--plug {
    animation: none;
  }
  .fi-fcup,
  .fi-eye {
    animation: none !important;
  }
}

/* Standbild: alles so, wie es nach dem Aufploppen steht */
.fi-formation--still,
.fi-formation--still * {
  animation: none !important;
}
.fi-formation--still .fi-lines polyline {
  stroke-dashoffset: 0;
}
</style>
