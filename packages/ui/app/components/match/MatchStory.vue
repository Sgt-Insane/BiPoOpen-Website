<script setup lang="ts">
import type { Pair } from "@bipo/shared";

// Story-Bilder zum Durchwischen: teilen, kopieren oder speichern
const props = defineProps<{ game: StoryGame }>();

const CHART_WIDTH = 376;
const THEMES = [
  { value: "light" as const, label: "Helle Schrift" },
  { value: "dark" as const, label: "Dunkle Schrift" },
];
const POSITIONS = [
  { value: "top" as const, label: "Oben" },
  { value: "middle" as const, label: "Mitte" },
  { value: "bottom" as const, label: "Unten" },
];

const PANELS = [
  { value: "none" as const, label: "Ohne Fläche" },
  { value: "panel" as const, label: "Mit Fläche" },
];
const PHOTO_OPTIONS = [
  { value: "with" as const, label: "Mit Foto" },
  { value: "without" as const, label: "Nur Statistik" },
];

const theme = ref<StoryTheme>("light");
const position = ref<StoryPosition>("bottom");
const panel = ref<"none" | "panel">("none");
const data = computed(() => getStoryData(props.game));

// ─── Bilder ───
type Slide = {
  key: string;
  label: string;
  url: string;
  canvas: HTMLCanvasElement;
};
const slides = shallowRef<Slide[]>([]);
const chartHost = useTemplateRef("chartHost");
// Logos liegen auf dem Server und lassen sich nicht in ein Bild im Bild laden
const chartGame = computed(() => ({
  ...props.game,
  sides: props.game.sides.map((side) => ({
    ...side,
    team: side.team && { ...side.team, logoId: null },
  })) as StoryGame["sides"],
}));
const colors = computed(
  () => data.value.sides.map(({ color }) => color) as Pair<string>,
);

let run = 0;
const render = async () => {
  const current = ++run;
  await nextTick();
  const svg = chartHost.value?.querySelector("svg");
  const [chart, portraits] = await Promise.all([
    svg ? renderChartImage(svg).catch(() => null) : null,
    Promise.all(data.value.players.map(({ imageId }) => loadPortrait(imageId))),
  ]);
  if (current !== run) return;
  const templates: { key: string; label: string; template: StoryTemplate }[] = [
    { key: "endstand", label: "Endstand", template: { type: "result" } },
    ...(chart
      ? [
          {
            key: "verlauf",
            label: "Spielverlauf",
            template: { type: "curve" as const },
          },
        ]
      : []),
    ...data.value.players.map(({ name }, index) => ({
      key: `spieler-${index + 1}`,
      label: name,
      template: { type: "player" as const, index, portrait: portraits[index] },
    })),
    ...(data.value.players.some(({ cups }) => cups.some(Boolean))
      ? [
          {
            key: "trefferbild",
            label: "Trefferbild",
            template: { type: "cups" as const },
          },
        ]
      : []),
    ...(data.value.players.some(({ award }) => award)
      ? [
          {
            key: "titel",
            label: "Titel",
            template: { type: "awards" as const },
          },
        ]
      : []),
  ];
  slides.value = templates.map(({ key, label, template }) => {
    const canvas = drawStory(
      data.value,
      template,
      {
        theme: theme.value,
        position: position.value,
        hasPanel: panel.value === "panel",
      },
      chart,
    );
    return { key, label, canvas, url: canvas.toDataURL("image/png") };
  });
};
onMounted(render);
watch([theme, position, panel, data], render);

const track = useTemplateRef("track");
const shown = ref(0);
const onScroll = () => {
  shown.value = Math.round(track.value!.scrollLeft / track.value!.clientWidth);
};

// Eigenes Foto: Hintergrund der Vorschau, auf Wunsch fest im geteilten Bild. Hochgeladen wird es nirgends
const hasCamera = window.matchMedia("(pointer: coarse)").matches;
const photo = shallowRef<HTMLImageElement | null>(null);
const photoMode = ref<"with" | "without">("with");
const sharedPhoto = computed(() =>
  photoMode.value === "with" ? photo.value : null,
);
const forgetPhoto = () => {
  if (photo.value) URL.revokeObjectURL(photo.value.src);
};
const onPhoto = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Sonst loest dasselbe Foto kein zweites Mal aus
  input.value = "";
  if (!file) return;
  message.value = "";
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(image.src);
    message.value =
      "Dieses Foto kann der Browser nicht anzeigen. Nimm ein JPG oder PNG.";
    return;
  }
  forgetPhoto();
  photo.value = image;
};
onBeforeUnmount(forgetPhoto);
watch([photo, position], () => {
  if (photo.value) theme.value = getThemeForPhoto(photo.value, position.value);
});

// ─── Teilen ───
const isBusy = ref(false);
const message = ref("");
const canShare = !!navigator.canShare?.({
  files: [new File([""], "test.png", { type: "image/png" })],
});
const canCopy =
  !!navigator.clipboard?.write && typeof ClipboardItem !== "undefined";
const getFile = async () => {
  const { canvas: story, key } = slides.value[shown.value]!;
  const canvas = sharedPhoto.value
    ? withPhoto(story, sharedPhoto.value)
    : story;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Bild fehlt");
  return new File([blob], `bipo-story-${key}.png`, { type: "image/png" });
};
const attempt = async (action: () => Promise<string>) => {
  isBusy.value = true;
  message.value = "";
  try {
    message.value = await action();
  } catch (error) {
    // Teilen selbst abgebrochen
    if ((error as Error).name !== "AbortError")
      message.value = "Das hat nicht geklappt, versuch „Speichern“.";
  }
  isBusy.value = false;
};
const share = () =>
  attempt(async () => {
    await navigator.share({ files: [await getFile()] });
    return "";
  });
