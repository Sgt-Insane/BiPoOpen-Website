import { LIVE_TOKEN_HEADER, type TeamIndex } from "@bipo/shared";

// Kamera-Handy: sendet das Kamerabild an jeden Zuschauer einzeln. Die Aufnahme hat Vorrang, deshalb kleiner und mit
// weniger Bildern als das gespeicherte Video.

export const MAX_VIEWERS = 5;
const MAX_HEIGHT = 720;
const MAX_FRAMERATE = 30;
const VIDEO_BITRATE = 1_800_000;
const CONNECT_MS = 20000; // so lange darf ein Verbindungsaufbau dauern
const LOST_MS = 8000; // so lange darf eine Verbindung weg sein, dann ist der Platz wieder frei
const RETRY_MS = 2000;

type StreamKey = { gameId: string; token: string };

// leftSide: Team links im Bild, darf sich waehrend des Live-Videos aendern
export const useStreamBroadcast = (
  leftSide: Readonly<Ref<TeamIndex | null>>,
  onError: (message: string) => void,
) => {
  const api = useApi();
  const { name } = useProfile();
  const getRoute = ({ gameId }: Pick<StreamKey, "gameId">) =>
    api.live({ id: gameId }).stream;
  const getOptions = ({ token }: StreamKey) => ({
    headers: { [LIVE_TOKEN_HEADER]: token },
  });
  const answerViewer = (
    target: StreamKey,
    viewerId: string,
    answer: string | null,
  ) =>
    unwrap(
      getRoute(target)
        .viewers({ viewerId })
        .put({ answer }, getOptions(target)),
    );
  const stopStream = (target: StreamKey) =>
    unwrap(getRoute(target).delete(undefined, getOptions(target))).catch(
      () => {},
    );

  const state = ref<"off" | "starting" | "live">("off");
  const viewers = ref(0);
  const hasAudio = ref(false);
  const muted = ref(false);

  let key: StreamKey | null = null;
  let video: MediaStream | null = null;
  let microphone: MediaStream | null = null;
  let run = 0;
  const connections = new Map<string, RTCPeerConnection>();

  // Haelt einen Wert beim Server aktuell, der ihn allen zeigt. Nacheinander, damit am Ende der neueste gilt
  const createReport = <T>(
    value: Readonly<Ref<T>>,
    send: (target: StreamKey, value: T) => Promise<unknown>,
  ) => {
    let reported: T;
    let reportingRun = 0;
    const report = async () => {
      const current = run;
      const target = key;
      if (!target || reportingRun === current) return;
      reportingRun = current;
      while (current === run && reported !== value.value) {
        const next = value.value;
        try {
          await send(target, next);
          if (current === run) reported = next;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        }
      }
      if (reportingRun === current) reportingRun = 0;
    };
    watch(value, report);
    // Nach dem Start: Was der Server schon weiss
    return (known: T) => {
      reported = known;
      void report();
    };
  };
  const startViewerReport = createReport(viewers, (target, viewerCount) =>
    unwrap(getRoute(target).put({ viewerCount }, getOptions(target))),
  );
  const startSideReport = createReport(leftSide, (target, side) =>
    unwrap(getRoute(target).side.put({ leftSide: side }, getOptions(target))),
  );

  const updateViewers = () => {
    viewers.value = [...connections.values()].filter(
      (connection) => connection.connectionState === "connected",
    ).length;
  };

  const drop = (id: string) => {
    connections.get(id)?.close();
    connections.delete(id);
    updateViewers();
  };

  const limitVideo = async (sender: RTCRtpSender) => {
    const parameters = sender.getParameters();
    if (!parameters.encodings?.length) return;
    const height =
      video?.getVideoTracks()[0]?.getSettings().height ?? MAX_HEIGHT;
    Object.assign(parameters.encodings[0]!, {
      maxBitrate: VIDEO_BITRATE,
      maxFramerate: MAX_FRAMERATE,
      scaleResolutionDownBy: Math.max(1, height / MAX_HEIGHT),
    });
    await sender.setParameters(parameters).catch(() => {
      /* aelterer Browser: ohne Begrenzung */
    });
  };

  const connect = async (target: StreamKey, id: string, offer: string) => {
    if (connections.size >= MAX_VIEWERS) {
      await answerViewer(target, id, null);
      return;
    }
    const connection = new RTCPeerConnection(RTC_CONFIG);
    connections.set(id, connection);
    let timer = setTimeout(() => drop(id), CONNECT_MS);
    connection.onconnectionstatechange = () => {
      updateViewers();
      clearTimeout(timer);
      const current = connection.connectionState;
      if (current === "failed" || current === "closed") drop(id);
      else if (current !== "connected")
        timer = setTimeout(
          () => drop(id),
          current === "disconnected" ? LOST_MS : CONNECT_MS,
        );
    };
    try {
      await connection.setRemoteDescription({ type: "offer", sdp: offer });
      const videoSender = connection.addTrack(
        video!.getVideoTracks()[0]!,
        video!,
      );
      const audioTrack = microphone?.getAudioTracks()[0];
      if (audioTrack) connection.addTrack(audioTrack, video!);
      await connection.setLocalDescription(await connection.createAnswer());
      await limitVideo(videoSender);
      await answerViewer(target, id, await getCompleteDescription(connection));
    } catch {
      drop(id);
    }
  };

  const loop = async (target: StreamKey, current: number) => {
    while (current === run) {
      try {
        const { viewers: waiting } = await unwrap(
          getRoute(target).poll.post({}, getOptions(target)),
        );
        if (current !== run) return;
        waiting.forEach((viewer) => {
          connect(target, viewer.id, viewer.offer).catch(() => {});
        });
      } catch (error) {
        if (current !== run) return;
        if (error instanceof ApiRequestError && error.status === 404) {
          onError(
            "Das Live-Video läuft jetzt auf einem anderen Handy oder das Spiel gibt es nicht mehr.",
          );
          stop();
          return;
        }
        // Kein Netz: bestehende Zuschauer sehen weiter, neue kommen danach dazu
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  };

  // false = nicht gestartet (Grund wurde gemeldet)
  const start = async (gameId: string, source: MediaStream) => {
    if (state.value !== "off") return false;
    const current = ++run;
    state.value = "starting";
    video = source;
    muted.value = false;
    try {
      // Ohne Filter: die sind fuer Telefonate und schlucken Jubel und Musik. Kein Mikrofon: dann nur Bild
      const opened = await navigator.mediaDevices
        .getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: true,
          },
        })
        .catch(() => null);
      if (current !== run) {
        opened?.getTracks().forEach((track) => track.stop());
        return false;
      }
      microphone = opened;
      hasAudio.value = !!microphone;
      const startSide = leftSide.value;
      const started = {
        gameId,
        ...(await unwrap(
          getRoute({ gameId }).post(
            {
              hasAudio: hasAudio.value,
              name: name.value,
              leftSide: startSide,
            },
            { headers: getPushSenderHeaders() },
          ),
        )),
      };
      if (current !== run) {
        stopStream(started);
        return false;
      }
      key = started;
      startViewerReport(0);
      startSideReport(startSide);
      state.value = "live";
      loop(started, current);
      if (!hasAudio.value)
        onError(
          "Kein Zugriff auf das Mikrofon, das Live-Video läuft ohne Ton.",
        );
      return true;
    } catch (error) {
      if (current !== run) return false;
      onError((error as Error).message);
      stop();
      return false;
    }
  };

  const stop = () => {
    run++;
    if (key) stopStream(key);
    key = null;
    [...connections.keys()].forEach(drop);
    microphone?.getTracks().forEach((track) => track.stop());
    microphone = null;
    video = null;
    hasAudio.value = false;
    state.value = "off";
  };

  const setMuted = (value: boolean) => {
    muted.value = value;
    microphone?.getAudioTracks().forEach((track) => {
      track.enabled = !value;
    });
  };

  onBeforeUnmount(stop);

  return { state, viewers, hasAudio, muted, start, stop, setMuted };
};
