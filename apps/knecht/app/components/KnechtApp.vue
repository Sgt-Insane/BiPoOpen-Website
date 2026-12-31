<script setup lang="ts">
import {
  getLivePath,
  LIVE_TOKEN_HEADER,
  LOBBY_DEVICE_HEADER,
  LOBBY_PATH,
  type LiveDeviceBinding,
  type LiveGame,
  type LiveState,
  type TeamIndex,
  KNECHT_RULES,
} from "@bipo/shared";
import { useToast } from "primevue/usetoast";

// Das laufende Spiel dieses Handys: starten, fortsetzen, beitreten, eintragen. Gestartet wird auf der Webseite ueber
// "Spiel eintragen" oder die Lobby, ohne Spiel geht es dorthin zurueck

const LIVE_KEY = "bipo_knecht_live"; // "off": Zuschauer ausgeschaltet

const toast = useToast();
const api = useApi();
const ask = useAsk();
useServerClock();
const { name, getDeviceId } = useProfile();
const { ensureViewer } = useViewer();
// Der Name des Kontos soll auf den anderen Handys stehen, ohne Netz haelt er aber nichts auf
const VIEWER_WAIT_MS = 3000;
const waitForViewer = () =>
  Promise.race([
    ensureViewer().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, VIEWER_WAIT_MS)),
  ]);

type ActiveGame = StoredKnechtGame & { key: number };
const game = ref<ActiveGame | null>(null);
const table = useTemplateRef<{
  getState: () => LiveState;
  applyRemote: (state: LiveState) => boolean;
}>("table");
const isConnecting = ref(false);
let gameKey = 0;

const persist = () => {
  if (game.value) storeKnechtGame({ ...game.value, live: live.binding.value });
};
const openGame = (stored: Omit<StoredKnechtGame, "live">) => {
  game.value = { ...stored, live: null, key: ++gameKey };
  persist();
};
const openNewGame = (match: KnechtMatch, lobby: string | null = null) =>
  openGame({
    match: { ...match, startedAt: null },
    startSide: null,
    actions: [],
    hasReferee: false,
    isPaused: false,
    lobby,
  });
const openLiveGame = (
  { game: details, state }: LiveGame,
  lobby: string | null = null,
) =>
  openGame({
    match: {
      ...toKnechtMatch(details),
      cupColors: state.cupColors,
      rules: state.rules,
      startedAt: state.startedAt?.getTime() ?? null,
    },
    startSide: state.startSide,
    actions: state.actions,
    isPaused: state.isPaused,
    hasReferee: false,
    lobby,
  });

const goTo = (path: string) => window.location.assign(path);
const endHere = (path = "/") => {
  storeKnechtGame(null);
  game.value = null;
  goTo(path);
};
// Meldung erst lesen lassen, dann zur Webseite
const endWithNotice = (summary: string, path?: string, detail?: string) => {
  storeKnechtGame(null);
  game.value = null;
  toast.add({ severity: "info", summary, detail });
  setTimeout(() => goTo(path ?? "/"), 2500);
};

// ─── Zuschauer und mehrere Handys ───
const live = useKnechtLive({
  getState: () => table.value?.getState() ?? null,
  applyRemote: (state) => table.value?.applyRemote(state) ?? false,
  onBindingChange: persist,
  onNotice: (summary) => toast.add({ severity: "info", summary, life: 3500 }),
  onRemoved: () =>
    endWithNotice(
      "Dieses Handy wurde von einem anderen getrennt",
      "/",
      "Das Spiel läuft dort weiter.",
    ),
  onLost: () => {
    void startLive();
  },
  onRematch: (next) => {
    rememberNewGame(game.value!.match.id);
    openLiveGame(next);
    toast.add({
      severity: "success",
      summary: "Revanche! Das letzte Spiel ist eingetragen",
      life: 3500,
    });
  },
  onEnded: ({ id, status, endedBy }) => {
    const who = endedBy ?? "Ein anderes Handy";
    if (status === "done") {
      rememberNewGame(id);
      return endHere(getLivePath(id));
    }
    // Vor dem ersten Wurf zurueck in die Lobby: Alle gehen mit
    if (game.value?.lobby && !game.value.actions.length)
      return endHere(`${LOBBY_PATH}/${game.value.lobby}`);
    endWithNotice(`${who} hat das Spiel abgebrochen`);
  },
});
const liveInfo = computed<LiveInfo>(() => ({
  status: live.status.value,
  binding: live.binding.value,
  devices: live.devices.value,
}));
const savingText = computed(() => {
  const id = live.savingDeviceId.value;
  return id && id !== live.binding.value?.deviceId
    ? `${getDeviceName(live.devices.value.find((device) => device.id === id))} trägt ein …`
    : undefined;
});

