<script setup lang="ts">
import type { Formation } from "@bipo/shared";

const props = defineProps<{ formation: Formation; still?: boolean }>();

// Feste "Zufallszahlen" (0-1), damit ein Bild immer gleich aussieht
const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

// Gespiegelte Stellung: Szene um die Mittelachse (x 92) klappen
const MIRRORED = "matrix(-1 0 0 1 184 0)";

// Twin Towers und Merkel-Raute gibt es an mehreren Plaetzen: So weit ist die Mitte der Becher von der gezeichneten weg
const CUP_X = [92, 68, 116, 44, 92, 140, 20, 68, 116, 164];
const shiftX = computed(() => {
  const { cups } = props.formation;
  return cups.reduce((sum, cup) => sum + CUP_X[cup - 1]!, 0) / cups.length - 92;
});

// ─── Mauer ───
const BRICK_COLORS = ["#A0522D", "#8F4726", "#AE6038", "#97502E"];
const ROW_HEIGHT = 13;
const WALL_TOP = -5;
const WALL_LEFT = -14;
const WALL_RIGHT = 198;
const BREACH_WIDTHS = [31, 27, 22, 25]; // halbe Breite der Luecke je Reihe, oben breiter
const RUBBLE: [number, number, number][] = [
  [-37, 51, -14],
  [-17, 54, 9],
  [4, 52, -7],
  [25, 54, 16],
  [43, 49, -24],
  [-8, 41, 22],
  [14, 41, -16],
];

const wall = computed(() => {
  const missing = [7, 8, 9, 10].find(
    (cup) => !props.formation.cups.includes(cup),
  );
  const gap = missing ? 20 + (missing - 7) * 48 : null;
  const standing: {
    rect: { x: number; y: number; width: number; height: number };
    fill: string;
    row: number;
  }[] = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 10; i++) {
      const left = WALL_LEFT - (row % 2) * 12 + i * 24;
      // Rand der Mauer und die Luecke schneiden die Steine ab
      const pieces: [number, number][] =
        gap === null
          ? [[left, left + 22]]
          : [
              [left, Math.min(left + 22, gap - BREACH_WIDTHS[row]!)],
              [Math.max(left, gap + BREACH_WIDTHS[row]!), left + 22],
            ];
      pieces.forEach(([from, to]) => {
        const x = Math.max(from, WALL_LEFT),
          width = Math.min(to, WALL_RIGHT) - x;
        if (width > 3)
          standing.push({
            rect: {
              x,
              y: WALL_TOP + row * ROW_HEIGHT,
              width,
              height: ROW_HEIGHT - 2,
            },
            fill: BRICK_COLORS[(i * 3 + row) % 4]!,
            row,
          });
      });
    }
  }
  const fallen =
    gap === null
      ? []
      : RUBBLE.map(([dx, y, angle], i) => ({
          x: gap + dx,
          y,
          angle,
          fill: BRICK_COLORS[i % 4],
        }));
  return { standing, fallen };
});

// ─── Twin Towers ───
const TOWERS = [
  { x: 49, y: 6, fire: 48, antenna: false },
  { x: 97, y: -4, fire: 22, antenna: true },
];
const facade = (x: number, y: number) =>
  [4, 8, 12, 16, 20, 29, 33].map((dx) => `M${x + dx} ${y} V120`).join(" ");
// x, y, Radius, Farbe: dicht an den Tuermen, nach links groesser und heller
const SMOKE: [number, number, number, string][] = [
  [-26, 0, 22, "#8D949B"],
  [-8, -16, 21, "#A3A9AF"],
  [-4, 12, 18, "#6C747C"],
  [14, -8, 21, "#8D949B"],
  [20, 14, 16, "#565E66"],
  [36, -14, 18, "#A3A9AF"],
  [42, 6, 17, "#6C747C"],
  [56, 16, 13, "#474E55"],
  [62, -8, 17, "#8D949B"],
  [74, 6, 14, "#565E66"],
  [86, -8, 13, "#6C747C"],
  [98, 4, 11, "#474E55"],
  [108, 12, 8, "#3A4046"],
  [60, 32, 9, "#3A4046"],
];

