<template>
  <transition name="kc">
    <div
      v-if="celebration"
      :key="celebration.id"
      class="KnechtCelebration"
      :class="[`kc--${celebration.kind}`, { 'kc--guard': guard }]"
      :style="{ '--kc-color': look.color, '--kc-dark': look.dark }"
      aria-live="polite"
    >
      <div
        class="kc-stage"
        :style="{ transform: flipped ? 'rotate(180deg)' : undefined }"
      >
        <div class="kc-flash"></div>
        <!-- Effekte hinter dem Titel -->
        <div class="kc-stripes">
          <span
            v-for="i in 3"
            :key="i"
            class="kc-stripe"
            :style="{ '--i': i }"
          ></span>
        </div>
        <span
          v-for="ring in look.rings"
          :key="`r${ring}`"
          class="kc-ring"
          :style="{ '--i': ring }"
        ></span>
        <span
          v-for="particle in particles"
          :key="particle.key"
          class="kc-particle"
          :class="`kc-particle--${look.particle}`"
          :style="particle.style"
        ></span>
        <div v-if="celebration.kind === 'rerack'" class="kc-rack">
          <span
            v-for="cup in rerackCups"
            :key="cup.key"
            class="kc-rack-cup"
            :style="cup.style"
          ></span>
        </div>
        <span
          v-if="look.ball"
          class="kc-ball"
          :class="`kc-ball--${look.ball}`"
        ></span>
        <span
          v-if="look.ball === 'orbit'"
          class="kc-ball kc-ball--orbit kc-ball--second"
        ></span>

        <!-- Titel wie beim Bowling -->
        <div class="kc-content">
          <!-- Formation: kleines Becher-Dreieck mit Nummern, stehende Becher ploppen auf -->
          <KnechtFormationImage
            v-if="formation"
            :formation="formation"
            class="kc-formation-image"
          />
          <!-- Das Piktogramm der Aktion in gross, animiert -->
          <div v-else class="kc-icon">
            <KnechtCelebrationIcon :name="look.icon" :kind="celebration.kind" />
          </div>
          <div class="kc-title" :style="{ fontSize: titleSize }">
            {{ title }}
          </div>
          <div v-if="subtitle" class="kc-subtitle">{{ subtitle }}</div>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
// Grosse Animation nach besonderen Aktionen. Faengt keine Eingaben ab: man kann direkt weiter tippen.
const props = defineProps<{
  celebration: KnechtCelebration | null;
  flipped?: boolean;
  guard?: boolean;
}>(); // guard: Tipps abfangen

type ParticleKind =
  "debris" | "flame" | "ember" | "spark" | "confetti" | "star";
type Look = {
  title: string;
  subtitle?: (player: string, note?: string) => string;
  icon: KnechtIconName;
  color: string;
  dark: string;
  particle: ParticleKind | null;
  count: number;
  rings: number[];
  ball?: "bounce" | "orbit" | "loop";
};