const copy = () =>
  attempt(async () => {
    // Safari verlangt das Promise direkt im ClipboardItem
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": getFile() }),
    ]);
    return sharedPhoto.value
      ? "Kopiert."
      : "Kopiert. In der Story lange tippen, einfügen und auf volle Größe ziehen.";
  });
const download = () =>
  attempt(async () => {
    const file = await getFile();
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement("a"), {
      href: url,
      download: file.name,
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return "Gespeichert.";
  });
</script>

<template>
  <div class="MatchStory">
    <div
      ref="chartHost"
      class="chart"
      :style="getStoryChartStyle(theme)"
      aria-hidden="true"
    >
      <MatchCupChart
        :game="chartGame"
        :colors="colors"
        :fixed-width="CHART_WIDTH"
      />
    </div>

    <div ref="track" class="track" @scroll.passive="onScroll">
      <figure v-for="{ key, label, url } in slides" :key="key">
        <div
          class="preview"
          :class="`is-${theme}`"
          :style="photo ? { backgroundImage: `url(${photo.src})` } : undefined"
        >
          <img :src="url" :alt="label" />
        </div>
        <figcaption>{{ label }}</figcaption>
      </figure>
    </div>
    <div class="dots" aria-hidden="true">
      <span
        v-for="({ key }, index) in slides"
        :key="key"
        :class="{ 'is-shown': index === shown }"
      />
    </div>

    <!-- Mit eigenem Foto passt sich die Schriftfarbe von selbst an -->
    <SegmentTabs
      v-if="!photo"
      v-model="theme"
      :options="THEMES"
      label="Schriftfarbe"
    />
    <SegmentTabs v-model="position" :options="POSITIONS" label="Position" />
    <SegmentTabs
      v-model="panel"
      :options="PANELS"
      label="Hintergrund der Schrift"
    />
    <div class="photos">
      <label v-if="hasCamera" class="photo"
        ><i class="pi pi-camera" />Foto aufnehmen<input
          type="file"
          accept="image/*"
          capture="environment"
          @change="onPhoto"
      /></label>
      <label class="photo"
        ><i class="pi pi-image" />{{ photo ? "Anderes Foto" : "Foto wählen"
        }}<input type="file" accept="image/*" @change="onPhoto"
      /></label>
    </div>
    <SegmentTabs
      v-if="photo"
      v-model="photoMode"
      :options="PHOTO_OPTIONS"
      label="Was wird geteilt?"
    />

    <div class="actions">
      <button
        v-if="canShare"
        type="button"
        class="bp-btn bp-btn--primary"
        :disabled="isBusy || !slides.length"
        @click="share"
      >
        <i class="pi pi-share-alt" />Teilen
      </button>
      <button
        v-if="canCopy"
        type="button"
        class="bp-btn"
        :disabled="isBusy || !slides.length"
        @click="copy"
      >
        <i class="pi pi-copy" />Kopieren
      </button>
      <button
        type="button"
        class="bp-btn"
        :class="{ 'bp-btn--primary': !canShare }"
        :disabled="isBusy || !slides.length"
        @click="download"
      >
        <i class="pi pi-download" />Speichern
      </button>
    </div>
    <p aria-live="polite">
      {{
        message ||
        (sharedPhoto
          ? "Foto und Statistik werden zusammen als ein Bild geteilt."
          : "Bis auf die Statistik ist das Bild durchsichtig: in der Story über dein Foto legen und auf volle Größe ziehen.")
      }}
    </p>
  </div>
</template>

<style scoped>
.MatchStory {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
/* Vorlage fuer das Bild, selbst nie zu sehen */
.chart {
  position: fixed;
  top: 0;
  left: 0;
  visibility: hidden;
  pointer-events: none;
}
.track {
  display: flex;
  min-height: calc(min(52vh, 160vw) + 28px);
  overflow-x: auto;
  border-radius: 16px;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
figure {
  display: flex;
  flex: 0 0 100%;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  scroll-snap-align: center;
}
/* Beispielfoto im Story-Format, damit man sieht, was durchsichtig ist */
.preview {
  width: min(100%, calc(52vh * 9 / 16));
  aspect-ratio: 9 / 16;
  margin: 0 auto;
  overflow: hidden;
  border-radius: 16px;
  background-position: center;
  background-size: cover;
}
.preview.is-light {
  background-image: radial-gradient(
    circle at 30% 20%,
    #5b6b8c 0%,
    #1e2a44 55%,
    #0e1424 100%
  );
}
.preview.is-dark {
  background-image: radial-gradient(
    circle at 30% 20%,
    #ffffff 0%,
    #f3e6cf 55%,
    #e2cfa9 100%
  );
}
.preview img {
  display: block;
  width: 100%;
  height: 100%;
}
figcaption {
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}
.dots {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-top: -4px;
}
.dots span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--bp-border-strong);
}
.dots .is-shown {
  background: var(--main-color);
}
.photos {
  display: flex;
  gap: 8px;
}
.photo {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  border: 1.5px dashed var(--bp-border-strong);
  border-radius: 12px;
  color: var(--bp-text-muted);
  font-size: 14px;
  font-weight: 700;
}
.photo input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.actions {
  display: flex;
  gap: 8px;
}
.actions .bp-btn {
  flex: 1;
  min-height: 48px;
  padding: 0 8px;
}
p {
  margin: 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  text-align: center;
}
</style>
