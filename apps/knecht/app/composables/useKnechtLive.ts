import {
  LIVE_TOKEN_HEADER,
  type LiveCreate,
  type LiveDeviceBinding,
  type LiveGame,
  type LiveState,
} from "@bipo/shared";

// Gleicht ein laufendes Spiel mit dem Server ab (Zuschauer, mehrere Handys).
//
// - Jede Aenderung geht sofort hoch, auf Grundlage der zuletzt bekannten Version.
// - Eine Anfrage wartet immer beim Server, bis ein anderes Handy etwas eintraegt.
// - Tragen zwei Handys gleichzeitig ein, haengt das spaetere seine Wuerfe hinter die des anderen. Passt das nicht zu den
//   Regeln, gilt der Stand, der zuerst da war, und dieses Handy bekommt einen Hinweis.
// - Eingetragen wird das fertige Spiel nur von einem Handy (claim).

const RETRY_MS = 1500;
// Kurz sammeln: Treffer und Zusatzbecher gehen in einer Anfrage
const PUSH_DELAY_MS = 40;
// So lange ohne Aenderung gilt ein Spiel beim Server als verlassen. Mit dem naechsten Stand ist es wieder da
const STALE_MS = 2 * 60 * 60 * 1000;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export type LiveStatus = "off" | "connecting" | "live" | "offline";
export type LiveInfo = {
  status: LiveStatus;
  binding: LiveBinding | null;
  devices: LiveGame["devices"];
};
export type LiveAction =
  | { type: "start" | "stop" | "leave" }
  | { type: "remove"; deviceId: string }
  | { type: "bind"; binding: LiveDeviceBinding };

type Options = {
  getState: () => LiveState | null;
  applyRemote: (state: LiveState) => boolean; // false: passt nicht zu den Regeln
  onEnded: (live: LiveGame) => void; // ein anderes Handy hat eingetragen oder abgebrochen
  onRematch: (live: LiveGame) => void; // ein anderes Handy hat eingetragen und eine Revanche gestartet
  onBindingChange: () => void;
  onNotice: (text: string) => void;
  onRemoved: () => void; // ein anderes Handy hat dieses getrennt
  onLost: () => void; // Der Server kennt das Spiel nicht mehr
};

const getKey = ({
  startSide,
  startedAt,
  actions,
  cupColors,
  isPaused,
  pausedBy,
  readyDeviceIds,
}: LiveState) =>
  toStableJson([
    startSide,
    startedAt,
    actions,
    cupColors,
    isPaused,
    isPaused ? [pausedBy, [...readyDeviceIds].sort()] : null,
  ]);
const isSame = (a: unknown, b: unknown) => toStableJson(a) === toStableJson(b);
const startsWith = (list: unknown[], start: unknown[]) =>
  start.length <= list.length &&
  start.every((entry, index) => isSame(entry, list[index]));
// Zwei Handys in derselben Millisekunde: Die Zeit ist der Schluessel einer Aktion und muss eindeutig bleiben
const append = (
  remote: LiveState["actions"],
  added: LiveState["actions"],
): LiveState["actions"] => {
  const times = new Set(remote.map(({ time }) => time));
  return [
    ...remote,
    ...added.map((action) => {
      let { time } = action;
      while (times.has(time)) time++;
      times.add(time);
      return { ...action, time };
    }),
  ];
};
const isStatus = (error: unknown, status: number) =>
  error instanceof ApiRequestError && error.status === status;

export const getDeviceName = (
  device: { name: string | null } | null | undefined,
) => device?.name || "Ein Handy";