const isLiveEnabled = () => readSetting(LIVE_KEY) !== "off";
let isHosting = false;
const startLive = async () => {
  if (!game.value || live.binding.value || isHosting) return;
  isHosting = true;
  await waitForViewer();
  await nextTick();
  const { match, key } = game.value;
  try {
    const { id } = await live.host({
      stageId: match.stageId,
      matchupId: match.matchupId,
      location: match.location,
      sides: match.sides.map(({ team, players }) => ({
        teamId: team?.id,
        players: players.map((player) => ({ name: player.name })),
      })) as Parameters<typeof live.host>[0]["sides"],
      state: table.value!.getState(),
      device: { name: name.value, binding: { side: null, position: null } },
    });
    // Unter dieser Kennung wird es auch eingetragen, der Link fuer Zuschauer bleibt gueltig
    if (game.value?.key === key) game.value.match.id = id;
    persist();
  } catch {
    toast.add({
      severity: "warn",
      summary: "Zuschauer sind gerade nicht möglich, das Spiel läuft trotzdem",
      life: 3500,
    });
  }
  isHosting = false;
};

const onLiveAction = async (action: LiveAction) => {
  if (action.type === "start") {
    writeSetting(LIVE_KEY, null);
    await startLive();
  } else if (action.type === "stop") {
    writeSetting(LIVE_KEY, "off");
    await live.finish("aborted").catch(() => {});
  } else if (action.type === "leave") {
    // Das Spiel laeuft auf den anderen Handys weiter
    await live.leave().catch(() => {});
    endHere();
  } else if (action.type === "remove") {
    const device = getDeviceName(
      live.devices.value.find(({ id }) => id === action.deviceId),
    );
    if (
      !(await ask(
        `${device} trennen?`,
        "Seine Spieler trägt dann ein anderes Handy mit ein.",
        "Trennen",
      ))
    )
      return;
    await live
      .remove(action.deviceId)
      .catch((error: Error) =>
        toast.add({ severity: "error", summary: error.message, life: 3500 }),
      );
  } else if (action.type === "bind")
    await live
      .bind(action.binding)
      .catch((error: Error) =>
        toast.add({ severity: "error", summary: error.message, life: 3500 }),
      );
};

const onChange = (
  progress: Pick<
    StoredKnechtGame,
    | "startSide"
    | "actions"
    | "hasReferee"
    | "isPaused"
    | "mode"
    | "isSwapped"
    | "clock"
  >,
) => {
  if (!game.value) return;
  Object.assign(game.value, progress);
  persist();
  live.schedulePush();
};

// ─── Weiteres Handy: /Knecht/?join=CODE. Aus der Lobby steht der Platz schon fest ───
const seatChoice = ref<{ code: string; live: LiveGame } | null>(null);
type Seat = LiveDeviceBinding & {
  label: string;
  note?: string;
  isTaken: boolean;
};
const getSeats = (side: TeamIndex) => {
  const {
    game: { sides },
    devices,
  } = seatChoice.value!.live;
  const toSeat = (
    position: number | null,
    label: string,
    note?: string,
  ): Seat => {
    const device = devices.find(
      (entry) => entry.side === side && entry.position === position,
    );
    return {
      side,
      position,
      label,
      note: device ? `Schon dabei: ${getDeviceName(device)}` : note,
      isTaken: !!device,
    };
  };
  const seats = sides[side].players.map(({ player }, position) =>
    toSeat(position, player?.name ?? `Spieler ${position + 1}`),
  );
  // Ein Spieler pro Team: Spieler und Tischende sind dasselbe
  return seats.length === 1
    ? seats
    : [
        ...seats,
        toSeat(
          null,
          "Ganzes Tischende",
          "Alle Spieler dieses Teams auf einem Handy",
        ),
      ];
};

const join = async (
  code: string,
  binding: LiveDeviceBinding,
  lobby: string | null = null,
) => {
  isConnecting.value = true;
  try {
    await dropStoredGame();
    await waitForViewer();
    openLiveGame(await live.join(code, name.value, binding), lobby);
    return true;
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "Beitreten hat nicht geklappt",
      detail: (error as Error).message,
      life: 5000,
    });
    return false;
  } finally {
    isConnecting.value = false;
  }
};
const chooseSeat = async ({ side, position, label }: Seat) => {
  const { code } = seatChoice.value!;
  if (await join(code, { side, position })) {
    seatChoice.value = null;
    toast.add({
      severity: "success",
      summary: `Verbunden, dieses Handy trägt für ${label} ein`,
      life: 3500,
    });
    return;
  }
  // Der Platz ist inzwischen vielleicht vergeben
  seatChoice.value = await peek(code);
  if (!seatChoice.value) resumeOrLeave();
};
const peek = async (code: string) => {
  isConnecting.value = true;
  try {
    return { code, live: await unwrap(api.live.peek.post({ code })) };
  } catch (error) {
    toast.add({
      severity: "error",
      summary: (error as Error).message,
      life: 5000,
    });
    return null;
  } finally {
    isConnecting.value = false;
  }
};
const cancelJoin = () => {
  seatChoice.value = null;
  resumeOrLeave();
};