const LOOKS: Record<KnechtCelebrationKind, Look> = {
  bomb: {
    title: "Bombe!",
    subtitle: (player) => `${player} · beide Bälle im selben Becher`,
    icon: "bomb",
    color: "#E5484D",
    dark: "#7A1418",
    particle: "debris",
    count: 26,
    rings: [1, 2],
  },
  "on-fire": {
    title: "On Fire!",
    subtitle: (player) => `${player} wirft weiter`,
    icon: "onfire",
    color: "#F76B15",
    dark: "#7A2400",
    particle: "flame",
    count: 44,
    rings: [],
  },
  "heating-up": {
    title: "Heaten Up",
    subtitle: (player) => `${player} · noch ein Treffer bis On Fire`,
    icon: "heating",
    color: "#F76B15",
    dark: "#8A3A00",
    particle: "ember",
    count: 16,
    rings: [],
  },
  ballsback: {
    title: "Balls Back!",
    subtitle: () => "Beide Bälle zurück",
    icon: "ballsback",
    color: "#2EA3C7",
    dark: "#0B4A5E",
    particle: "spark",
    count: 14,
    rings: [1],
    ball: "orbit",
  },
  deathcup: {
    title: "Deathcup!",
    subtitle: (player) => `${player} beendet das Spiel`,
    icon: "deathcup",
    color: "#FF4D4D",
    dark: "#000000",
    particle: "ember",
    count: 14,
    rings: [1, 2, 3],
  },
  nachwurf: {
    title: "Nachwurf!",
    subtitle: () => "Gentleman's Rule",
    icon: "nachwurf",
    color: "#1F8A70",
    dark: "#0A3D31",
    particle: "confetti",
    count: 30,
    rings: [],
  },
  overtime: {
    title: "Verlängerung!",
    subtitle: () => "2 × 3 Becher",
    icon: "overtime",
    color: "#F5A524",
    dark: "#6B4300",
    particle: "confetti",
    count: 30,
    rings: [],
  },
  bouncer: {
    title: "Bouncer!",
    subtitle: (player) => `${player} · über den Tisch`,
    icon: "bouncer",
    color: "#8E4EC6",
    dark: "#3A1260",
    particle: "spark",
    count: 10,
    rings: [],
    ball: "bounce",
  },
  rerack: {
    title: "Re-Rack!",
    subtitle: () => "Neue Formation",
    icon: "reRack",
    color: "#1F8A70",
    dark: "#0A3D31",
    particle: null,
    count: 0,
    rings: [],
  },
  // Gefangen und verwandelt sehen bewusst verschieden aus: Hand (blau) gegen Flugbahn mit Treffer (gold)
  trickshot: {
    title: "Gefangen!",
    subtitle: (player) => `${player} darf den Trickshot werfen`,
    icon: "catch",
    color: "#2EA3C7",
    dark: "#0B4A5E",
    particle: "spark",
    count: 10,
    rings: [1],
  },
  miss: {
    title: "Daneben",
    subtitle: (player) => player,
    icon: "miss",
    color: "#5B6B7A",
    dark: "#1F262E",
    particle: null,
    count: 0,
    rings: [],
  },
  owncup: {
    title: "Eigener Becher!",
    subtitle: (player) => `${player} · zählt für die Gegner`,
    icon: "owncup",
    color: "#C2410C",
    dark: "#4A1804",
    particle: "debris",
    count: 12,
    rings: [1],
  },
  airball: {
    title: "Airball!",
    subtitle: (player) => `${player} · über den Tisch`,
    icon: "airball",
    color: "#7C8A99",
    dark: "#2B333C",
    particle: null,
    count: 0,
    rings: [],
  },
  equalizer: {
    title: "Ausgleich!",
    subtitle: (player) => player,
    icon: "equalizer",
    color: "#3E63DD",
    dark: "#14245E",
    particle: "spark",
    count: 12,
    rings: [1],
  },
  lastcup: {
    title: "Letzter Becher!",
    subtitle: (player) => `${player} räumt ab`,
    icon: "lastCup",
    color: "#E0A800",
    dark: "#5C4300",
    particle: "star",
    count: 24,
    rings: [1, 2],
  },
  formation: {
    title: "Formation",
    icon: "reRack",
    color: "#E5484D",
    dark: "#7A1418",
    particle: "spark",
    count: 12,
    rings: [],
  },
  "yellow-card": {
    title: "Verwarnung",
    subtitle: (player, note) => `${player} · ${note ?? "Ellenbogen-Call"}`,
    icon: "penalty",
    color: "#F5C518",
    dark: "#5C4700",
    particle: null,
    count: 0,
    rings: [1],
  },
  "red-card": {
    title: "Strafbier!",
    subtitle: (player, note) => `${player} · ${note ?? "Strafbecher"}`,
    icon: "penalty",
    color: "#E5484D",
    dark: "#5E0E12",
    particle: "debris",
    count: 14,
    rings: [1, 2],
  },
  hit: {
    title: "Treffer!",
    subtitle: (player) => player,
    icon: "hit",
    color: "#2F9E44",
    dark: "#14532D",
    particle: "spark",
    count: 8,
    rings: [1],
  },
  "trickshot-hit": {
    title: "Trickshot!",
    subtitle: (player) => `${player} verwandelt`,
    icon: "trickshot",
    color: "#F5A524",
    dark: "#6B4300",
    particle: "star",
    count: 26,
    rings: [1, 2],
    ball: "loop",
  },
};

