// Kamera und Aufnahme. 60 Bilder je Sekunde: der Ball fliegt schnell und ist sonst nur ein Strich.
// Ohne Ton: fuer die Auswertung nicht noetig, und niemand will Tischgespraeche in den Daten.

export const VIDEO_BITS_PER_SECOND = 12_000_000; // rund 90 MB je Minute
const CHUNK_MS = 2000; // so viel ginge bei einem Absturz hoechstens verloren
// MP4 zuerst: laesst sich ueberall abspielen und auswerten
const MIME_TYPES = [
  "video/mp4;codecs=avc1.64002A",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=h264",
  "video/webm",
];

const VIDEO_CONSTRAINTS = {
  recording: {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 60 },
  },
  // Mehr verschickt der Livestream nicht, und das Handy bleibt kuehler
  stream: {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
  },
};

export type CameraSettings = {
  width: number;
  height: number;
  frameRate: number;
};

type Options = {
  canRecord: () => boolean; // sonst reicht das kleinere Bild fuer den Livestream
  // Inhalt der JSON-Datei zum jetzigen Stand
  buildData: (endedAt: number | null) => string;
  onFinished: (recording: SavedRecording) => void;
  onError: (message: string) => void;
};

const cameraError = (error: unknown) => {
  const name = (error as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Kein Zugriff auf die Kamera. Bitte erlaube den Kamerazugriff in deinem Browser.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Keine Kamera gefunden.";
  if (name === "NotReadableError")
    return "Die Kamera wird gerade von einer anderen App benutzt.";
  return "Die Kamera konnte nicht gestartet werden.";
};

export const useCameraRecorder = (options: Options) => {
  const stream = shallowRef<MediaStream | null>(null);
  const settings = ref<CameraSettings | null>(null);
  const cameraLabel = ref("");
  const cameraMessage = ref("");
  const state = ref<"idle" | "starting" | "recording" | "saving">("idle");
  const startedAt = ref<number | null>(null);
  const startEventAt = ref<number | null>(null);
  const bytes = ref(0);
  const inMemory = ref(false);
  const interruptions = ref<Interruption[]>([]);
  const file = ref("");
  const mimeType = ref("");

  let recorder: MediaRecorder | null = null;
  let writer: RecordingWriter | null = null;
  let writeQueue: Promise<void> = Promise.resolve();
  let stoppedAt: number | null = null;
  let failed = false;
  let alive = true;
  let cameraRun = 0;

  const closeCamera = () => {
    cameraRun++;
    stream.value?.getTracks().forEach((track) => track.stop());
    stream.value = null;
    settings.value = null;
  };

  const openCamera = async () => {
    if (state.value !== "idle") return;
    closeCamera();
    const run = cameraRun;
    cameraMessage.value = "";
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      cameraMessage.value = "Dieser Browser kann keine Videos aufnehmen.";
      return;
    }
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          ...VIDEO_CONSTRAINTS[options.canRecord() ? "recording" : "stream"],
        },
        audio: false,
      });
      // Inzwischen verlassen oder geschlossen
      if (!alive || run !== cameraRun) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      const track = opened.getVideoTracks()[0]!;
      const current = track.getSettings();
      stream.value = opened;
      settings.value = {
        width: current.width ?? 0,
        height: current.height ?? 0,
        frameRate: Math.round(current.frameRate ?? 0),
      };
      cameraLabel.value = track.label;
      // Anruf oder andere App: die Kamera liefert solange keine Bilder
      track.addEventListener("mute", interrupt);
      track.addEventListener("unmute", resume);
      track.addEventListener("ended", () => {
        if (stream.value !== opened) return;
        cameraMessage.value = "Die Kamera wurde beendet.";
        stop();
      });
    } catch (error) {
      if (run === cameraRun) cameraMessage.value = cameraError(error);
    }
  };

  const interrupt = () => {
    if (state.value !== "recording" || interruptions.value.at(-1)?.to === null)
      return;
    interruptions.value.push({ from: Date.now(), to: null });
    saveData();
  };
  const resume = () => {
    const last = interruptions.value.at(-1);
    if (
      !last ||
      last.to !== null ||
      document.visibilityState !== "visible" ||
      stream.value?.getVideoTracks()[0]?.muted
    )
      return;
    last.to = Date.now();
    saveData();
  };
  const onVisibilityChange = () =>
    document.visibilityState === "visible" ? resume() : interrupt();
  document.addEventListener("visibilitychange", onVisibilityChange);

  // Nacheinander schreiben. Geht etwas schief (Speicher voll), endet die Aufnahme, das Bisherige bleibt.
  const enqueue = (write: () => Promise<void>) => {
    writeQueue = writeQueue.then(async () => {
      if (failed) return;
      try {
        await write();
      } catch {
        failed = true;
        options.onError(
          "Speichern fehlgeschlagen, vermutlich ist der Speicher voll. Die Aufnahme wurde beendet.",
        );
        stop();
      }
    });
  };

  const saveData = (endedAt: number | null = null) => {
    const target = writer;
    if (target && startedAt.value !== null)
      enqueue(() => target.writeData(options.buildData(endedAt)));
  };

  const finish = async () => {
    const endedAt = stoppedAt ?? Date.now();
    state.value = "saving"; // auch wenn der Browser die Aufnahme selbst beendet hat
    const last = interruptions.value.at(-1);
    if (last?.to === null) last.to = endedAt;
    saveData(endedAt);
    await writeQueue;
    try {
      const recording = await writer!.finish();
      options.onFinished(recording);
    } catch {
      options.onError("Die Aufnahme konnte nicht abgeschlossen werden.");
    }
    reset();
  };

  const reset = () => {
    recorder = null;
    writer = null;
    startedAt.value = null;
    state.value = "idle";
    setRecording(false);
    releaseWakeLock();
  };

  const start = async (name: string) => {
    const source = stream.value;
    if (!source || state.value !== "idle") return;
    state.value = "starting";
    setRecording(true);
    failed = false;
    stoppedAt = null;
    startEventAt.value = null;
    bytes.value = 0;
    interruptions.value = [];
    writeQueue = Promise.resolve();
    try {
      const supported = MIME_TYPES.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const created = new MediaRecorder(source, {
        ...(supported && { mimeType: supported }),
        videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      });
      mimeType.value = (created.mimeType || supported || "video/mp4").split(
        ";",
      )[0]!;
      file.value = `${name}.${mimeType.value === "video/webm" ? "webm" : "mp4"}`;
      // Der Browser soll die Aufnahme nicht von sich aus wegraeumen, wenn der Speicher knapp wird
      navigator.storage?.persist?.().catch(() => {});
      const target = await createRecordingWriter(
        name,
        file.value,
        mimeType.value,
      );
      writer = target;
      inMemory.value = target.inMemory;
      if (!alive || stream.value !== source) {
        await target.finish();
        return reset();
      }

      created.ondataavailable = ({ data }) => {
        if (!data.size) return;
        enqueue(async () => {
          await target.append(data);
          bytes.value += data.size;
        });
      };
      created.onstart = () => {
        startEventAt.value = Date.now();
        saveData();
      };
      created.onerror = () =>
        options.onError("Die Aufnahme wurde vom Browser abgebrochen.");
      created.onstop = finish;
      recorder = created;
      // Videozeit 0 ist dieser Aufruf (in Chrome nachgemessen), nicht das Ereignis "start": das kommt erst,
      // wenn der Encoder laeuft, teils Sekunden spaeter
      startedAt.value = Date.now();
      created.start(CHUNK_MS);
      state.value = "recording";
      saveData();
      requestWakeLock();
    } catch {
      options.onError("Die Aufnahme konnte nicht gestartet werden.");
      reset();
    }
  };

  const stop = () => {
    if (!recorder || recorder.state === "inactive") return;
    state.value = "saving";
    stoppedAt = Date.now();
    recorder.stop();
  };

  onBeforeUnmount(() => {
    alive = false;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    stop(); // schreibt die Datei noch fertig
    closeCamera();
  });

  return {
    stream,
    settings,
    cameraLabel,
    cameraMessage,
    state,
    startedAt,
    startEventAt,
    bytes,
    inMemory,
    interruptions,
    file,
    mimeType,
    openCamera,
    closeCamera,
    start,
    stop,
    saveData,
  };
};
