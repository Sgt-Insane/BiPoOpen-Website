<script setup lang="ts">
import type { TeamIndex } from "@bipo/shared";
import { useToast } from "primevue/usetoast";

// Kamera auf der Live-Seite: Livestream und Aufnahme, einzeln oder zusammen. Die Aufnahme schreibt mit, was auf den
// anderen Handys eingetragen wird (Trainingsdaten fuer die automatische Wurferkennung). Liest das Live-Spiel nur und
// belegt dort keinen Platz. Nur im Browser

// Nach dem Spiel noch kurz jubeln, dann nicht aus Versehen weitersenden
const STREAM_AFTER_GAME_MS = 60_000;
const LOW_SPACE_MINUTES = 30;

const props = defineProps<{
  id: string;
  isRunning: boolean;
  canStream: boolean;
  canRecord: boolean;
}>();
const isOpen = defineModel<boolean>("open", { required: true });
const toast = useToast();
const ask = useAsk();
const reportError = (summary: string) => (detail: string) =>
  toast.add({ severity: "error", summary, detail, life: 8000 });

// Noch nicht angegeben: null
const leftTeam = ref<TeamIndex | null>(null);
const rightTeam = computed({
  get: () => (leftTeam.value === null ? null : leftTeam.value === 0 ? 1 : 0),
  set: (team) => {
    leftTeam.value = team === null ? null : team === 0 ? 1 : 0;
  },
});
const freeMinutes = ref<number | null>(null);
const now = ref(Date.now());

let log = createRecordingLog();
// Gemeinsame Uhr mit den Handys am Tisch. Es gilt der Abgleich beim Start: Stellt sich die Uhr des Handys waehrend der
// Aufnahme um, passt er weiter zur Startzeit des Videos
useServerClock();
let clockAtStart = getServerClock();
const {
  game,
  problem,
  watchGame,
  stop: stopWatching,
} = useRecordedGame((next, seenAt) => {
  log.observe(next, seenAt);
  camera.saveData();
  highlights.observe(next);
});
const names = computed(() => game.value?.game.sides.map(getSideName) ?? []);
const isGameOver = computed(
  () =>
    !game.value?.nextId &&
    (game.value?.status === "done" || game.value?.status === "aborted"),
);

// ─── Aufnahme ───
const camera = useCameraRecorder({
  canRecord: () => props.canRecord,
  buildData: (endedAt) =>
    JSON.stringify(
      log.build({
        startedAt: camera.startedAt.value!,
        startEventAt: camera.startEventAt.value,
        clock: clockAtStart.synced ? clockAtStart : getServerClock(),
        endedAt,
        video: {
          file: camera.file.value,
          mimeType: camera.mimeType.value,
          ...(camera.settings.value ?? { width: 0, height: 0, frameRate: 0 }),
        },
        camera: { label: camera.cameraLabel.value },
        leftTeam: leftTeam.value,
        interruptions: camera.interruptions.value,
      }),
      null,
      2,
    ),
  onFinished: async (recording) => {
    // Ohne Dateispeicher liegt die Aufnahme nur im Arbeitsspeicher und muss gleich heruntergeladen werden
    const isStored = (await listRecordings()).some(
      ({ name }) => name === recording.name,
    );
    if (!isStored) void downloadRecording(recording);
    toast.add({
      severity: "success",
      summary: "Aufnahme fertig",
      detail: isStored
        ? "Du findest sie im Profil unter Aufnahmen."
        : "Video und Würfe werden heruntergeladen. Fragt der Browser nach, bitte erlauben.",
      life: 8000,
    });
    void updateFreeSpace();
  },
  onError: reportError("Aufnahme"),
});
const { stream, settings, state, bytes, interruptions } = camera;
watch(leftTeam, () => camera.saveData());
const isBusy = computed(() => state.value !== "idle");
const canStart = computed(
  () =>
    !!stream.value &&
    !!game.value &&
    !isGameOver.value &&
    leftTeam.value !== null,
);