const formation = computed(() =>
  props.celebration?.kind === "formation"
    ? (props.celebration.formation ?? null)
    : null,
);
const look = computed<Look>(() => {
  const base = LOOKS[props.celebration?.kind ?? "bomb"];
  if (!formation.value) return base;
  const [color, dark] = FORMATION_COLORS[formation.value.effect];
  return {
    ...base,
    color,
    dark,
    particle: formation.value.effect === "donut" ? "confetti" : "spark",
    count: formation.value.effect === "donut" ? 18 : 12,
  };
});
const title = computed(() => formation.value?.name ?? look.value.title);
// Lange Woerter passen sich der Breite an, damit nichts abgeschnitten wird
const titleSize = computed(
  () =>
    `min(15cqw, ${(118 / Math.max(title.value.length, 1)).toFixed(1)}cqw, 96px)`,
);
const subtitle = computed(() => {
  if (formation.value)
    return `Becher ${[...formation.value.cups].sort((a, b) => a - b).join(" · ")} stehen`;
  return props.celebration && look.value.subtitle
    ? look.value
        .subtitle(props.celebration.player, props.celebration.note)
        .replace(/^ · /, "")
    : "";
});

// Zufall je Animation fest (aus der id), damit sich nichts beim Neuzeichnen verschiebt
const createRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const particles = computed(() => {
  if (!props.celebration || !look.value.particle) return [];
  const random = createRandom((props.celebration.id % 2147483646) + 1);
  return Array.from({ length: look.value.count }, (_, index) => {
    const angle = random() * Math.PI * 2;
    const distance = 30 + random() * 45;
    return {
      key: index,
      style: {
        "--x": `${(random() * 100).toFixed(1)}%`,
        "--dx": `${(Math.cos(angle) * distance).toFixed(1)}vmin`,
        "--dy": `${(Math.sin(angle) * distance).toFixed(1)}vmin`,
        "--s": (0.6 + random() * 0.9).toFixed(2),
        "--d": `${(random() * 0.5).toFixed(2)}s`,
        "--r": `${Math.round(random() * 720 - 360)}deg`,
        "--h": `${Math.round(random() * 360)}`,
      },
    };
  });
});

// Re-Rack: zehn kleine Becher fliegen durcheinander und ordnen sich zum Dreieck
const rerackCups = computed(() => {
  if (!props.celebration) return [];
  const random = createRandom((props.celebration.id % 2147483646) + 7);
  const cups: { key: number; style: Record<string, string> }[] = [];
  [4, 3, 2, 1].forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      cups.push({
        key: cups.length,
        style: {
          "--tx": `${((i - (count - 1) / 2) * 34).toFixed(0)}px`,
          "--ty": `${(row * 30 - 45).toFixed(0)}px`,
          "--fx": `${((random() - 0.5) * 320).toFixed(0)}px`,
          "--fy": `${((random() - 0.5) * 420).toFixed(0)}px`,
          "--d": `${(cups.length * 0.04).toFixed(2)}s`,
        },
      });
    }
  });
  return cups;
});
</script>

<style scoped>
.KnechtCelebration {
  position: absolute;
  inset: 0;
  z-index: 25;
  overflow: hidden;
  /* Laesst Tipps durch: auch waehrend langer Animationen (Heaten Up, Balls Back ...) kann man Spieler waehlen und eintragen */
  pointer-events: none;
  container-type: size;
}
/* Nur direkt nach einem Eintrag abfangen (Nutzertest: zu schnelles Weitertippen landete im falschen Zug) */
.kc--guard {
  pointer-events: auto;
  touch-action: none;
}
.kc-stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

/* Lichtblitz in der Farbe der Aktion */
.kc-flash {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at 50% 50%,
    color-mix(in srgb, var(--kc-color) 55%, transparent) 0%,
    color-mix(in srgb, var(--kc-color) 18%, transparent) 45%,
    transparent 75%
  );
  animation: kc-flash 2.2s ease-out both;
}
@keyframes kc-flash {
  0% {
    opacity: 0;
  }
  8% {
    opacity: 1;
  }
  70% {
    opacity: 0.7;
  }
  100% {
    opacity: 0;
  }
}