export const useKnechtLive = (options: Options) => {
  const api = useApi();
  const binding = ref<LiveBinding | null>(null);
  const status = ref<LiveStatus>("off");
  const devices = shallowRef<LiveGame["devices"]>([]);
  const savingDeviceId = ref<string | null>(null);

  let synced: LiveState | null = null; // vom Server bestaetigt
  let isPushing = false;
  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  let run = 0; // eine hoehere Nummer beendet die alte Abfrage
  let isResuming = false; // nach dem Neuladen entscheidet der erste Abruf, wessen Stand gilt

  const route = () => api.live({ id: binding.value!.id });
  const auth = (token = binding.value!.token) => ({
    headers: { [LIVE_TOKEN_HEADER]: token },
  });
  const setBinding = (value: LiveBinding | null) => {
    binding.value = value;
    options.onBindingChange();
  };

  const announce = (
    before: LiveGame["devices"],
    after: LiveGame["devices"],
  ) => {
    if (!before.length) return;
    const others = (list: LiveGame["devices"], known: LiveGame["devices"]) =>
      list.filter(
        ({ id }) =>
          id !== binding.value?.deviceId &&
          !known.some((device) => device.id === id),
      );
    for (const device of others(after, before))
      options.onNotice(`${getDeviceName(device)} ist dazugekommen`);
    for (const device of others(before, after))
      options.onNotice(`${getDeviceName(device)} ist nicht mehr verbunden`);
  };
  const adopt = (live: LiveGame) => {
    synced = live.state;
    announce(devices.value, live.devices);
    devices.value = live.devices;
    savingDeviceId.value = live.savingDeviceId;
    const me = live.devices.find(({ id }) => id === binding.value?.deviceId);
    if (binding.value)
      setBinding({
        ...binding.value,
        version: live.version,
        ...(me && { side: me.side, position: me.position }),
      });
  };

  const stop = () => {
    run++;
    clearTimeout(pushTimer);
    pushTimer = undefined;
    synced = null;
    isResuming = false;
    status.value = "off";
    devices.value = [];
    savingDeviceId.value = null;
    setBinding(null);
  };

  // Zwei Handys gleichzeitig: eigene neue Wuerfe hinter die anderen, sonst gilt der Server
  const resolveConflict = (live: LiveGame) => {
    const local = options.getState();
    const base = synced;
    adopt(live);
    const remote = live.state;
    if (
      local &&
      base &&
      local.startSide === remote.startSide &&
      startsWith(local.actions, base.actions) &&
      startsWith(remote.actions, base.actions)
    ) {
      const pause = local.isPaused === base.isPaused ? remote : local;
      const merged: LiveState = {
        ...remote,
        actions: append(
          remote.actions,
          local.actions.slice(base.actions.length),
        ),
        isPaused: pause.isPaused,
        pausedBy: pause.pausedBy,
        readyDeviceIds: [
          ...new Set([
            ...remote.readyDeviceIds,
            ...(local.isPaused && remote.isPaused ? local.readyDeviceIds : []),
          ]),
        ],
        cupColors: isSame(local.cupColors, base.cupColors)
          ? remote.cupColors
          : local.cupColors,
      };
      if (options.applyRemote(merged)) {
        if (getKey(merged) !== getKey(remote)) schedulePush(0);
        return;
      }
    }
    options.applyRemote(remote);
    if (local && !isSame(local.actions, remote.actions))
      options.onNotice(
        "Ein anderes Handy hat gerade eingetragen. Bitte prüfen, ob dein Wurf noch fehlt",
      );
  };

  const follow = async () => {
    const { token, id } = binding.value!;
    const joined = await unwrap(api.live({ id }).rematch.post({}, auth(token)));
    start(joined);
    options.onRematch(joined.live);
  };
  // Vorbei oder getrennt? Dann ist fuer dieses Handy hier Schluss
  const isEnded = (live: LiveGame) => {
    if (live.status === "done" && live.nextId) {
      run++;
      follow().catch(() => {
        stop();
        options.onEnded(live);
      });
      return true;
    }
    if (live.status === "done" || live.status === "aborted") {
      stop();
      options.onEnded(live);
      return true;
    }
    if (live.devices.some(({ id }) => id === binding.value?.deviceId))
      return false;
    stop();
    options.onRemoved();
    return true;
  };

  const push = async (isForced = false) => {
    const state = options.getState();
    if (
      !binding.value ||
      isResuming ||
      isPushing ||
      !state ||
      (!isForced && synced && getKey(state) === getKey(synced))
    )
      return;
    isPushing = true;
    const current = run;
    try {
      const { isAccepted, live } = await unwrap(
        route().put(
          { version: binding.value.version, state },
          { headers: { ...auth().headers, ...getPushSenderHeaders() } },
        ),
      );
      if (current !== run) return;
      status.value = "live";
      if (isAccepted) adopt(live);
      else if (!isEnded(live))
        (live.status === "saving" ? adopt : resolveConflict)(live);
    } catch (error) {
      // Getrennt oder weggeraeumt: Das klaert die laufende Abfrage
      if (current === run && !isStatus(error, 404)) status.value = "offline";
    } finally {
      isPushing = false;
      // Was waehrenddessen eingetragen wurde
      const latest = options.getState();
      if (
        current === run &&
        status.value === "live" &&
        latest &&
        synced &&
        getKey(latest) !== getKey(synced)
      )
        schedulePush(0);
    }
  };
  const schedulePush = (delay = PUSH_DELAY_MS) => {
    if (!binding.value) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = undefined;
      void push();
    }, delay);
  };

  const handleRemote = async (live: LiveGame) => {
    // Die Antwort auf den eigenen Stand ist schon unterwegs
    if (isPushing || (pushTimer && !isResuming)) return;
    const isStale =
      live.status === "aborted" &&
      serverNow() - live.updatedAt.getTime() > STALE_MS;
    if (isStale) {
      isResuming = false;
      binding.value!.version = live.version;
      return push(true);
    }
    if (isEnded(live)) return;
    const isNewer = live.version !== binding.value!.version;
    // Beim Eintragen neu geladen: Spiel wieder freigeben. Doppelt gespeichert wird es wegen der Kennung nicht
    if (isResuming && live.savingDeviceId === binding.value!.deviceId) {
      isResuming = false;
      adopt(live);
      options.applyRemote(live.state);
      return void setStatus("live").catch(() => {});
    }
    if (isResuming) {
      isResuming = false;
      const hasMissed = isNewer;
      adopt(live);
      // Kein anderes Handy war weiter: Eigenes seit dem letzten Abgleich nachreichen
      return hasMissed ? void options.applyRemote(live.state) : schedulePush(0);
    }
    if (!isNewer) return schedulePush(0);
    const local = options.getState();
    if (local && synced && getKey(local) !== getKey(synced))
      return resolveConflict(live);
    adopt(live);
    options.applyRemote(live.state);
  };

  const watchLive = async () => {
    const current = ++run;
    let isFresh = false; // nicht auf Neues warten, sondern gleich nachsehen
    while (current === run && binding.value) {
      if (isPushing || pushTimer) {
        await sleep(50);
        continue;
      }
      const askedAt = Date.now();
      try {
        const { live } = await unwrap(
          route().get({
            query:
              isResuming || isFresh ? {} : { since: binding.value.version },
          }),
        );
        if (current !== run) return;
        status.value = "live";
        isFresh = false;
        if (live) await handleRemote(live);
        else if (Date.now() - askedAt < 1000)
          isFresh = true; // laeuft beim Server nicht mehr
        // Falls ein Stand verloren ging
        else schedulePush(0);
      } catch (error) {
        if (current !== run) return;
        if (isStatus(error, 404)) {
          stop();
          return options.onLost();
        }
        status.value = "offline";
        await sleep(RETRY_MS);
      }
    }
  };

  const start = ({
    live,
    code,
    token,
    deviceId,
  }: {
    live: LiveGame;
    code: string;
    token: string;
    deviceId: string;
  }) => {
    devices.value = [];
    isResuming = false;
    const me = live.devices.find(({ id }) => id === deviceId);
    setBinding({
      id: live.id,
      code,
      token,
      deviceId,
      version: live.version,
      side: me?.side ?? null,
      position: me?.position ?? null,
    });
    adopt(live);
    status.value = "live";
    void watchLive();
    return live;
  };
  const connect = async (
    request: () => Promise<Parameters<typeof start>[0]>,
  ) => {
    status.value = "connecting";
    try {
      return start(await request());
    } catch (error) {
      status.value = "off";
      throw error;
    }
  };
  // Aendert etwas beim Server. false: Ein anderes Handy war schneller
  const change = async (
    request: Promise<{ isAccepted: boolean; live: LiveGame }>,
  ) => {
    const { isAccepted, live } = await request;
    if (binding.value?.id === live.id) adopt(live);
    return isAccepted;
  };
  const setStatus = (next: LiveGame["status"]) =>
    change(unwrap(route().status.put({ status: next }, auth())));

  onBeforeUnmount(() => {
    run++;
    clearTimeout(pushTimer);
  });

  return {
    binding,
    status,
    devices,
    savingDeviceId,
    schedulePush,
    host: async (input: LiveCreate) => {
      const live = await connect(() =>
        unwrap(api.live.post(input, { headers: getPushSenderHeaders() })),
      );
      // Was seit dem Start passiert ist
      schedulePush(0);
      return live;
    },
    join: (code: string, name: string | null, device: LiveDeviceBinding) =>
      connect(() =>
        unwrap(api.live.join.post({ code, device: { name, binding: device } })),
      ),
    resume: (stored: LiveBinding) => {
      setBinding(stored);
      isResuming = true;
      status.value = "connecting";
      void watchLive();
    },
    bind: (device: LiveDeviceBinding) =>
      change(unwrap(route().device.put(device, auth()))),
    remove: (deviceId: string) =>
      change(unwrap(route().devices({ deviceId }).delete(undefined, auth()))),
    claim: () => setStatus("saving"),
    release: () => setStatus("live"),
    rematch: async () => start(await unwrap(route().rematch.post({}, auth()))),
    // Eingetragen oder abgebrochen: gilt fuer alle Handys
    finish: async (result: "done" | "aborted") => {
      if (!binding.value) return;
      const request = route().status.put(
        { status: result },
        { ...auth(), fetch: { keepalive: true } },
      );
      stop();
      await request;
    },
    // Nur dieses Handy steigt aus
    leave: async () => {
      if (!binding.value) return;
      const request = route()
        .devices({ deviceId: binding.value.deviceId })
        .delete(undefined, { ...auth(), fetch: { keepalive: true } });
      stop();
      await request;
    },
  };
};
