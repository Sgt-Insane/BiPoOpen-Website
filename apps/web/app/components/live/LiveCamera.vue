<script setup lang="ts">
import type { TeamIndex } from "@bipo/shared";
import { useToast } from "primevue/usetoast";

// Filmt ein Knecht-Spiel und schreibt mit, was auf den anderen Handys eingetragen wird (Trainingsdaten fuer die automatische
// Wurferkennung). Liest das Live-Spiel nur und belegt dort keinen Platz. Nur im Browser

// Nach dem Spiel noch kurz jubeln, dann nicht aus Versehen weitersenden
const STREAM_AFTER_GAME_MS = 60_000;
const MIN_FRAME_RATE = 50;
const LOW_SPACE_MINUTES = 30;

// Von der Live-Seite kommt das Spiel gleich mit: /Aufnahme?spiel=<id>
const { spiel } = useRoute().query;
const toast = useToast();
const ask = useAsk();
const { games } = useLiveGames();
const reportError = (summary: string) => (detail: string) =>
  toast.add({ severity: "error", summary, detail, life: 8000 });

const isChosen = ref(false);
// Wie die Kamera steht: welches Team links im Bild ist oder "end" vom Tischende. null: noch nicht angegeben
const cameraSide = ref<TeamIndex | "end" | null>(null);
const leftTeam = computed(() =>
  cameraSide.value === "end" ? null : cameraSide.value,
);
const recordings = shallowRef<SavedRecording[]>([]);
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
});
const names = computed(() => game.value?.game.sides.map(getSideName) ?? []);
const isGameOver = computed(
  () =>
    !game.value?.nextId &&
    (game.value?.status === "done" || game.value?.status === "aborted"),
);

// ─── Aufnahme ───
const camera = useCameraRecorder({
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
        camera: {
          label:
            camera.cameras.value.find(({ id }) => id === camera.cameraId.value)
              ?.label ?? "",
          ...camera.controlValues.value,
        },
        leftTeam: leftTeam.value,
        interruptions: camera.interruptions.value,
      }),
      null,
      2,
    ),
  onFinished: async (recording) => {
    void downloadRecording(recording);
    await refresh();
    // Ohne Dateispeicher liegt die Aufnahme nur hier im Arbeitsspeicher
    if (!recordings.value.some(({ name }) => name === recording.name))
      recordings.value = [recording, ...recordings.value];
    toast.add({
      severity: "success",
      summary: "Aufnahme fertig",
      detail:
        "Video und Würfe werden heruntergeladen. Fragt der Browser nach, bitte erlauben.",
      life: 8000,
    });
  },
  onError: reportError("Aufnahme"),
});
const {
  stream,
  settings,
  controls,
  controlValues,
  state,
  bytes,
  interruptions,
} = camera;
watch(leftTeam, () => camera.saveData());
const isBusy = computed(() => state.value !== "idle");
const canStart = computed(
  () => !!stream.value && !!game.value && !isGameOver.value,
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
const broadcast = useStreamBroadcast(leftTeam, reportError("Live-Video"));
const { state: broadcastState, viewers, hasAudio, muted } = broadcast;
const isLive = computed(() => broadcastState.value === "live");
// Dann weder die Kamera wechseln noch die Seite aus Versehen verlassen
const isActive = computed(() => isBusy.value || broadcastState.value !== "off");
const startStream = () => {
  if (canStart.value) void broadcast.start(game.value!.id, stream.value!);
};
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
  [isLive, state],
  ([isSending, current]) => {
    if (current !== "idle") return;
    setRecording(isSending);
    if (isSending) requestWakeLock();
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
  const count = game.value.state.actions.filter(
    ({ type }) => type === "throw",
  ).length;
  return `Verbunden · ${count} ${count === 1 ? "Wurf" : "Würfe"} eingetragen`;
});
// Mehrere Handys: genau nur, wenn dieses Handy und alle eintragenden abgeglichen sind (now: regelmaessig neu pruefen)
const isTimingInexact = computed(
  () =>
    !!now.value &&
    !!game.value &&
    game.value.devices.length > 1 &&
    (!getServerClock().synced ||
      game.value.state.actions.some(({ clock }) => clock !== "server")),
);
const warnings = computed(() => {
  const { width, height, frameRate } = settings.value ?? {
    width: 0,
    height: 0,
    frameRate: MIN_FRAME_RATE,
  };
  return [
    height > width &&
      "Handy quer stellen, sonst passt der Tisch nicht ins Bild.",
    frameRate < MIN_FRAME_RATE &&
      `Die Kamera liefert nur ${frameRate} Bilder/s. Schnelle Bälle können verwischen, sorge für viel Licht.`,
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
    isTimingInexact.value &&
      "Mehrere Handys tragen ein, aber nicht alle Uhren sind mit dem Server abgeglichen. Die Wurfzeiten im Video sind dann nur ungefähr.",
  ].filter((warning) => typeof warning === "string");
});
const elapsed = computed(() =>
  formatGameClock((now.value - (camera.startedAt.value ?? now.value)) / 1000),
);
const formatNumber = (value: number) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: 1 });
const formatSize = (size: number) =>
  size >= 1e9
    ? `${formatNumber(size / 1e9)} GB`
    : `${Math.round(size / 1e6)} MB`;