/* Schraege Streifen, die durchs Bild fegen */
.kc-stripes {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.kc-stripe {
  position: absolute;
  width: 160%;
  height: calc(18px + var(--i) * 10px);
  background: var(--kc-color);
  opacity: calc(0.9 - var(--i) * 0.22);
  transform: translateX(-120%) skewX(-24deg)
    translateY(calc((var(--i) - 2) * 46px));
  animation: kc-stripe 2.2s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: calc(var(--i) * 0.05s);
}
@keyframes kc-stripe {
  0% {
    transform: translateX(-120%) skewX(-24deg)
      translateY(calc((var(--i) - 2) * 46px));
  }
  22% {
    transform: translateX(0) skewX(-24deg)
      translateY(calc((var(--i) - 2) * 46px));
  }
  78% {
    transform: translateX(4%) skewX(-24deg)
      translateY(calc((var(--i) - 2) * 46px));
  }
  100% {
    transform: translateX(130%) skewX(-24deg)
      translateY(calc((var(--i) - 2) * 46px));
  }
}

/* Titel */
.kc-content {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  text-align: center;
  animation: kc-slam 2.2s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
}
@keyframes kc-slam {
  0% {
    transform: scale(3);
    opacity: 0;
    filter: blur(6px);
  }
  14% {
    transform: scale(0.88);
    opacity: 1;
    filter: blur(0);
  }
  22% {
    transform: scale(1.06);
  }
  30% {
    transform: scale(1);
  }
  80% {
    transform: scale(1);
    opacity: 1;
  }
  100% {
    transform: scale(1.25) translateY(-14px);
    opacity: 0;
  }
}
.kc-icon {
  display: grid;
  place-items: center;
  width: 112px;
  height: 112px;
  padding: 10px;
  border: 5px solid white;
  border-radius: 50%;
  background: var(--kc-color);
  color: white;
  box-shadow:
    0 8px 0 var(--kc-dark),
    0 14px 30px rgba(0, 0, 0, 0.35);
  animation: kc-icon 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) both;
}
@keyframes kc-icon {
  0% {
    transform: scale(0);
  }
  100% {
    transform: scale(1);
  }
}
.kc-title {
  font-weight: 900;
  font-style: italic;
  line-height: 0.95;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  white-space: nowrap;
  color: white;
  -webkit-text-stroke: 3px var(--kc-dark);
  paint-order: stroke fill;
  text-shadow:
    0 6px 0 var(--kc-dark),
    0 14px 34px rgba(0, 0, 0, 0.45);
  transform: skewX(-8deg);
}
.kc-subtitle {
  padding: 5px 14px;
  border-radius: 999px;
  background: var(--kc-dark);
  color: white;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3);
  animation: kc-subtitle 0.5s ease-out 0.35s both;
}
@keyframes kc-subtitle {
  0% {
    transform: translateY(16px);
    opacity: 0;
  }
  100% {
    transform: translateY(0);
    opacity: 1;
  }
}

/* Druckwellen */
.kc-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 120px;
  height: 120px;
  margin: -60px 0 0 -60px;
  border: 6px solid var(--kc-color);
  border-radius: 50%;
  animation: kc-ring 1.1s ease-out both;
  animation-delay: calc(var(--i) * 0.16s);
}
@keyframes kc-ring {
  0% {
    transform: scale(0.2);
    opacity: 1;
  }
  100% {
    transform: scale(5.5);
    opacity: 0;
  }
}

