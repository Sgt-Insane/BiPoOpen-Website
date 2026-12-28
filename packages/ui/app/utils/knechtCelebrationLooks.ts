import type { KnechtIconName } from "./knechtIcons";
import type { KnechtCelebrationKind } from "../composables/useKnechtGame";

// Aussehen der grossen Animationen (KnechtCelebration.vue)

type ParticleKind =
  "debris" | "flame" | "ember" | "spark" | "confetti" | "star";
export type CelebrationLook = {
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

// Jede Art braucht hier einen Eintrag (Typ und Test). Bewusst ohne eigene Animation: Fuehrungswechsel (kaeme bei engen Spielen
// staendig, der Spielstand steht oben), Sieg (Bildschirm "Spielende") sowie Zug starten, Pause und Weiter (nur Zeitmessung).
// Kante: Nahansicht bzw. "Wohin danach?" beim Eintragen, danach wie jeder Nullwurf.
export const CELEBRATION_LOOKS: Record<KnechtCelebrationKind, CelebrationLook> =
  {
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
      subtitle: (player) => `${player} darf werfen, bis es daneben geht`,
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
      icon: "formation",
      color: "#E5484D",
      dark: "#7A1418",
      particle: "spark",
      count: 12,
      rings: [],
    },
    "yellow-card": {
      title: "Verwarnung",
      subtitle: (player, note) => `${player} · ${note ?? "Ellenbogen-Call"}`,
      icon: "warning",
      color: "#F5C518",
      dark: "#5C4700",
      particle: null,
      count: 0,
      rings: [1],
    },
    "red-card": {
      title: "Strafbier!",
      subtitle: (player, note) => `${player} · ${note ?? "ein eigener Becher"}`,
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