// ─── Starten und fortsetzen ───
// Mit anderen Handys laeuft das alte Spiel dort weiter, allein wird es abgebrochen
const dropStoredGame = async () => {
  const stored = loadKnechtGame()?.live;
  storeKnechtGame(null);
  if (!stored) return;
  const route = api.live({ id: stored.id });
  const options = { headers: { [LIVE_TOKEN_HEADER]: stored.token } };
  const { live: old } = await unwrap(route.get({ query: {} })).catch(() => ({
    live: null,
  }));
  if (!old || old.status !== "live") return;
  await (old.devices.length > 1
    ? route.devices({ deviceId: stored.deviceId }).delete(undefined, options)
    : route.status.put({ status: "aborted" }, options));
};
const resume = () => {
  const stored = loadKnechtGame();
  if (!stored) return false;
  game.value = { ...stored, key: ++gameKey };
  if (stored.live) live.resume(stored.live);
  else if (isLiveEnabled()) void startLive();
  return true;
};
const resumeOrLeave = () => {
  if (resume()) return;
  // Eine Fehlermeldung soll man noch lesen koennen
  setTimeout(
    () => window.location.replace("/"),
    document.querySelector(".app-toast") ? 3000 : 0,
  );
};
const start = async () => {
  const query = new URLSearchParams(window.location.search);
  // Nach dem Neuladen nicht nochmal beitreten
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname,
  );
  const code = query.get("join");
  const stored = loadKnechtGame();
  const launch = takeKnechtLaunch();
  if (code) {
    if (stored?.live?.code === code) return resumeOrLeave();
    const side = query.get("side");
    const position = query.get("position");
    if (side === "0" || side === "1") {
      if (
        !(await join(
          code,
          {
            side: Number(side) as TeamIndex,
            position: position === null ? null : Number(position),
          },
          query.get("lobby"),
        ))
      )
        resumeOrLeave();
      return;
    }
    if (
      stored &&
      !(await ask(
        "Laufendes Spiel verwerfen?",
        `${getKnechtTitle(stored)} läuft noch auf diesem Handy und wird nicht eingetragen.`,
        "Verwerfen",
      ))
    )
      return resumeOrLeave();
    seatChoice.value = await peek(code);
    if (!seatChoice.value) resumeOrLeave();
    return;
  }
  if (!launch) return resumeOrLeave();
  if (stored) {
    if (
      !(await ask(
        "Laufendes Spiel verwerfen?",
        `${getKnechtTitle(stored)} läuft noch auf diesem Handy und wird nicht eingetragen.`,
        "Verwerfen",
      ))
    )
      return resumeOrLeave();
    await dropStoredGame().catch(() => {});
  }
  openNewGame(launch);
  if (isLiveEnabled()) void startLive();
};

// ─── Verlassen ───
const abort = async () => {
  await live.finish("aborted").catch(() => {});
  endHere();
};
const leave = () => {
  persist();
  goTo("/");
};
// Vor dem Anwurf zurueck in die Lobby, das Live-Spiel beendet der Server
const backToLobby = async () => {
  const code = game.value?.lobby;
  if (!code) return abort();
  try {
    await unwrap(
      api
        .lobbies({ code })
        .reopen.post({}, { headers: { [LOBBY_DEVICE_HEADER]: getDeviceId() } }),
    );
    endHere(`${LOBBY_PATH}/${code}`);
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status !== 404)
      return toast.add({
        severity: "error",
        summary: (error as Error).message,
        life: 4000,
      });
    await live.finish("aborted").catch(() => {});
    endWithNotice("Die Lobby gibt es nicht mehr", LOBBY_PATH);
  }
};

