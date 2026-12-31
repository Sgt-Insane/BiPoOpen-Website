// Nimmt neben dem Livestream fortlaufend kurze Stuecke auf, aus denen spaeter das Highlight-Video entsteht.
// Jedes Stueck hat einen eigenen MediaRecorder und laesst sich allein abspielen. Benachbarte ueberlappen sich, damit an
// den Grenzen nichts fehlt. Behalten wird nur die letzte Minute, im Arbeitsspeicher.

const PIECE_MS = 10_000;
const OVERLAP_MS = 2_000; // der Encoder braucht zum Anlaufen teils ueber eine Sekunde
const MIN_PIECE_MS = 1000;
const KEEP_MS = 60_000;
// So oft darf der Encoder abbrechen, bevor es eine Meldung gibt
const MAX_FAILURES = 3;
// Je Stueck 3 bis 7 MB, mehr als 9,5 nimmt der Server nicht an
const VIDEO_BITRATE = { hd: 2_500_000, fullHd: 4_500_000 };
const AUDIO_BITRATE = 96_000;
// MP4 zuerst: Das kann jeder Browser und der Server am schnellsten
const MIME_TYPES = [
  "video/mp4;codecs=avc1.64002A,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=h264,opus",
  "video/webm",
];

// startedAt, endedAt: Uhrzeit dieses Handys
export type ScenePiece = { startedAt: number; endedAt: number; video: Blob };

export const useSceneRecorder = (onError: (message: string) => void) => {
  const pieces = shallowRef<ScenePiece[]>([]);
  const isRunning = ref(false);

  let run = 0;
  let lastPiece = 0;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopping = new Set<() => void>();

  // Der Livestream ist wichtiger: Geht hier etwas schief, laeuft er einfach weiter
  const countFailure = () => {
    if (++failures !== MAX_FAILURES) return;
    onError(
      "Dieses Handy kann nicht nebenbei aufnehmen, das Highlight-Video wird unvollständig. Der Livestream läuft weiter.",
    );
  };

  const recordPiece = (
    current: number,
    getTracks: () => MediaStreamTrack[],
  ) => {
    if (current !== run) return;
    timer = setTimeout(() => recordPiece(current, getTracks), PIECE_MS);
    const tracks = getTracks().filter(
      ({ readyState }) => readyState === "live",
    );
    const piece = ++lastPiece;
    const camera = tracks.find(({ kind }) => kind === "video");
    if (!camera) return;
    try {
      const { width = 0, height = 0 } = camera.getSettings();
      const mimeType = MIME_TYPES.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(new MediaStream(tracks), {
        ...(mimeType && { mimeType }),
        videoBitsPerSecond:
          Math.min(width, height) > 720
            ? VIDEO_BITRATE.fullHd
            : VIDEO_BITRATE.hd,
        audioBitsPerSecond: AUDIO_BITRATE,
      });
      const chunks: Blob[] = [];
      let endedAt: number | null = null;
      const stopRecorder = () => {
        if (recorder.state === "inactive") return;
        endedAt = Date.now();
        recorder.stop();
      };
      const stopTimer = setTimeout(stopRecorder, PIECE_MS + OVERLAP_MS);
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onstop = () => {
        clearTimeout(stopTimer);
        stopping.delete(stopRecorder);
        const end = endedAt ?? Date.now();
        // Von selbst abgebrochen: gleich weiter, ausser das naechste Stueck laeuft schon oder es klappt gar nicht
        if (endedAt === null && current === run) {
          countFailure();
          if (piece === lastPiece && end - startedAt > MIN_PIECE_MS) {
            clearTimeout(timer);
            recordPiece(current, getTracks);
          }
        }
        if (!chunks.length) return;
        pieces.value = [
          ...pieces.value.filter((piece) => piece.endedAt > end - KEEP_MS),
          {
            startedAt,
            endedAt: end,
            video: new Blob(chunks, {
              type: (recorder.mimeType || mimeType || "video/mp4").split(
                ";",
              )[0],
            }),
          },
        ];
      };
      const startedAt = Date.now();
      recorder.start();
      stopping.add(stopRecorder);
    } catch {
      countFailure();
    }
  };

  // getTracks: Kamera und Mikrofon, fuer jedes Stueck neu gefragt. Beendet werden sie hier nie, sie gehoeren dem Livestream
  const start = (getTracks: () => MediaStreamTrack[]) => {
    if (isRunning.value) return;
    isRunning.value = true;
    failures = 0;
    recordPiece(++run, getTracks);
  };
  // Das angefangene Stueck kommt danach noch in pieces an
  const stop = () => {
    run++;
    clearTimeout(timer);
    stopping.forEach((stopRecorder) => stopRecorder());
    isRunning.value = false;
  };
  onBeforeUnmount(stop);

  return { pieces, isRunning, start, stop };
};