const formatName = (name: string) => {
  const [, year, month, day, hour, minute] =
    /(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)/.exec(name) ?? [];
  return year ? `${day}.${month}.${year}, ${hour}:${minute} Uhr` : name;
};
const getNumber = (event: Event) =>
  Number((event.target as HTMLInputElement | HTMLSelectElement).value);

const choose = (id: string) => {
  isChosen.value = true;
  void watchGame(id);
  void camera.openCamera();
};
const chooseOther = () => {
  broadcast.stop();
  stopWatching();
  camera.closeCamera();
  cameraSide.value = null;
  isChosen.value = false;
};

// ─── Fertige Aufnahmen ───
const refresh = async () => {
  recordings.value = await listRecordings();
  const free = await getFreeSpace();
  freeMinutes.value =
    free === null
      ? null
      : Math.max(0, Math.floor(free / (VIDEO_BITS_PER_SECOND / 8) / 60));
};
const getFiles = ({ video, data }: SavedRecording) =>
  [video, data].filter((file) => file !== null);
const canShare = (recording: SavedRecording) =>
  !!navigator.canShare?.({ files: getFiles(recording) });
const share = (recording: SavedRecording) =>
  navigator.share({ files: getFiles(recording) }).catch((error: Error) => {
    if (error.name !== "AbortError")
      reportError("Teilen nicht möglich")(
        "Bitte Video und Würfe einzeln speichern.",
      );
  });
const remove = async (recording: SavedRecording) => {
  if (
    !(await ask(
      "Aufnahme löschen?",
      `Video und Würfe vom ${formatName(recording.name)} verschwinden von diesem Handy.`,
      "Löschen",
    ))
  )
    return;
  await deleteRecording(recording).catch(() =>
    reportError("Löschen fehlgeschlagen")("Bitte nochmal versuchen."),
  );
  await refresh();
};