// ─── Eintragen ───
// Mehrere Handys: Nur eines traegt ein. Erst beanspruchen, bei einem Fehler wieder freigeben
const save = async (referee: string | null, isRematch: boolean) => {
  const current = game.value;
  if (!current) return;
  const isShared = !!live.binding.value;
  try {
    if (isShared && !(await live.claim())) {
      toast.add({
        severity: "info",
        summary:
          savingText.value ?? "Ein anderes Handy trägt das Spiel gerade ein",
        life: 3000,
      });
      return;
    }
    await saveKnechtGame(api, current, referee);
    rememberNewGame(current.match.id);
  } catch (error) {
    if (isShared) await live.release().catch(() => {});
    toast.add({
      severity: "error",
      summary: "Spiel nicht gespeichert, bitte nochmal versuchen",
      detail: (error as Error).message,
      life: 6000,
    });
    return;
  }
  if (!isRematch) {
    await live.finish("done").catch(() => {});
    return endHere(getLivePath(current.match.id));
  }
  toast.add({
    severity: "success",
    summary: "Spiel eingetragen. Revanche!",
    life: 3500,
  });
  const next = isShared ? await live.rematch().catch(() => null) : null;
  if (next) return openLiveGame(next);
  if (isShared) await live.finish("done").catch(() => {});
  openNewGame({
    ...current.match,
    id: crypto.randomUUID(),
    rules: KNECHT_RULES,
  });
  if (isLiveEnabled()) void startLive();
};

// Mit "Zurueck" aus dem Zwischenspeicher des Browsers: Der Stand ist alt
const onPageShow = ({ persisted }: PageTransitionEvent) => {
  if (persisted) window.location.reload();
};
onMounted(() => {
  window.addEventListener("pageshow", onPageShow);
  void loadPushSender();
  void waitForViewer();
  // Derselbe wie auf der Webseite. Beim Entwickeln wuerde sein Speicher nur stoeren
  if (!import.meta.dev)
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
  void start();
});
onBeforeUnmount(() => window.removeEventListener("pageshow", onPageShow));
</script>

<template>
  <KnechtTable
    v-if="game"
    ref="table"
    :key="game.key"
    :match="game.match"
    :start-side="game.startSide"
    :actions="game.actions"
    :had-referee="game.hasReferee"
    :initial-mode="game.mode"
    :is-initially-swapped="game.isSwapped"
    :is-initially-paused="game.isPaused"
    :initial-clock="game.clock"
    :is-from-lobby="!!game.lobby"
    :live="liveInfo"
    :saving-text="savingText"
    :save="save"
    @change="onChange"
    @exit="abort"
    @lobby="backToLobby"
    @leave="leave"
    @live="onLiveAction"
  />
  <div v-else-if="isConnecting" class="connecting">
    <i class="pi pi-spin pi-spinner" /> Verbinde mit dem Spiel …
  </div>
  <main v-else-if="seatChoice" class="seats">
    <h1>Wer bist du?</h1>
    <p>
      Dieses Handy trägt deine Würfe ein. Spieler ohne eigenes Handy trägt ein
      Handy ihres Teams mit ein.
    </p>
    <section
      v-for="side in [0, 1] as const"
      :key="side"
      :style="{
        '--seat-color': getTeamColor(toKnechtMatch(seatChoice.live.game), side),
      }"
    >
      <h2>{{ getTeamName(toKnechtMatch(seatChoice.live.game), side) }}</h2>
      <button
        v-for="seat in getSeats(side)"
        :key="seat.label"
        type="button"
        class="seat"
        :disabled="seat.isTaken"
        @click="chooseSeat(seat)"
      >
        <span class="dot" />
        <span class="text"
          ><b>{{ seat.label }}</b
          ><small v-if="seat.note">{{ seat.note }}</small></span
        >
      </button>
    </section>
    <button type="button" class="cancel" @click="cancelJoin">Abbrechen</button>
  </main>
</template>

<style scoped>
.connecting {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 100dvh;
  color: var(--bp-text-muted);
  font-size: 15px;
  font-weight: 600;
}
.seats {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(420px, 100% - 32px);
  margin: 24px auto;
  padding: 20px 16px 12px;
  border-radius: 20px;
  background: var(--bp-surface);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.14);
}
.seats h1 {
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 22px;
}
.seats p {
  margin: -8px 0 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 500;
}
.seats section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.seats h2 {
  margin: 0;
  color: var(--seat-color);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.seat {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 8px 14px;
  border: 2px solid var(--seat-color);
  border-radius: 16px;
  background: color-mix(in srgb, var(--seat-color) 8%, var(--bp-surface));
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 16px;
  text-align: left;
  cursor: pointer;
}
.seat:disabled {
  opacity: 0.5;
  cursor: default;
}
.text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.text small {
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 500;
}
.dot {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--seat-color) 22%, var(--bp-surface));
  box-shadow: inset 0 0 0 4px var(--seat-color);
}
.cancel {
  height: 44px;
  border: none;
  background: none;
  color: var(--bp-text-muted);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
</style>