/* ─── Partikel ─── */
.kc-particle {
  position: absolute;
  left: 50%;
  top: 50%;
}
/* Bombe: Truemmer fliegen nach aussen */
.kc-particle--debris {
  width: calc(14px * var(--s));
  height: calc(14px * var(--s));
  border-radius: 3px;
  background: var(--kc-color);
  box-shadow: 0 0 10px var(--kc-color);
  animation: kc-burst 1.3s cubic-bezier(0.1, 0.7, 0.3, 1) both;
  animation-delay: calc(var(--d) * 0.3);
}
.kc-particle--spark {
  width: calc(10px * var(--s));
  height: calc(10px * var(--s));
  border-radius: 50%;
  background: white;
  box-shadow: 0 0 12px 4px var(--kc-color);
  animation: kc-burst 1.2s ease-out both;
  animation-delay: calc(0.15s + var(--d));
}
.kc-particle--star {
  width: calc(18px * var(--s));
  height: calc(18px * var(--s));
  background: var(--kc-color);
  clip-path: polygon(
    50% 0,
    61% 38%,
    100% 38%,
    68% 61%,
    80% 100%,
    50% 76%,
    20% 100%,
    32% 61%,
    0 38%,
    39% 38%
  );
  animation: kc-burst 1.4s ease-out both;
  animation-delay: calc(0.1s + var(--d));
}
@keyframes kc-burst {
  0% {
    transform: translate(-50%, -50%) scale(0) rotate(0);
    opacity: 1;
  }
  15% {
    opacity: 1;
  }
  100% {
    transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy)))
      scale(1) rotate(var(--r));
    opacity: 0;
  }
}
/* On Fire: Flammenwand am unteren Rand, einzelne Flammen zuengeln hoch */
.kc-particle--flame,
.kc-particle--ember {
  top: auto;
  bottom: -40px;
  left: var(--x);
}
.kc-particle--flame {
  width: calc(56px * var(--s));
  height: calc(56px * var(--s));
  margin-left: calc(-28px * var(--s));
  /* Tropfen mit Spitze nach oben */
  border-radius: 0 50% 50% 50%;
  background: radial-gradient(
    circle at 65% 65%,
    #fff3b0 0%,
    #f5a524 30%,
    #f76b15 60%,
    #e5484d 100%
  );
  mix-blend-mode: screen;
  animation: kc-flame 1.1s ease-in both;
  animation-delay: calc(var(--d) * 1.6);
}
@keyframes kc-flame {
  0% {
    transform: translateY(0) rotate(225deg) scale(0.5);
    opacity: 0;
  }
  20% {
    opacity: 1;
  }
  100% {
    transform: translateY(-34vh) translateX(calc(var(--dx) * 0.15))
      rotate(225deg) scale(0.15);
    opacity: 0;
  }
}
.kc--on-fire .kc-flash {
  background:
    linear-gradient(
      0deg,
      rgba(229, 72, 77, 0.85) 0%,
      rgba(247, 107, 21, 0.55) 14%,
      rgba(245, 165, 36, 0.2) 30%,
      transparent 48%
    ),
    radial-gradient(
      circle at 50% 50%,
      rgba(247, 107, 21, 0.35) 0%,
      transparent 70%
    );
}
.kc-particle--ember {
  width: calc(10px * var(--s));
  height: calc(10px * var(--s));
  background: #ffd27a;
  box-shadow: 0 0 10px 3px var(--kc-color);
  animation: kc-rise 2s ease-out both;
  animation-delay: var(--d);
}
@keyframes kc-rise {
  0% {
    transform: translateY(0) scale(0.6);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    transform: translateY(-75vh) translateX(calc(var(--dx) * 0.3)) scale(1.1);
    opacity: 0;
  }
}
/* Konfetti faellt von oben */
.kc-particle--confetti {
  top: -20px;
  left: var(--x);
  width: calc(9px * var(--s) + 4px);
  height: calc(14px * var(--s) + 4px);
  background: hsl(var(--h) 85% 58%);
  animation: kc-fall 2.2s linear both;
  animation-delay: var(--d);
}
@keyframes kc-fall {
  0% {
    transform: translateY(0) rotate(0);
    opacity: 1;
  }
  100% {
    transform: translateY(105vh) translateX(var(--dx)) rotate(var(--r));
    opacity: 0.8;
  }
}