const pad = (value: number) => String(value).padStart(2, "0");
const start = () => {
  // Was schon eingetragen ist, war nicht im Video
  log = createRecordingLog();
  clockAtStart = getServerClock();
  if (game.value) log.observe(game.value, Date.now());
  const date = new Date();
  void camera.start(
    `bipo-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`,
  );
};

// ─── Live-Video ───
const broadcast = useStreamBroadcast(leftTeam, reportError("Livestream"));
const { state: broadcastState, viewers, hasAudio, muted } = broadcast;
const isLive = computed(() => broadcastState.value === "live");
// Dann weder die Kamera schliessen noch die Seite aus Versehen verlassen
const isActive = computed(() => isBusy.value || broadcastState.value !== "off");
const startStream = () => {
  if (canStart.value) void broadcast.start(game.value!.id, stream.value!);
};
// Nebenbei entstehen die Szenen fuer das Highlight-Video
const highlights = useHighlights(leftTeam, reportError("Highlights"));
const { status: highlightStatus } = highlights;
const isUploading = computed(() => highlightStatus.value === "uploading");
watch(isLive, (isSending) => {
  if (isSending)
    highlights.start(() => [
      ...(stream.value?.getVideoTracks() ?? []),
      ...broadcast.getMicrophone(),
    ]);
  else highlights.stop();
});
// Revanche: Das naechste Spiel hat eine eigene Seite, dort weitersenden
watch(
  () => game.value?.id,
  (id, before) => {
    if (!id || !before || !isLive.value) return;
    broadcast.stop();
    startStream();
  },
);
// Kein Standbild senden
watch(camera.cameraMessage, (message) => {
  if (message) broadcast.stop();
});
let streamEnd: ReturnType<typeof setTimeout> | undefined;
watch(
  () => isGameOver.value && isLive.value,
  (isEnding) => {
    clearTimeout(streamEnd);
    if (isEnding) streamEnd = setTimeout(broadcast.stop, STREAM_AFTER_GAME_MS);
  },
);
// Bildschirm bleibt an und die Seite laedt nicht neu. Die Aufnahme regelt das selbst, gibt es an ihrem Ende aber frei
watch(
  [isLive, state, isUploading],
  ([isSending, current, isBusyUploading]) => {
    if (current !== "idle") return;
    const isNeeded = isSending || isBusyUploading;
    setRecording(isNeeded);
    if (isNeeded) requestWakeLock();
    else releaseWakeLock();
  },
  { flush: "sync" },
);

// ─── Anzeige ───
const video = useTemplateRef("video");
watch([stream, video], () => {
  if (video.value) video.value.srcObject = stream.value;
});
// Tatsaechliche Bildgroesse, auch nach dem Drehen des Handys
const updateSize = () => {
  const { videoWidth: width, videoHeight: height } = video.value!;
  if (width && settings.value)
    settings.value = { ...settings.value, width, height };
};
const status = computed(() => {
  if (problem.value === "missing")
    return "Live-Spiel nicht gefunden, wird erneut versucht";
  if (problem.value) return "Keine Verbindung zum Spiel, wird erneut versucht";
  if (!game.value) return "Verbinde mit dem Spiel …";
  if (isGameOver.value)
    return isBusy.value
      ? "Spiel ist vorbei, du kannst die Aufnahme beenden"
      : "Spiel ist vorbei";
  return null;
});
const warnings = computed(() => {
  const { width, height } = settings.value ?? { width: 0, height: 0 };
  return [
    height > width &&
      "Handy quer stellen, sonst passt der Tisch nicht ins Bild.",
    props.canRecord &&
      !isBusy.value &&
      freeMinutes.value !== null &&
      freeMinutes.value < LOW_SPACE_MINUTES &&
      `Der Speicher reicht nur für etwa ${freeMinutes.value} Minuten.`,
    isBusy.value &&
      camera.inMemory.value &&
      "Dieser Browser speichert das Video erst am Ende. Seite nicht schließen und nur kurz aufnehmen.",
    isBusy.value &&
      interruptions.value.length > 0 &&
      `Die Aufnahme wurde ${interruptions.value.length}× unterbrochen. Lass die App im Vordergrund.`,
  ].filter((warning) => typeof warning === "string");
});
const elapsed = computed(() =>
  formatGameClock((now.value - (camera.startedAt.value ?? now.value)) / 1000),
);

