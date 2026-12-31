import {
  FORMATIONS,
  getCupNumbers,
  type Formation,
  type KnechtCelebrationKind,
} from "@bipo/shared";
import { createApp, h, nextTick, shallowRef, type Component } from "vue";
import "../../../packages/ui/app/assets/base.css";
import type { KnechtCelebration } from "../../../packages/ui/app/composables/useKnechtGame";
import { CELEBRATION_LOOKS } from "../../../packages/ui/app/utils/knechtCelebrationLooks";
import { useKnechtSound } from "../../../packages/ui/app/utils/knechtSound";
import { getAnimationName } from "../src/highlights/scenes";
import "./page.css";

// Laeuft in Chrome, gesteuert von render.ts: zeigt jede Animation des Knecht zu einem festen Zeitpunkt

const components = import.meta.glob<{ default: Component }>(
  "../../../packages/ui/app/components/knecht/*.vue",
  { eager: true },
);
const PLAYER = "{player}";
const TEN = { hit: [], pending: [] };
const [target, own] = [
  { ...TEN, hit: [0, 3, 4, 6, 7] },
  { ...TEN, hit: [0, 3, 4, 6, 7] },
].map(getCupNumbers) as [number[], number[]];

const createEntry = (
  kind: KnechtCelebrationKind,
  formation?: Formation,
): KnechtCelebration => ({
  id: 1000,
  kind,
  player: PLAYER,
  teamIndex: 0,
  formation,
  ...((kind === "mirror-match" || kind === "symmetry-match") && {
    racks: { target, own },
  }),
});
const entries = [
  ...(Object.keys(CELEBRATION_LOOKS) as KnechtCelebrationKind[])
    // Die hoert man im Video nur
    .filter((kind) => !["miss", "airball", "formation"].includes(kind))
    .map((kind) => createEntry(kind)),
  ...FORMATIONS.map((formation) => createEntry("formation", formation)),
];

const current = shallowRef<KnechtCelebration | null>(null);
const app = createApp(() =>
  h(
    components[
      "../../../packages/ui/app/components/knecht/KnechtCelebration.vue"
    ]!.default,
    {
      celebration: current.value,
    },
  ),
);
for (const [path, { default: component }] of Object.entries(components))
  app.component(path.split("/").at(-1)!.replace(".vue", ""), component);
app.mount("#app");

const show = async (index: number, seconds: number) => {
  if (current.value !== entries[index]) {
    current.value = null;
    await nextTick();
    current.value = entries[index]!;
    await nextTick();
  }
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = seconds * 1000;
  }
  document.querySelectorAll("svg").forEach((svg) => {
    svg.pauseAnimations();
    svg.setCurrentTime(seconds);
  });
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
};

// Namen kommen erst im Video dazu: hier nur Platz lassen und merken, wo sie stehen. Formationen nennen sonst feste Becher,
// im Spiel stehen sie auch gespiegelt
const getSubtitle = async (index: number) => {
  document.body.classList.remove("has-hidden-subtitle");
  await show(index, 1.2);
  const element = document.querySelector<HTMLElement>(".kc-subtitle");
  const isFormation = entries[index]!.kind === "formation";
  if (!element || (!isFormation && !element.innerText.includes(PLAYER)))
    return null;
  const text = element.innerText; // versteckt waere er leer
  document.body.classList.add("has-hidden-subtitle");
  if (isFormation) return null;
  const { left, width, top, height } = element.getBoundingClientRect();
  return {
    text,
    x: Math.round(left + width / 2),
    y: Math.round(top),
    height: Math.round(height),
    background: getComputedStyle(element).backgroundColor,
  };
};

// Der echte Ton des Knecht, nur in eine Datei statt aus dem Lautsprecher
const SAMPLE_RATE = 48000;
let context: OfflineAudioContext;
// Der Knecht legt seinen AudioContext nur einmal an, deshalb leitet dieser alles an den jeweils aktuellen weiter
Object.assign(window, {
  AudioContext: function () {
    return new Proxy(
      {},
      {
        get: (_, key) => {
          if (key === "state") return "running";
          const value: unknown = Reflect.get(context, key, context);
          return typeof value === "function" ? value.bind(context) : value;
        },
      },
    );
  },
});
const recordSound = async (name: "playMiss" | "playAirball" | "playFire") => {
  context = new OfflineAudioContext(1, SAMPLE_RATE * 2, SAMPLE_RATE);
  useKnechtSound()[name]();
  const samples = (await context.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(samples.buffer);
  let text = "";
  for (let index = 0; index < bytes.length; index += 8192)
    text += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(text);
};

Object.assign(window, {
  render: {
    names: entries.map(({ kind, formation }) =>
      getAnimationName(kind, formation),
    ),
    show,
    getSubtitle,
    recordSound,
  },
});