/* ─── Baelle ─── */
.kc-ball {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 26px;
  height: 26px;
  margin: -13px 0 0 -13px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 35%,
    white 0%,
    #f1f1f1 40%,
    #c8c8c8 100%
  );
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
}
/* Bouncer: Ball springt quer durchs Bild */
.kc-ball--bounce {
  animation:
    kc-bounce-x 1.5s linear both,
    kc-bounce-y 1.5s both;
}
@keyframes kc-bounce-x {
  0% {
    translate: -60vw 0;
  }
  100% {
    translate: 60vw 0;
  }
}
@keyframes kc-bounce-y {
  0% {
    transform: translateY(-30vh);
    animation-timing-function: ease-in;
  }
  25% {
    transform: translateY(14vh);
    animation-timing-function: ease-out;
  }
  50% {
    transform: translateY(-14vh);
    animation-timing-function: ease-in;
  }
  75% {
    transform: translateY(14vh);
    animation-timing-function: ease-out;
  }
  100% {
    transform: translateY(-8vh);
  }
}
/* Balls Back: zwei Baelle kreisen um den Titel */
.kc-ball--orbit {
  animation: kc-orbit 1.6s cubic-bezier(0.4, 0, 0.2, 1) both;
}
.kc-ball--second {
  animation-delay: -0.8s;
}
@keyframes kc-orbit {
  0% {
    transform: rotate(0) translateX(150px) scale(0.4);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  85% {
    opacity: 1;
  }
  100% {
    transform: rotate(720deg) translateX(150px) scale(1);
    opacity: 0;
  }
}
/* Trickshot: Ball dreht eine Schleife */
.kc-ball--loop {
  animation: kc-loop 1.4s ease-in-out both;
}
@keyframes kc-loop {
  0% {
    transform: translate(-45vw, 25vh);
  }
  35% {
    transform: translate(-5vw, -22vh);
  }
  55% {
    transform: translate(18vw, -6vh);
  }
  70% {
    transform: translate(4vw, 8vh);
  }
  85% {
    transform: translate(-8vw, -4vh);
  }
  100% {
    transform: translate(45vw, -30vh);
    opacity: 0;
  }
}

/* Re-Rack: Becher sortieren sich zum Dreieck */
.kc-rack {
  position: absolute;
  left: 50%;
  top: 50%;
}
.kc-rack-cup {
  position: absolute;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  border: 4px solid white;
  border-radius: 50%;
  background: var(--kc-color);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
  animation: kc-rack 1.6s cubic-bezier(0.3, 1.4, 0.5, 1) both;
  animation-delay: var(--d);
}
@keyframes kc-rack {
  0% {
    transform: translate(var(--fx), var(--fy)) scale(0.4) rotate(-200deg);
    opacity: 0;
  }
  20% {
    opacity: 1;
  }
  55% {
    transform: translate(var(--tx), calc(var(--ty) - 130px)) scale(1) rotate(0);
    opacity: 1;
  }
  85% {
    transform: translate(var(--tx), calc(var(--ty) - 130px)) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate(var(--tx), calc(var(--ty) - 130px)) scale(0.6);
    opacity: 0;
  }
}

/* ─── Besonderheiten je Aktion ─── */
.kc--bomb .kc-content {
  animation:
    kc-slam 2.2s cubic-bezier(0.2, 0.9, 0.3, 1.2) both,
    kc-shake 0.5s linear 0.25s both;
}
@keyframes kc-shake {
  0%,
  100% {
    translate: 0 0;
  }
  15% {
    translate: -10px 4px;
  }
  30% {
    translate: 9px -6px;
  }
  45% {
    translate: -7px 6px;
  }
  60% {
    translate: 6px -3px;
  }
  75% {
    translate: -3px 2px;
  }
}
.kc--on-fire .kc-title {
  background: linear-gradient(
    0deg,
    #e5484d 0%,
    #f76b15 35%,
    #f5a524 65%,
    #fff3b0 100%
  );
  background-size: 100% 200%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: kc-fire-text 0.6s linear infinite alternate;
}
@keyframes kc-fire-text {
  0% {
    background-position: 0 0;
  }
  100% {
    background-position: 0 100%;
  }
}
.kc--heating-up .kc-title {
  color: #ffe2c7;
}
.kc--deathcup .kc-flash {
  background: radial-gradient(
    circle at 50% 50%,
    rgba(0, 0, 0, 0.55) 0%,
    rgba(0, 0, 0, 0.85) 70%
  );
  animation:
    kc-flash 2.2s ease-out both,
    kc-flicker 0.18s steps(2) 0.2s 4;
}
@keyframes kc-flicker {
  50% {
    background-color: rgba(255, 0, 0, 0.25);
  }
}
.kc--deathcup .kc-title {
  color: #ff4d4d;
  -webkit-text-stroke-color: #000;
}
.kc--deathcup .kc-stripe {
  background: #ff4d4d;
}
.kc--deathcup .kc-icon {
  background: #000;
  color: #ff4d4d;
  animation:
    kc-icon 0.7s cubic-bezier(0.3, 1.6, 0.5, 1) 0.1s both,
    kc-shake 0.4s linear 0.8s 2;
}

/* Treffer: kurze Variante (1,4 s statt 2,2 s), ohne Streifen */
.kc--hit .kc-flash,
.kc--hit .kc-content {
  animation-duration: 1.4s;
}
.kc--hit .kc-stripes {
  display: none;
}
.kc--hit .kc-title {
  font-size: min(11cqw, 64px) !important;
}

/* Karten: dunkler Kreis, damit die gelbe bzw. rote Karte heraussticht */
.kc--yellow-card .kc-icon,
.kc--red-card .kc-icon {
  background: #1f2328;
}

/* Formation (KnechtFormationImage) */
.kc-formation-image {
  margin-bottom: 6px;
}

/* Ein- und Ausblenden */
.kc-enter-active,
.kc-leave-active {
  transition: opacity 0.2s ease;
}
.kc-enter-from,
.kc-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .kc-stripes,
  .kc-ring,
  .kc-particle,
  .kc-ball,
  .kc-rack {
    display: none;
  }
  .kc-content,
  .kc-icon,
  .kc-subtitle,
  .kc--on-fire .kc-title {
    animation: none;
  }
}
</style>
