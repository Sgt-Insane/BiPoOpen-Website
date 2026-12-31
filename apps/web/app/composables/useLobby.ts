import {
  LOBBY_DEVICE_HEADER,
  type Lobby,
  type LobbyKind,
  type LocationInput,
} from "@bipo/shared";

const CODE_KEY = "bipo_mp_code";
const RETRY_MS = 2000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Lobby dieses Handys, hoechstens eine. Veraendert nur im Browser
const lobby = shallowRef<Lobby | null>(null);
const storedCode = ref<string | null>(null);
const isOffline = ref(false);
let watchedCode = "";

export const useLobby = () => {
  const api = useApi();
  const { name, setLobbyName, getDeviceId } = useProfile();
  onMounted(() => {
    storedCode.value ??= readSetting(CODE_KEY);
  });

  const getOptions = () => ({
    headers: { [LOBBY_DEVICE_HEADER]: getDeviceId() },
  });
  const store = (code: string | null) => {
    storedCode.value = code;
    writeSetting(CODE_KEY, code);
  };
  // Verlassen oder weggeraeumt
  const forget = () => {
    watchedCode = "";
    lobby.value = null;
    store(null);
  };
  // Antworten koennen sich ueberholen
  const adopt = (next: Lobby) => {
    if (lobby.value?.code !== next.code || next.version >= lobby.value.version)
      lobby.value = next;
  };
  const isGone = (error: unknown) =>
    error instanceof ApiRequestError && error.status === 404;

  // Jede Anfrage wartet beim Server, bis sich etwas aendert
  const watchLobby = async (code: string) => {
    if (watchedCode === code) return;
    watchedCode = code;
    while (watchedCode === code && lobby.value) {
      if (document.hidden) {
        await pause(500);
        continue;
      }
      try {
        const { lobby: next } = await unwrap(
          api
            .lobbies({ code })
            .get({ query: { since: lobby.value.version }, ...getOptions() }),
        );
        if (watchedCode !== code) return;
        isOffline.value = false;
        if (next) adopt(next);
      } catch (error) {
        if (watchedCode !== code) return;
        if (isGone(error)) {
          setLobbyName(null);
          return forget();
        }
        isOffline.value = true;
        await pause(RETRY_MS);
      }
    }
  };
  const enter = (next: Lobby) => {
    adopt(next);
    // Nur zum Weiterleiten: Dieses Handy ist selbst nicht dabei
    if (!next.myId) return;
    // Zurueck in die Lobby in einem neuen Fenster: Der Name steht noch dort
    if (!name.value)
      setLobbyName(
        next.players.find(({ id }) => id === next.myId)?.name ?? null,
      );
    store(next.code);
    void watchLobby(next.code);
  };
  const act = async (
    request: ReturnType<ReturnType<typeof api.lobbies>["swap"]["post"]>,
  ) => adopt(await unwrap(request));
  const route = () => api.lobbies({ code: lobby.value!.code });

  return {
    lobby,
    storedCode,
    isOffline,
    forget,
    create: async () =>
      enter(
        await unwrap(api.lobbies.post({ name: name.value! }, getOptions())),
      ),
    join: async (code: string) =>
      enter(
        await unwrap(
          api.lobbies({ code }).join.post({ name: name.value! }, getOptions()),
        ),
      ),
    // Nach dem Neuladen. false: gibt es nicht mehr oder nicht (mehr) dabei
    resume: async (code: string) => {
      try {
        const { lobby: next } = await unwrap(
          api.lobbies({ code }).get({ query: {}, ...getOptions() }),
        );
        if (next) enter(next);
        return !!next;
      } catch (error) {
        if (!isGone(error)) throw error;
        if (storedCode.value === code) store(null);
        return false;
      }
    },
    bump: async () => {
      const { lobby: next } = await unwrap(
        api.lobbies.bump.post({ name: name.value! }, getOptions()),
      );
      if (next) enter(next);
      return !!next;
    },
    leave: async () => {
      const code = lobby.value!.code;
      forget();
      setLobbyName(null);
      await unwrap(api.lobbies({ code }).leave.post({}, getOptions()));
    },
    // Seite verlassen: Die Lobby bleibt, nur die Abfrage endet
    suspend: () => {
      watchedCode = "";
      lobby.value = null;
    },
    swap: () => act(route().swap.post({}, getOptions())),
    setKind: (kind: LobbyKind) => act(route().kind.put({ kind }, getOptions())),
    setReady: (isReady: boolean, location: LocationInput | null) =>
      act(route().ready.put({ isReady, location }, getOptions())),
    addGuest: (guest: string, side: 0 | 1) =>
      act(route().players.post({ name: guest, side }, getOptions())),
    removePlayer: (playerId: string) =>
      act(route().players({ playerId }).delete(undefined, getOptions())),
  };
};
