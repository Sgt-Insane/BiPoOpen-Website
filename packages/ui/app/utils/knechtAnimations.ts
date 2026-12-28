import { computed, ref } from "vue";
import { readSetting, writeSetting } from "./settings";

// Wie viele grosse Animationen der Knecht zeigt, getrennt je Modus und pro Geraet gespeichert:
// 'all' = bei jeder Aktion (auch Fehlwurf), 'special' = nur besondere (useBiPoKnecht.ts), 'off' = keine.
// Standard: ueberall nur besondere. Gespeichert wird nur, was jemand selbst gewaehlt hat, die Wahl bleibt also erhalten.

// player: Handy liegt auf dem Tisch, referee: Schiedsrichter haelt es
export type KnechtMode = "player" | "referee";
// Auto: Der Modus folgt der Ausrichtung des Bildschirms (hochkant = Spieler, quer = Schiri)
export type KnechtModeSetting = KnechtMode | "auto";
export type AnimationLevel = "all" | "special" | "off";

const DEFAULTS: Record<KnechtMode, AnimationLevel> = {
  player: "special",
  referee: "special",
};
const storageKey = (mode: KnechtMode) => `bipo_knecht_animations_${mode}`;

const read = (mode: KnechtMode): AnimationLevel => {
  const stored = readSetting(storageKey(mode));
  return stored === "all" || stored === "special" || stored === "off"
    ? stored
    : DEFAULTS[mode];
};

const levels = ref<Record<KnechtMode, AnimationLevel>>({
  player: read("player"),
  referee: read("referee"),
});

// Aktueller Modus des Knechts (setzt KnechtTable.vue)
export const animationMode = ref<KnechtMode>("player");

export const animationLevel = computed(() => levels.value[animationMode.value]);

// Aendert die Einstellung fuer den aktuellen Modus
export const setAnimationLevel = (level: AnimationLevel) => {
  levels.value = { ...levels.value, [animationMode.value]: level };
  writeSetting(storageKey(animationMode.value), level);
};

export const ANIMATION_OPTIONS: { label: string; value: AnimationLevel }[] = [
  { label: "Alle", value: "all" },
  { label: "Besondere", value: "special" },
  { label: "Aus", value: "off" },
];