const updateFreeSpace = async () => {
  const free = await getFreeSpace();
  freeMinutes.value =
    free === null
      ? null
      : Math.max(0, Math.floor(free / (VIDEO_BITS_PER_SECOND / 8) / 60));
};
const open = () => {
  isOpen.value = true;
  void watchGame(props.id);
  void camera.openCamera();
  if (props.canRecord) void updateFreeSpace();
};
const close = () => {
  stopWatching();
  camera.closeCamera();
  leftTeam.value = null;
  isOpen.value = false;
};

const warnUnload = (event: BeforeUnloadEvent) => {
  if (isActive.value || isUploading.value) event.preventDefault();
};
const confirmLeave = () => {
  if (isUploading.value && !isActive.value)
    return ask(
      "Seite verlassen?",
      "Die Highlights werden noch hochgeladen. Im Video fehlen sonst die letzten Szenen.",
      "Verlassen",
    );
  return (
    !isActive.value ||
    ask(
      `${isBusy.value ? "Aufnahme" : "Livestream"} beenden?`,
      "Beim Verlassen der Seite geht es nicht weiter.",
      "Beenden",
    )
  );
};
onBeforeRouteLeave(confirmLeave);
// Zur Revanche: gleiche Seite mit anderer Adresse
onBeforeRouteUpdate((to, from) => to.path === from.path || confirmLeave());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  window.addEventListener("beforeunload", warnUnload);
  timer = setInterval(() => {
    now.value = Date.now();
  }, 500);
});
onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", warnUnload);
  clearInterval(timer);
  clearTimeout(streamEnd);
  setRecording(false);
  releaseWakeLock();
});
</script>