// ─── Gazastreifen: Truemmer als unregelmaessige Vierecke, nur neben der Schneise ───
const RUBBLE_COLORS = ["#A5A29B", "#87847D", "#BDB9B0", "#74716B", "#97897A"];
const RUINS: [number, number, number][] = [
  [-34, -24, 1],
  [152, -22, 1.05],
  [186, 44, 0.8],
  [-32, 128, 1],
  [44, 156, 0.9],
  [94, -28, 0.8],
];
const rubble = computed(() => {
  if (props.formation.effect !== "stripe") return [];
  const [left, right] = props.still ? [-120, 304] : [-34, 212];
  const [top, bottom] = props.still ? [-34, 200] : [-24, 198];
  const paths = RUBBLE_COLORS.map(() => "");
  for (let i = 0; i < 1500; i++) {
    const x = -120 + noise(i + 9000) * 424,
      y = -34 + noise(i + 11000) * 234;
    const fromLane = Math.abs(x - 92 - (y - 62) * 0.575);
    if (x < left || x > right || y < top || y > bottom || fromLane < 22)
      continue;
    const size = 2 + noise(i + 13000) ** 3 * 9;
    const corners = [0, 1, 2, 3].map((corner) => {
      const angle =
        ((corner + noise(i * 4 + corner + 15000) * 0.7) * Math.PI) / 2;
      return `${(x + Math.cos(angle) * size).toFixed(1)} ${(y + Math.sin(angle) * size * 0.75).toFixed(1)}`;
    });
    paths[i % RUBBLE_COLORS.length] += `M${corners.join(" L")} Z `;
  }
  return paths.map((path, i) => ({ path, fill: RUBBLE_COLORS[i] }));
});

// Zackiger Stern: Explosion und aufgerissenes Blech
const burst = (
  x: number,
  y: number,
  outer: number,
  inner: number,
  points: number,
) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 ? inner : outer * (i % 4 ? 0.8 : 1);
    const angle = (Math.PI * i) / points;
    return `${i ? "L" : "M"}${(x + Math.sin(angle) * radius).toFixed(1)} ${(y - Math.cos(angle) * radius).toFixed(1)}`;
  }).join(" ") + " Z";

// ─── Nord Stream ───
const PIPES = ["M-3 -20 L114 183", "M45 -20 L82 45", "M102 79 L162 183"];
// Flansche quer zur Roehre, in den Luecken zwischen den Bechern
const FLANGE_POINTS: [number, number][] = [
  [32, 41],
  [56, 82.6],
  [80, 124.4],
  [128, 124.4],
  [140, 145],
  [1.5, -12],
  [49.5, -12],
];
const FLANGES = FLANGE_POINTS.map(
  ([x, y]) => `M${x - 18} ${y + 10.4} L${x + 18} ${y - 10.4}`,
).join(" ");
const DEBRIS: [number, number][] = [
  [128, 44],
  [120, 22],
  [58, 84],
  [134, 76],
  [92, 112],
];
const BUBBLES = [
  [104, 14, 5],
  [92, -4, 7],
  [112, -14, 4],
  [122, 2, 3.5],
  [98, 30, 3.5],
];

// ─── Merkel-Raute: Finger der linken Hand, die rechte ist gespiegelt ───
const FINGERS = [
  { path: "M0 128 L30 164 L78 202", width: 15 },
  { path: "M4 118 L36 148 L83 191", width: 15 },
  { path: "M12 104 L42 132 L86 179", width: 16 },
  { path: "M4 90 L36 60 L86 23", width: 17 },
];

// ─── A-Team: x, y, Groesse. Die ersten beiden sitzen in den Luecken von 8 und 9 ───
const BULLET_HOLES = [
  [68, 20, 1.25],
  [116, 20, 1.25],
  [-12, 62, 1],
  [8, 104, 0.85],
  [34, 142, 1.1],
  [150, 108, 1],
  [186, 66, 0.9],
  [146, 156, 0.85],
  [174, 134, 1.1],
  [92, -12, 0.85],
  [2, 158, 0.8],
  [30, -14, 0.7],
  [156, -13, 0.8],
];

// ─── Haare ───
const isHair = (x: number, y: number) => {
  const inHead = ((x - 92) / 103) ** 2 + ((y - 75) / 95) ** 2 < 1;
  const inPatch = ((x - 92) / 28) ** 2 + ((y - 144) / 25) ** 2 < 1;
  const bald =
    Math.abs(x - 92) < (y < 38 ? 0 : y < 60 ? 30 : 30 + (y - 60) * 0.95);
  return inPatch || (inHead && y < 98 && !bald);
};
const drawHair = (offset: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const x = -14 + noise(offset + i) * 212,
      y = -23 + noise(offset + i + 0.5) * 194;
    if (!isHair(x, y)) return "";
    // Vom Wirbel nach aussen
    const angle =
      Math.atan2(y - 45, x - 92) + (noise(offset + i + 0.25) - 0.5) * 0.6;
    return `M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(angle) * 7).toFixed(1)} ${(Math.sin(angle) * 7).toFixed(1)}`;
  }).join(" ");