const warnUnload = (event: BeforeUnloadEvent) => {
  if (isActive.value) event.preventDefault();
};
onBeforeRouteLeave(
  () =>
    !isActive.value ||
    ask(
      `${isBusy.value ? "Aufnahme" : "Live-Video"} beenden?`,
      "Beim Verlassen der Seite geht es nicht weiter.",
      "Beenden",
    ),
);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  window.addEventListener("beforeunload", warnUnload);
  timer = setInterval(() => {
    now.value = Date.now();
  }, 500);
  void refresh();
  enableFilming();
  if (typeof spiel === "string" && spiel) choose(spiel);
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
  <div class="LiveCamera">
    <section v-if="!isChosen" class="bp-card">
      <h2 class="bp-section-title">Welches Spiel?</h2>
      <LiveGameCard
        v-for="live in games"
        :key="live.id"
        :live="live"
        is-selectable
        @select="choose(live.id)"
      />
      <p v-if="!games.length">
        Gerade läuft kein Spiel. Starte auf einem anderen Handy eins im BiPo
        Knecht, nach dem Anwurf erscheint es hier.
      </p>
    </section>

    <template v-else>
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
        <span v-if="state === 'recording'" class="badge"
          ><span class="dot" />{{ elapsed }} · {{ formatSize(bytes) }}</span
        >
      </div>

      <section class="bp-card">
        <p aria-live="polite">
          <b v-if="game">{{ names.join(" – ") }}</b> {{ status
          }}<template v-if="settings"
            ><br />{{ settings.width }} × {{ settings.height }} ·
            {{ settings.frameRate }} Bilder/s</template
          >
        </p>
        <p v-for="warning in warnings" :key="warning" class="bp-notice">
          {{ warning }}
        </p>

        <div
          v-if="game"
          class="bp-field"
          role="group"
          aria-labelledby="camera-side"
        >
          <span id="camera-side" class="bp-label"
            >Wer steht links im Bild?</span
          >
          <div class="sides">
            <button
              v-for="(name, side) in names"
              :key="side"
              type="button"
              class="bp-btn"
              :aria-pressed="cameraSide === side"
              @click="cameraSide = side as TeamIndex"
            >
              {{ name }}
            </button>
            <button
              type="button"
              class="bp-btn"
              :aria-pressed="cameraSide === 'end'"
              @click="cameraSide = 'end'"
            >
              Keiner, ich filme vom Tischende
            </button>
          </div>
          <span class="bp-help">{{
            cameraSide === null
              ? "Bitte vor dem Live-Video angeben."
              : "So sehen die Zuschauer das Spielfeld passend zum Video. Du kannst es jederzeit ändern."
          }}</span>
        </div>

        <div class="fields">
          <label v-if="camera.cameras.value.length > 1" class="bp-field">
            <span class="bp-label">Kamera</span>
            <select
              class="bp-input"
              :value="camera.cameraId.value"
              :disabled="isActive"
              @change="
                camera.openCamera(($event.target as HTMLSelectElement).value)
              "
            >
              <option
                v-for="{ id, label } in camera.cameras.value"
                :key="id"
                :value="id"
              >
                {{ label }}
              </option>
            </select>
          </label>
          <template v-if="controls">
            <label v-if="controls.zoom" class="bp-field">
              <span class="bp-label"
                >Zoom {{ formatNumber(controlValues.zoom ?? 1) }}×{{
                  controlValues.zoom === controls.zoom.min
                    ? " (weitester Winkel)"
                    : ""
                }}</span
              >
              <input
                type="range"
                v-bind="controls.zoom"
                :value="controlValues.zoom"
                :disabled="isBusy"
                @input="camera.setControls({ zoom: getNumber($event) })"
              />
            </label>
            <label v-if="controls.exposureTimes.length" class="bp-field">
              <span class="bp-label">Belichtung</span>
              <select
                class="bp-input"
                :value="controlValues.exposureTime ?? 0"
                :disabled="isBusy"
                @change="
                  camera.setControls({
                    exposureTime: getNumber($event) || null,
                  })
                "
              >
                <option :value="0">Automatisch</option>
                <option
                  v-for="time in controls.exposureTimes"
                  :key="time"
                  :value="time"
                >
                  1/{{ Math.round(10000 / time) }} s
                </option>
              </select>
            </label>
            <label
              v-if="controls.iso && controlValues.exposureTime !== null"
              class="bp-field"
            >
              <span class="bp-label"
                >Helligkeit (ISO {{ Math.round(controlValues.iso ?? 0) }})</span
              >
              <input
                type="range"
                v-bind="controls.iso"
                :value="controlValues.iso"
                :disabled="isBusy"
                @input="camera.setControls({ iso: getNumber($event) })"
              />
            </label>
            <label v-if="controls.focusLock" class="bp-field">
              <span class="bp-label">Fokus</span>
              <select
                class="bp-input"
                :value="controlValues.focusLocked ? 1 : 0"
                :disabled="isBusy"
                @change="
                  camera.setControls({ focusLocked: !!getNumber($event) })
                "
              >
                <option :value="0">Automatisch</option>
                <option :value="1">Jetzige Entfernung festhalten</option>
              </select>
            </label>
          </template>
        </div>

        <button
          v-if="!isBusy"
          type="button"
          class="bp-btn bp-btn--primary bp-btn--wide"
          :disabled="!canStart"
          @click="start"
        >
          <span class="dot" />Aufnahme starten
        </button>
        <button
          v-else
          type="button"
          class="bp-btn bp-btn--primary bp-btn--wide"
          :disabled="state !== 'recording'"
          @click="camera.stop()"
        >
          {{ state === "saving" ? "Wird gespeichert …" : "Aufnahme beenden" }}
        </button>

        <button
          v-if="!isLive"
          type="button"
          class="bp-btn bp-btn--wide"
          :disabled="
            !canStart || cameraSide === null || broadcastState !== 'off'
          "
          @click="startStream"
        >
          <i class="pi pi-video" />{{
            broadcastState === "starting" ? "Startet …" : "Live-Video starten"
          }}
        </button>
        <div v-else class="stream">
          <p aria-live="polite">
            <b>Live-Video läuft</b> {{ viewers }} von
            {{ MAX_VIEWERS }} Zuschauern
          </p>
          <div class="actions">
            <button
              type="button"
              class="bp-btn bp-btn--danger"
              @click="broadcast.stop()"
            >
              Live-Video beenden
            </button>
            <button
              v-if="hasAudio"
              type="button"
              class="bp-btn"
              :aria-pressed="muted"
              @click="broadcast.setMuted(!muted)"
            >
              {{ muted ? "Ton wieder an" : "Ton stummschalten" }}
            </button>
          </div>
        </div>
        <button
          v-if="!isActive"
          type="button"
          class="bp-btn bp-btn--wide"
          @click="chooseOther"
        >
          Anderes Spiel wählen
        </button>
        <p v-if="!isBusy">
          Alle im Bild sollten einverstanden sein. Die Aufnahme ist ohne Ton und
          bleibt auf diesem Handy. Das Live-Video ist mit Ton für alle auf der
          Webseite zu sehen. Mit Profil oder Anmeldung steht dein Name dabei.
        </p>
      </section>
    </template>

    <section v-if="recordings.length && !isBusy" class="bp-card">
      <h2 class="bp-section-title">Aufnahmen auf diesem Handy</h2>
      <p>
        Nach der Aufnahme werden beide Dateien heruntergeladen. Fehlt eine, hier
        nochmal speichern. Danach löschen, um Platz zu schaffen.
      </p>
      <div v-for="recording in recordings" :key="recording.name">
        <b>{{ formatName(recording.name) }}</b>
        <div class="actions">
          <button
            v-if="recording.video"
            type="button"
            class="bp-btn bp-btn--small"
            @click="downloadFile(recording.video)"
          >
            Video ({{ formatSize(recording.video.size) }})
          </button>
          <button
            v-if="recording.data"
            type="button"
            class="bp-btn bp-btn--small"
            @click="downloadFile(recording.data)"
          >
            Würfe
          </button>
          <button
            v-if="canShare(recording)"
            type="button"
            class="bp-btn bp-btn--small"
            @click="share(recording)"
          >
            Teilen
          </button>
          <button
            type="button"
            class="bp-btn bp-btn--small"
            @click="remove(recording)"
          >
            Löschen
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.LiveCamera {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.bp-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
}
p,
h2 {
  margin: 0;
}
p:not(.bp-notice) {
  color: var(--bp-text-muted);
  font-size: 14px;
}
b {
  color: var(--bp-text-strong);
}
.video {
  position: relative;
  display: flex;
  justify-content: center;
  min-height: 200px;
  overflow: hidden;
  border-radius: 16px;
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
  padding: 16px;
  color: white;
  text-align: center;
}
.badge {
  position: absolute;
  top: 10px;
  left: 10px;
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
.sides {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sides .bp-btn {
  min-width: 0;
  overflow-wrap: anywhere;
}
.sides .bp-btn:last-child {
  grid-column: 1 / -1;
}
.sides .bp-btn[aria-pressed="true"] {
  background: var(--bp-primary-weak);
  box-shadow: inset 0 0 0 2px var(--main-color);
  color: var(--bp-text-strong);
}
.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}
.fields input[type="range"] {
  width: 100%;
  height: 44px;
  accent-color: var(--main-color);
}
.stream {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}
</style>
