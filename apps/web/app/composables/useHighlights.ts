import type { LiveGame, TeamIndex } from "@bipo/shared";

// Waehrend des Livestreams: nimmt nebenbei auf und laedt die Stuecke mit wichtigen Szenen hoch. Das Video daraus schneidet
// der Server. Geht die Seite zu, nimmt er, was schon da ist

const RETRY_MS = 3000;

type Upload = { gameId: string; piece?: ScenePiece; leftSide: TeamIndex }; // ohne piece: alles da
export const useHighlights = (
  leftSide: Readonly<Ref<TeamIndex | null>>,
  onError: (message: string) => void,
) => {
  const api = useApi();
  const recorder = useSceneRecorder(onError);
  const cameraId = crypto.randomUUID();
  // Nur nach dem Spiel von Bedeutung, vorher laeuft alles unbemerkt
  const status = ref<"idle" | "uploading" | "done">("idle");
  const picker = createPiecePicker();
  const queue: Upload[] = [];
  let isSending = false;
  let isAlive = true;

  const send = ({ gameId, piece, leftSide }: Upload) => {
    const route = api.live({ id: gameId }).pieces;
    if (!piece) return unwrap(route.finish.post());
    const { video, startedAt, endedAt } = piece;
    return unwrap(
      route.post({
        video: new File([video], "szene", { type: video.type }),
        startedAt: toServerTime(startedAt),
        endedAt: toServerTime(endedAt),
        cameraId,
        leftSide: leftSide ? "1" : "0",
      }),
    );
  };
  // Nacheinander, damit fuer den Livestream genug Leitung bleibt
  const sendAll = async () => {
    if (isSending) return;
    isSending = true;
    while (isAlive && queue.length) {
      const [upload] = queue;
      try {
        await send(upload!);
        if (!upload!.piece) status.value = "done";
      } catch (error) {
        // Kein Netz: gleich nochmal. Lehnt der Server ab, hilft Wiederholen nicht
        const code = error instanceof ApiRequestError ? error.status : 0;
        if (!(code >= 400 && code < 500) || code === 429) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
          continue;
        }
        if (!upload!.piece) status.value = "idle";
      }
      queue.shift();
    }
    isSending = false;
  };

  const update = () => {
    if (!isAlive) return;
    // Ohne gemeinsame Uhr ist unklar, welcher Wurf auf welchem Stueck ist
    if (!getServerClock().synced) return;
    for (const piece of recorder.pieces.value)
      for (const gameId of picker.take({
        from: toServerTime(piece.startedAt),
        to: toServerTime(piece.endedAt),
      }))
        queue.push({ gameId, piece, leftSide: leftSide.value ?? 0 });
    const last = recorder.pieces.value.at(-1);
    const until = !recorder.isRunning.value
      ? Infinity
      : last
        ? toServerTime(last.endedAt)
        : 0;
    if (picker.hasOpenGame() && recorder.isRunning.value)
      status.value = "uploading";
    for (const gameId of picker.takeFinished(until)) {
      status.value = "uploading";
      queue.push({ gameId, leftSide: 0 });
    }
    void sendAll();
  };
  watch(recorder.pieces, update);

  onBeforeUnmount(() => {
    isAlive = false;
  });

  return {
    status,
    observe: (game: LiveGame) => {
      picker.observe(game);
      update();
    },
    start: (getTracks: () => MediaStreamTrack[]) => {
      status.value = "idle";
      recorder.start(getTracks);
    },
    stop: () => {
      recorder.stop();
      // Kommt kein Stueck mehr nach, meldet sich sonst niemand
      setTimeout(update, 2000);
    },
  };
};