const HAIR = drawHair(1, 620);
const HAIR_LIGHT = drawHair(2000, 260);
const CHEST_HAIR = Array.from({ length: 150 }, (_, i) => {
  const y = -8 + noise(i + 5000) * 112;
  const x =
    92 + (noise(i + 6000) - 0.5) * 2 * Math.max(7, 46 - Math.max(0, y) * 0.5);
  return `M${x.toFixed(1)} ${y.toFixed(1)} q${((noise(i + 7000) - 0.5) * 9).toFixed(1)} 2 ${((noise(i + 8000) - 0.5) * 7).toFixed(1)} 7`;
}).join(" ");
</script>

<template>
  <!-- Gezeichnete Szene hinter den Bechern einer Formation. Koordinaten wie das Becher-Dreieck (184 x 165),
         Mitte der Becher: 7-10 auf y 20, 4-6 auf y 62, 2 und 3 auf y 104, 1 auf y 145. -->
  <svg
    class="fi-scene"
    :class="{ 'fi-scene--still': still }"
    viewBox="0 0 184 165"
    aria-hidden="true"
  >
    <!-- Berliner Mauer, beim Mauerfall mit eingestuerztem Stueck am fehlenden Becher -->
    <g v-if="formation.effect === 'wall'">
      <rect
        v-for="(brick, i) in wall.standing"
        :key="i"
        class="fi-brick"
        v-bind="brick.rect"
        rx="1.5"
        :fill="brick.fill"
        :style="{ '--row': brick.row }"
      />
      <g
        v-for="(brick, i) in wall.fallen"
        :key="`f${i}`"
        :transform="`translate(${brick.x} ${brick.y}) rotate(${brick.angle})`"
      >
        <rect
          class="fi-brick-fallen"
          x="-9"
          y="-5"
          width="18"
          height="10"
          rx="1.5"
          :fill="brick.fill"
          stroke="#3B2414"
          stroke-width="1.5"
          :style="{ '--i': i }"
        />
      </g>
    </g>

    <!-- Checkpoint Charlie: Schranke hinter der letzten Reihe, Wachhaus hinter Becher 1 -->
    <g v-else-if="formation.effect === 'checkpoint'">
      <rect x="188" y="2" width="14" height="46" rx="2" fill="#D8DEE3" />
      <g class="fi-barrier">
        <rect x="-22" y="7" width="216" height="26" rx="3" fill="white" />
        <path
          v-for="i in 9"
          :key="i"
          :d="`M${i * 24 - 38} 33 l10 -26 h12 l-10 26 Z`"
          fill="#D7263D"
        />
      </g>
      <g class="fi-hut">
        <rect x="46" y="116" width="92" height="74" fill="#F1F4F6" />
        <path d="M38 118 L92 98 L146 118 Z" fill="#8A969F" />
        <rect x="51" y="126" width="24" height="26" fill="#2C3A46" />
        <rect x="109" y="126" width="24" height="26" fill="#2C3A46" />
        <path d="M46 159 H138" stroke="#D7263D" stroke-width="6" />
        <text x="92" y="185">CHECKPOINT</text>
      </g>
    </g>

    <!-- Twin Towers: zwei graue Hochhaeuser, dunkler Rauch zieht nach links -->
    <g
      v-else-if="formation.effect === 'towers'"
      :transform="`translate(${shiftX} 0)`"
    >
      <g
        v-for="tower in TOWERS"
        :key="tower.x"
        class="fi-tower"
        :style="{ '--i': tower.x > 90 ? 1 : 0 }"
      >
        <path
          v-if="tower.antenna"
          :d="`M${tower.x + 16} ${tower.y} V${tower.y - 20}`"
          stroke="#EDF1F4"
          stroke-width="2.5"
        />
        <rect
          :x="tower.x"
          :y="tower.y"
          width="38"
          :height="120 - tower.y"
          fill="#AEB8C0"
        />
        <rect
          :x="tower.x + 25"
          :y="tower.y"
          width="13"
          :height="120 - tower.y"
          fill="#87929B"
        />
        <path :d="facade(tower.x, tower.y)" stroke="#6F7B85" stroke-width="1" />
        <path
          :d="`M${tower.x} ${tower.y + 58} h38`"
          stroke="#D3DAE0"
          stroke-width="3"
        />
        <path
          :d="`M${tower.x} ${tower.fire} l6 -5 7 4 6 -6 7 5 6 -5 6 4 v9 l-7 4 -6 -4 -7 5 -6 -4 -6 4 -6 -3 Z`"
          fill="#25292D"
        />
        <path
          :d="`M${tower.x + 5} ${tower.fire + 5} l4 -6 4 5 4 -7 5 7 4 -5 5 6 Z`"
          fill="#FF7A1A"
          class="fi-fire"
        />
      </g>
      <g class="fi-smoke">
        <circle
          v-for="(puff, i) in SMOKE"
          :key="i"
          :cx="puff[0]"
          :cy="puff[1]"
          :r="puff[2]"
          :fill="puff[3]"
          :style="{ '--i': i }"
        />
      </g>
    </g>

    <!-- Friedrich von oben: Haarkranz hinten und an den Seiten, vorne die einzelne Insel (Becher 1) -->
    <g v-else-if="formation.effect === 'hair'" class="fi-head">
      <ellipse cx="-13" cy="98" rx="8" ry="15" fill="#D98E6B" />
      <ellipse cx="197" cy="98" rx="8" ry="15" fill="#D98E6B" />
      <ellipse cx="92" cy="176" rx="13" ry="14" fill="#D98E6B" />
      <path
        d="M-12 112 L22 164 M196 112 L162 164"
        stroke="#15181C"
        stroke-width="5"
        stroke-linecap="round"
      />
      <path
        d="M20 160 Q50 188 82 176 M164 160 Q134 188 102 176 M82 176 Q92 170 102 176"
        fill="none"
        stroke="#15181C"
        stroke-width="6"
        stroke-linecap="round"
      />
      <ellipse cx="92" cy="75" rx="106" ry="98" fill="#E8A47F" />
      <path
        d="M-11 99 A106 98 0 1 1 195 99 L166 106 Q140 100 127 80 Q118 62 119 50 Q112 38 92 38 Q72 38 65 50 Q66 62 57 80 Q44 100 18 106 Z"
        fill="#6A5D52"
      />
      <ellipse cx="92" cy="144" rx="29" ry="26" fill="#6A5D52" />
      <path
        :d="HAIR"
        stroke="#3F362F"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <path
        :d="HAIR_LIGHT"
        stroke="#A39689"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </g>

    <!-- Borat: neongruener String vor dem Strand -->
    <g v-else-if="formation.effect === 'mankini'">
      <path
        d="M52 -34 Q30 -22 -16 -18 Q-30 -14 -30 10 L-6 40 Q8 80 4 120 Q2 160 6 200 H178 Q182 160 180 120 Q176 80 190 40 L214 10 Q214 -14 200 -18 Q154 -22 132 -34 Z"
        fill="#DDA27C"
      />
      <path
        :d="CHEST_HAIR"
        fill="none"
        stroke="#4A3022"
        stroke-width="1.7"
        stroke-linecap="round"
      />
      <g class="fi-string">
        <path
          d="M-6 -22 L36 -22 Q50 56 92 116 Q134 56 148 -22 L190 -22 Q182 62 126 158 Q116 186 92 190 Q68 186 58 158 Q2 62 -6 -22 Z"
          fill="#A8F22B"
          stroke="#6CB80E"
          stroke-width="3"
          stroke-linejoin="round"
        />
      </g>
    </g>

    <!-- Arbeitsamt: das Logo auf der Spitze, damit das A genau auf den Bechern liegt. Gespiegelt, wenn die Stellung gespiegelt ist -->
    <g v-else-if="formation.effect === 'letter'" class="fi-agency">
      <g :transform="formation.cups.includes(10) ? MIRRORED : undefined">
        <circle cx="92" cy="78" r="126" fill="#E2001A" />
        <path
          d="M92 201 L-16 13 H128 Q133 13 130 19 L119 36 Q113 44 103 44 H59.2 L92 101 L164.5 -25.1 A126 126 0 0 1 200 13.1 Z"
          fill="white"
        />
      </g>
    </g>

    <!-- Nord Stream: zwei Roehren unter den Bechern (7 4 2 1 und 8 5 3), die zweite wird bei Becher 5 gesprengt -->
    <g
      v-else-if="formation.effect === 'pipeline'"
      :transform="formation.cups.includes(10) ? MIRRORED : undefined"
    >
      <g v-for="pipe in PIPES" :key="pipe" fill="none">
        <path :d="pipe" stroke="#46535E" stroke-width="37" />
        <path :d="pipe" stroke="#93A4B1" stroke-width="31" />
        <path :d="pipe" stroke="#C6D3DC" stroke-width="9" />
      </g>
      <path :d="FLANGES" stroke="#5E6C78" stroke-width="7" />
      <g class="fi-blast">
        <circle cx="92" cy="62" r="40" fill="#FF7A1A" opacity=".35" />
        <path :d="burst(92, 62, 41, 22, 13)" fill="#E5341B" />
        <path :d="burst(92, 62, 32, 17, 11)" fill="#FF9A1F" />
        <path :d="burst(92, 62, 20, 11, 9)" fill="#FFE45C" />
        <circle cx="92" cy="62" r="7" fill="white" />
      </g>
      <path
        v-for="(piece, i) in DEBRIS"
        :key="i"
        class="fi-debris"
        :d="`M${piece[0]} ${piece[1]} l8 -4 3 7 -8 4 Z`"
        fill="#C6D3DC"
        stroke="#46535E"
        stroke-width="1.5"
        :style="{ '--x': `${92 - piece[0]}px`, '--y': `${62 - piece[1]}px` }"
      />
      <circle
        v-for="(bubble, i) in BUBBLES"
        :key="`b${i}`"
        class="fi-bubble"
        :cx="bubble[0]"
        :cy="bubble[1]"
        :r="bubble[2]"
        fill="rgba(255, 255, 255, .3)"
        stroke="white"
        stroke-width="1.5"
        :style="{ '--i': i }"
      />
    </g>

    <!-- Bermudadreieck: Karte mit Miami (7), Bermuda (10) und San Juan (1), dafuer etwas zurechtgerueckt.
             Im Profil fuellt das Meer die ganze Kachel, egal wie breit sie ist -->
    <g v-else-if="formation.effect === 'triangle'" class="fi-map">
      <rect
        v-if="still"
        x="-250"
        y="-60"
        width="684"
        height="290"
        fill="#B9F3FB"
      />
      <rect
        v-else
        x="-34"
        y="-30"
        width="252"
        height="226"
        rx="14"
        fill="#B9F3FB"
      />
      <path
        d="M-34 32 H218 M-34 118 H218 M44 -30 V196 M140 -30 V196"
        stroke="#8FD3DE"
        stroke-width="1"
      />
      <g
        fill="#A3D65C"
        stroke="#7FB23E"
        stroke-width="1"
        stroke-linejoin="round"
      >
        <path
          d="M-30 -30 L26 -30 Q28 -14 36 0 Q46 16 42 34 Q38 48 30 44 Q20 38 14 24 Q6 10 -2 -2 Q-14 -10 -24 -10 Q-32 -18 -30 -30 Z"
        />
        <path
          d="M58 40 l7 4 -2 7 -6 -4 Z M70 54 l5 8 -4 5 -4 -8 Z M50 58 l6 3 0 8 -6 -4 Z M80 72 l7 3 -2 5 -7 -3 Z M94 84 l6 2 -1 5 -7 -2 Z"
        />
        <path
          d="M-28 98 Q-14 84 4 88 Q22 92 36 104 Q48 112 58 122 Q50 128 38 124 Q30 114 16 108 Q0 100 -14 100 Q-24 104 -28 98 Z"
        />
        <path d="M2 142 q10 -5 20 1 q-4 7 -13 6 q-7 -1 -7 -7 Z" />
        <path
          d="M34 146 Q44 134 58 138 Q70 140 72 150 Q64 158 54 156 Q44 162 32 156 Q40 152 34 146 Z"
        />
        <path
          d="M78 144 Q94 136 116 142 Q124 148 116 156 Q96 162 80 156 Q74 150 78 144 Z"
        />
        <path
          d="M154 10 q12 -12 22 2 q8 12 -4 22 q-14 6 -20 -6 q-4 -8 2 -18 Z"
        />
      </g>
      <path
        class="fi-triangle"
        d="M20 20 H164 L92 145 Z"
        fill="rgba(229, 25, 31, .08)"
        stroke="#E5191F"
        stroke-width="5"
        stroke-dasharray="11 7"
      />
      <text x="14" y="-9">Miami</text>
      <text x="166" y="-9">Bermuda</text>
      <text x="92" y="186">San Juan</text>
    </g>

    <!-- Merkel-Raute: zwei Haende vor dem roten Blazer, die Raute legt sich um die vier Becher -->
    <g v-else-if="formation.effect === 'diamond'">
      <rect
        v-if="still"
        x="-250"
        y="-60"
        width="684"
        height="290"
        fill="#D8232A"
      />
      <rect
        v-else
        x="-40"
        y="-30"
        width="264"
        height="240"
        rx="14"
        fill="#D8232A"
      />
      <path d="M92 -30 V210" stroke="#A3141A" stroke-width="2" />
      <g
        v-for="y in [-4, 104]"
        :key="y"
        fill="#F6EFE4"
        stroke="#B9AC98"
        stroke-width="1"
      >
        <circle cx="92" :cy="y" r="9" />
        <path
          :d="`M89 ${y - 3} v6 M95 ${y - 3} v6`"
          stroke="#8E0F15"
          stroke-width="1.6"
        />
      </g>
      <g
        v-for="side in ['', MIRRORED]"
        :key="side || 'links'"
        :transform="`translate(${shiftX} ${shiftX ? -42 : 0}) ${side}`"
      >
        <g
          class="fi-hand"
          stroke-linecap="round"
          stroke-linejoin="round"
          fill="none"
        >
          <!-- Von hinten nach vorne: Ringfinger, Mittelfinger, Handruecken, Zeigefinger, Daumen -->
          <template v-for="finger in FINGERS" :key="finger.path">
            <path
              :d="finger.path"
              stroke="#A8694C"
              :stroke-width="finger.width + 2.5"
            />
            <path
              :d="finger.path"
              stroke="#EDB99A"
              :stroke-width="finger.width"
            />
          </template>
          <path
            d="M-34 76 Q-4 62 20 74 Q34 90 28 112 Q20 142 -2 142 Q-20 138 -34 130 Z"
            fill="#EDB99A"
          />
          <path
            d="M14 98 q8 6 14 14 M4 112 q8 6 14 14"
            stroke="#C98B6B"
            stroke-width="1.6"
          />
          <path
            d="M83 24.5 l4 -2.5 M83 176 l4 4 M80 188 l4 3.5"
            stroke="#FBE3D6"
            stroke-width="5"
          />
          <path
            d="M-40 54 L-14 62 Q-10 104 -18 148 L-40 156 Z"
            fill="#B9171E"
            stroke="#8E0F15"
            stroke-width="2"
          />
        </g>
      </g>
    </g>

    <!-- Gazastreifen: zerstoerte Stadt von oben, die Schneise laeuft durch die drei fehlenden Becher (8 5 3) -->
    <g
      v-else-if="formation.effect === 'stripe'"
      :transform="formation.cups.includes(3) ? MIRRORED : undefined"
    >
      <rect
        v-if="still"
        x="-250"
        y="-60"
        width="684"
        height="290"
        fill="#6B6A66"
      />
      <rect
        v-else
        x="-40"
        y="-30"
        width="264"
        height="236"
        rx="14"
        fill="#6B6A66"
      />
      <path
        v-for="layer in rubble"
        :key="layer.fill"
        :d="layer.path"
        :fill="layer.fill"
        stroke="#3E3D3A"
        stroke-width=".6"
      />
      <g
        v-for="ruin in RUINS"
        :key="ruin.join()"
        :transform="`translate(${ruin[0]} ${ruin[1]}) scale(${ruin[2]})`"
      >
        <path
          d="M0 34 V6 L6 0 L11 7 L17 3 L22 11 L29 8 L32 16 V34 Z"
          fill="#8F8C85"
          stroke="#3E3D3A"
          stroke-width="1"
        />
        <path
          d="M32 16 L40 21 V38 L32 34 Z"
          fill="#5C5A55"
          stroke="#3E3D3A"
          stroke-width="1"
        />
        <path
          d="M4 13 h5 v5 h-5 Z M13 13 h5 v5 h-5 Z M4 23 h5 v6 h-5 Z M13 23 h5 v6 h-5 Z M22 23 h5 v6 h-5 Z"
          fill="#2B2A28"
        />
      </g>
      <g class="fi-lane">
        <path
          d="M15 -30 L63 -30 L72 -12 L84 10 L99 34 L111 57 L125 80 L137 104 L152 128 L164 152 L186 184 L199 206 L151 206 L138 180 L124 158 L114 134 L98 112 L88 88 L73 66 L62 42 L47 20 L36 0 Z"
          fill="#CDB78F"
        />
        <path
          d="M31 -30 L167 206 M47 -30 L183 206"
          stroke="#B39C73"
          stroke-width="2.5"
        />
      </g>
    </g>

    <!-- BH auf der Waescheleine: je drei Becher liegen in einem Koerbchen (7 8 4 und 9 10 6) -->
    <g v-else-if="formation.effect === 'bra'">
      <rect
        v-if="still"
        x="-250"
        y="-60"
        width="684"
        height="290"
        fill="#BFE6F7"
      />
      <rect
        v-else
        x="-40"
        y="-34"
        width="264"
        height="240"
        rx="14"
        fill="#BFE6F7"
      />
      <path
        d="M-26 132 q2 -13 15 -11 q7 -13 20 -6 q13 -3 14 10 q7 7 -3 7 Z M160 112 q2 -11 13 -9 q7 -11 18 -5 q12 -2 12 8 q6 6 -3 6 Z"
        fill="white"
      />
      <path
        :d="still ? 'M-250 -25 H434' : 'M-40 -25 H224'"
        stroke="#6B7680"
        stroke-width="2.5"
      />
      <g class="fi-bra">
        <g
          v-for="side in [undefined, MIRRORED]"
          :key="side ?? 'links'"
          :transform="side"
          stroke-linejoin="round"
        >
          <path
            d="M4 2 L-30 12 V32 L4 46 Z"
            fill="#F783AC"
            stroke="#A61E4D"
            stroke-width="2"
          />
          <path d="M12 -4 V-27" stroke="#A61E4D" stroke-width="9" />
          <path d="M12 -4 V-27" stroke="#F783AC" stroke-width="5.5" />
          <path
            d="M12 -10 Q38 -4 92 0 V34 Q86 93 44 93 Q2 92 -7 34 Q-10 4 12 -10 Z"
            fill="#FAA2C1"
            stroke="#A61E4D"
            stroke-width="2.5"
          />
          <path
            d="M-2 40 Q8 85 44 86 Q80 85 86 38"
            fill="none"
            stroke="#E64980"
            stroke-width="2"
            stroke-dasharray="4 3"
          />
          <path
            d="M13 -8 Q38 -2 90 2"
            fill="none"
            stroke="white"
            stroke-width="7"
            stroke-linecap="round"
            stroke-dasharray="0 7.4"
          />
          <path
            d="M8 -33 h8 l-1 17 h-6 Z"
            fill="#E0A458"
            stroke="#8A5A1E"
            stroke-width="1.5"
          />
        </g>
        <path
          d="M92 2 L80 -6 V10 Z M92 2 L104 -6 V10 Z"
          fill="#D6336C"
          stroke="#7D1539"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <circle
          cx="92"
          cy="2"
          r="3.5"
          fill="#D6336C"
          stroke="#7D1539"
          stroke-width="1.5"
        />
      </g>
    </g>

    <!-- A-Team: Einschussloecher wie im Vorspann, eins nach dem anderen -->
    <g v-else-if="formation.effect === 'van'">
      <g
        v-for="(hole, i) in BULLET_HOLES"
        :key="i"
        :transform="`translate(${hole[0]} ${hole[1]}) rotate(${i * 47}) scale(${hole[2]})`"
      >
        <g class="fi-bullet" :style="{ '--i': i }">
          <path
            :d="burst(0, 0, 13, 7.5, 9)"
            fill="#DDE1E5"
            stroke="#7D868E"
            stroke-width="1"
            stroke-linejoin="round"
          />
          <circle r="6.8" fill="#6B737A" />
          <circle r="5.4" fill="#050607" />
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
/* Der Knecht zeigt eine Formation 2,2 s: bis etwa 1,5 s muss alles da sein */
.fi-scene {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
/* Mauer waechst Reihe fuer Reihe, beim Mauerfall kippen danach die Steine heraus */
.fi-brick {
  animation: fi-brick 0.3s ease-out both;
  animation-delay: calc((3 - var(--row)) * 0.12s);
}
@keyframes fi-brick {
  0% {
    transform: translateY(16px);
    opacity: 0;
  }
}
.fi-brick-fallen {
  animation: fi-brick-fall 0.6s cubic-bezier(0.5, 0, 0.8, 0.6) both;
  animation-delay: calc(0.6s + var(--i) * 0.05s);
}
@keyframes fi-brick-fall {
  0% {
    transform: translateY(-42px) rotate(-70deg);
  }
}
.fi-barrier {
  transform-origin: 184px 20px;
  animation: fi-barrier 0.7s cubic-bezier(0.4, 0, 0.6, 1) 0.3s both;
}
@keyframes fi-barrier {
  0% {
    transform: rotate(70deg);
  }
}
.fi-hut {
  transform-origin: 92px 190px;
  animation: fi-scene-pop 0.4s cubic-bezier(0.3, 1.4, 0.5, 1) 0.5s both;
}
.fi-scene text {
  font-family: Arial, Helvetica, sans-serif;
  font-weight: 800;
  text-anchor: middle;
}
.fi-hut text {
  fill: #15191d;
  font-size: 12px;
}
.fi-map text {
  fill: #15191d;
  font-size: 12px;
}
.fi-map .fi-triangle {
  animation: fi-triangle 0.5s ease-out 0.6s both;
}
@keyframes fi-triangle {
  0% {
    opacity: 0;
  }
}
@keyframes fi-scene-pop {
  0% {
    transform: scale(0);
    opacity: 0;
  }
}
.fi-tower {
  animation: fi-tower 0.6s ease-out both;
  animation-delay: calc(0.2s + var(--i) * 0.15s);
}
@keyframes fi-tower {
  0% {
    transform: translateY(60px);
    opacity: 0;
  }
}
.fi-fire {
  animation: fi-fire 0.35s ease-in-out infinite alternate;
}
@keyframes fi-fire {
  100% {
    opacity: 0.55;
  }
}
.fi-smoke {
  filter: blur(1.5px);
}
.fi-smoke circle {
  opacity: 0.93;
  transform-box: fill-box;
  transform-origin: center;
  animation:
    fi-smoke-in 0.6s ease-out both,
    fi-smoke 1.6s ease-in-out infinite alternate;
  animation-delay: calc(1.1s - var(--i) * 0.05s), calc(var(--i) * -0.37s);
}
@keyframes fi-smoke-in {
  0% {
    opacity: 0;
  }
}
@keyframes fi-smoke {
  0% {
    transform: translate(2px, 1px) scale(0.95);
  }
  100% {
    transform: translate(-4px, -2px) scale(1.08);
  }
}
.fi-head {
  transform-origin: 92px 82px;
  animation: fi-scene-pop 0.45s cubic-bezier(0.3, 1.4, 0.5, 1) both;
}
.fi-string {
  transform-origin: 92px -22px;
  animation: fi-string 0.7s cubic-bezier(0.3, 1.8, 0.5, 1) 0.3s both;
}
@keyframes fi-string {
  0% {
    transform: scaleY(0.1);
    opacity: 0;
  }
}
.fi-agency {
  transform-origin: 92px 82px;
  animation: fi-stamp 0.4s cubic-bezier(0.5, 0, 0.7, 1) 0.5s both;
}
@keyframes fi-stamp {
  0% {
    transform: scale(2);
    opacity: 0;
  }
  80% {
    transform: scale(0.94);
    opacity: 1;
  }
}
.fi-blast {
  transform-origin: 92px 62px;
  animation:
    fi-blast 0.5s cubic-bezier(0.2, 1.6, 0.5, 1) 0.6s both,
    fi-blast-flicker 0.3s ease-in-out 1.1s infinite alternate;
}
@keyframes fi-blast {
  0% {
    transform: scale(0);
  }
}
@keyframes fi-blast-flicker {
  100% {
    transform: scale(1.08) rotate(4deg);
  }
}
.fi-debris {
  animation: fi-debris 0.5s ease-out 0.65s both;
}
@keyframes fi-debris {
  0% {
    transform: translate(var(--x), var(--y));
    opacity: 0;
  }
}
.fi-bubble {
  animation: fi-bubble 1.2s ease-out infinite both;
  animation-delay: calc(0.8s + var(--i) * 0.13s);
}
@keyframes fi-bubble {
  0% {
    transform: translateY(34px);
    opacity: 0;
  }
  40% {
    opacity: 1;
  }
  100% {
    transform: translateY(-20px);
    opacity: 0;
  }
}
.fi-hand {
  animation: fi-hand 0.5s cubic-bezier(0.3, 1.3, 0.5, 1) 0.3s both;
}
@keyframes fi-hand {
  0% {
    transform: translateX(-60px);
    opacity: 0;
  }
}
.fi-lane {
  transform-origin: 92px -30px;
  animation: fi-lane 0.5s ease-out 0.4s both;
}
@keyframes fi-lane {
  0% {
    opacity: 0;
  }
}
.fi-bra {
  transform-origin: 92px -25px;
  animation: fi-bra 1.3s ease-out 0.1s both;
}
@keyframes fi-bra {
  0% {
    transform: scaleY(0.1);
    opacity: 0;
  }
  25% {
    transform: scaleY(1.08) skewX(7deg);
    opacity: 1;
  }
  50% {
    transform: skewX(-5deg);
  }
  75% {
    transform: skewX(2deg);
  }
  100% {
    transform: none;
  }
}
.fi-bullet {
  animation: fi-bullet 0.16s ease-out both;
  animation-delay: calc(0.4s + var(--i) * 0.07s);
}
@keyframes fi-bullet {
  0% {
    transform: scale(2.6);
    opacity: 0;
    filter: brightness(4);
  }
}
.fi-scene--still,
.fi-scene--still * {
  animation: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .fi-scene * {
    animation: none !important;
  }
}
</style>