<template>
  <p
    v-if="highlightStatus !== 'idle'"
    class="bp-notice highlights"
    aria-live="polite"
  >
    <template v-if="isUploading"
      ><i class="pi pi-spin pi-spinner" /> Highlights werden hochgeladen, bitte
      Seite offen lassen …</template
    >
    <template v-else
      ><i class="pi pi-check" /> Highlights sind hochgeladen, du kannst die
      Seite schließen. Das Video ist in ein paar Minuten fertig.</template
    >
  </p>
  <div v-if="!isOpen && isRunning" class="buttons">
    <button v-if="canStream" type="button" class="bp-btn" @click="open">
      <i class="pi pi-video" />Livestream starten
    </button>
    <button v-if="canRecord" type="button" class="bp-btn" @click="open">
      <span class="dot" />Spiel aufnehmen
    </button>
  </div>

  <section v-else-if="isOpen" class="bp-card LiveCamera">
    <div class="video">
      <video
        ref="video"
        autoplay
        playsinline
        muted
        @loadedmetadata="updateSize"
        @resize="updateSize"
      />
      <div v-if="!stream" class="video-message">
        <template v-if="camera.cameraMessage.value">
          <span>{{ camera.cameraMessage.value }}</span>
          <button
            v-if="!isBusy"
            type="button"
            class="bp-btn"
            @click="camera.openCamera()"
          >
            Nochmal versuchen
          </button>
        </template>
        <i v-else class="pi pi-spin pi-spinner" />
      </div>
      <div class="badges">
        <span v-if="isLive" class="badge"
          ><i class="pi pi-eye" />{{ viewers }} von {{ MAX_VIEWERS }}</span
        >
        <span v-if="state === 'recording'" class="badge"
          ><span class="dot" />{{ elapsed }} · {{ formatFileSize(bytes) }}</span
        >
      </div>
      <button
        v-if="!isActive"
        type="button"
        class="close"
        aria-label="Kamera schließen"
        @click="close"
      >
        <i class="pi pi-times" />
      </button>
    </div>

    <p v-if="status" aria-live="polite">{{ status }}</p>
    <p v-for="warning in warnings" :key="warning" class="bp-notice">
      {{ warning }}
    </p>

    <div v-if="game" class="sides">
      <label class="bp-field">
        <span class="bp-label">Links im Bild</span>
        <select v-model="leftTeam" class="bp-input">
          <option :value="null" disabled>Bitte wählen</option>
          <option v-for="(name, side) in names" :key="side" :value="side">
            {{ name }}
          </option>
        </select>
      </label>
      <label class="bp-field">
        <span class="bp-label">Rechts im Bild</span>
        <select v-model="rightTeam" class="bp-input">
          <option :value="null" disabled>Bitte wählen</option>
          <option v-for="(name, side) in names" :key="side" :value="side">
            {{ name }}
          </option>
        </select>
      </label>
    </div>

    <div class="buttons">
      <template v-if="canStream">
        <button
          v-if="isLive"
          type="button"
          class="bp-btn bp-btn--danger"
          @click="broadcast.stop()"
        >
          <i class="pi pi-video" />Livestream beenden
        </button>
        <button
          v-else
          type="button"
          class="bp-btn bp-btn--primary"
          :disabled="!canStart || broadcastState !== 'off'"
          @click="startStream"
        >
          <i class="pi pi-video" />{{
            broadcastState === "starting" ? "Startet …" : "Livestream starten"
          }}
        </button>
      </template>
      <template v-if="canRecord">
        <button
          v-if="isBusy"
          type="button"
          class="bp-btn bp-btn--danger"
          :disabled="state !== 'recording'"
          @click="camera.stop()"
        >
          <span class="dot" />{{
            state === "saving" ? "Wird gespeichert …" : "Aufnahme beenden"
          }}
        </button>
        <button
          v-else
          type="button"
          class="bp-btn bp-btn--primary"
          :disabled="!canStart"
          @click="start"
        >
          <span class="dot" />Aufnahme starten
        </button>
      </template>
    </div>
    <button
      v-if="isLive && hasAudio"
      type="button"
      class="bp-btn"
      :aria-pressed="muted"
      @click="broadcast.setMuted(!muted)"
    >
      {{ muted ? "Ton wieder an" : "Ton stummschalten" }}
    </button>
    <p v-if="!isActive">
      Alle im Bild sollten einverstanden sein.
      <template v-if="canStream"
        >Den Livestream sehen und hören alle auf der Webseite, dein Name steht
        dabei. Aus den besten Szenen entsteht danach ein Highlight-Video.
      </template>
      <template v-if="canRecord"
        >Die Aufnahme ist ohne Ton und bleibt auf diesem Handy.</template
      >
    </p>
  </section>
</template>

<style scoped>
.LiveCamera {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
}
p {
  margin: 0;
}
.highlights + * {
  margin-top: 12px;
}
p:not(.bp-notice) {
  color: var(--bp-text-muted);
  font-size: 14px;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.buttons .bp-btn {
  flex: 1 1 0;
  padding-inline: 8px;
  white-space: nowrap;
}
.sides {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.video {
  position: relative;
  display: flex;
  justify-content: center;
  min-height: 200px;
  overflow: hidden;
  border-radius: 12px;
  background: black;
}
video {
  width: 100%;
  max-height: 70vh;
  object-fit: contain;
}
.video-message {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px 48px;
  color: white;
  text-align: center;
}
.badges {
  position: absolute;
  top: 10px;
  left: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.65);
  color: white;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: currentColor;
}
.badge .dot {
  background: #e5484d;
}
.close {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  color: white;
  cursor: pointer;
}
</style>
