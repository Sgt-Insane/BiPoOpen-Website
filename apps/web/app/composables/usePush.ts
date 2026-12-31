import {
  DEFAULT_PUSH_PREFERENCES,
  MAX_FOLLOWED_PLAYERS,
  PUSH_GAME_CATEGORIES,
  type Player,
  type PushPreferences,
  type PushSettings,
} from "@bipo/shared";

// Benachrichtigungen auf diesem Geraet: Erlaubnis des Browsers und Einstellungen auf dem Server.
// Angezeigt werden sie von public/sw.js
export type PushStatus =
  | "loading"
  | "active"
  | "inactive" // noch nicht eingeschaltet
  | "needsInstall" // iPhone: nur als App vom Home-Bildschirm
  | "denied" // im Browser blockiert, er fragt nie wieder
  | "unsupported";

// Ein Zustand fuer die ganze Seite, veraendert nur im Browser
const status = ref<PushStatus>("loading");
const settings = ref<PushSettings | null>(null);
let subscription: PushSubscription | null = null;
let isStarted = false;
let linkedUserId: string | null | undefined; // zuletzt gemeldet, je Seitenaufruf einmal

const setSubscription = (value: PushSubscription | null) => {
  subscription = value;
  pushSender.endpoint = value?.endpoint ?? "";
};
const getDevice = (value: PushSubscription) => {
  const { p256dh = "", auth = "" } = value.toJSON().keys ?? {};
  return { endpoint: value.endpoint, keys: { p256dh, auth } };
};

// "ready" wartet ewig, wenn gar kein Service Worker angemeldet ist
const getRegistration = () =>
  Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(
        reject,
        4000,
        new Error("Bitte lade die Seite neu und versuch es noch einmal."),
      ),
    ),
  ]);
const subscribe = async (applicationServerKey: string) => {
  const { pushManager } = await getRegistration();
  const options = { userVisibleOnly: true, applicationServerKey };
  return pushManager.subscribe(options).catch(async (error) => {
    // Eine alte Anmeldung mit anderem Schluessel steht im Weg
    const old = await pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  });
};

// Der Server hat einen neuen Schluessel: Die alte Anmeldung bekaeme nie wieder eine Nachricht.
// Die Erlaubnis gilt weiter, das Geraet meldet sich deshalb ohne Nachfrage neu an
const renew = async (api: ReturnType<typeof useApi>) => {
  const current = subscription?.options.applicationServerKey;
  if (!current || Notification.permission !== "granted") return;
  const { publicKey } = await unwrap(api.push.key.get());
  if (!publicKey || isSamePushKey(current, publicKey)) return;
  try {
    const renewed = await subscribe(publicKey);
    await unwrap(
      api.push.subscription.put({ subscription: getDevice(renewed) }),
    );
    setSubscription(renewed);
  } catch (error) {
    // Ist die alte Anmeldung schon weg, laesst sich alles von Hand wieder einschalten
    const { pushManager } = await getRegistration();
    setSubscription(await pushManager.getSubscription());
    throw error;
  }
};

const start = async (api: ReturnType<typeof useApi>) => {
  if (isStarted) return;
  isStarted = true;

  // Die Zahl auf dem App-Symbol gilt als gelesen, sobald die App offen ist
  const clearBadge = () => {
    if (!document.hidden) void navigator.clearAppBadge?.().catch(() => {});
  };
  clearBadge();
  document.addEventListener("visibilitychange", clearBadge);

  if (!(
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  )) {
    status.value = isIos() && !isInstalled() ? "needsInstall" : "unsupported";
    return;
  }
  if (Notification.permission === "denied") {
    status.value = "denied";
    return;
  }
  try {
    setSubscription(
      await (await getRegistration()).pushManager.getSubscription(),
    );
    // Ohne Netz klappt es beim naechsten Oeffnen
    await renew(api).catch(console.warn);
    status.value =
      subscription && Notification.permission === "granted"
        ? "active"
        : "inactive";
  } catch {
    status.value = "unsupported";
  }
};

export const usePush = () => {
  const api = useApi();
  const { run } = useAction();
  const router = useRouter();
  const { viewer } = useViewer();
  onMounted(() => {
    // Tipp auf eine Nachricht bei offener Seite: Der Service Worker schickt das Ziel
    if (!isStarted && "serviceWorker" in navigator)
      navigator.serviceWorker.addEventListener("message", ({ data, ports }) => {
        if (data?.type !== "push-navigate" || typeof data.url !== "string")
          return;
        // Ohne Antwort laedt der Service Worker das Ziel selbst
        ports[0]?.postMessage("ok");
        // Admin und Knecht sind eigene Apps
        if (/^\/(admin|Knecht)(\/|$)/.test(data.url))
          window.location.assign(data.url);
        else void router.push(data.url);
      });
    void start(api);
  });
  // Persoenliche Nachrichten (z.B. Anfragen an Admins) kommen auf die Geraete, auf denen man angemeldet ist
  watch(
    [status, viewer],
    async () => {
      if (status.value !== "active" || !viewer.value) return;
      const userId = viewer.value.user?.id ?? null;
      if (linkedUserId === userId) return;
      linkedUserId = userId;
      await unwrap(
        api.push.subscription.put({ subscription: getDevice(subscription!) }),
      ).catch(() => {
        linkedUserId = undefined; // beim naechsten Mal nochmal
      });
    },
    { immediate: import.meta.client },
  );

  // Meldet das Geraet dabei wieder an, falls der Server es vergessen hat
  const save = async (changed?: PushSettings) => {
    const { preferences, followedPlayers } = changed ?? {};
    settings.value = await unwrap(
      api.push.subscription.put({
        subscription: getDevice(subscription!),
        settings: preferences &&
          followedPlayers && {
            preferences,
            followedPlayerIds: followedPlayers.map(({ id }) => id),
          },
      }),
    );
  };
  const load = async () => {
    if (status.value === "active" && !settings.value) await run(() => save());
  };
  // Sofort sichtbar, bei einem Fehler wieder zurueck
  const change = async (changed: Partial<PushSettings>) => {
    const before = settings.value;
    if (!before) return false;
    settings.value = { ...before, ...changed };
    const isSaved = await run(() => save(settings.value!));
    if (!isSaved) settings.value = before;
    return isSaved;
  };

  const preferences = computed(
    () => settings.value?.preferences ?? DEFAULT_PUSH_PREFERENCES,
  );
  const followedPlayers = computed(() => settings.value?.followedPlayers ?? []);
  const isFollowing = ({ id }: Pick<Player, "id">) =>
    followedPlayers.value.some((player) => player.id === id);
  // Folgen bewirkt nur etwas, wo nicht ohnehin alle Spiele kommen
  const usesFollowed = computed(() =>
    PUSH_GAME_CATEGORIES.some(
      (category) => preferences.value[category] === "followed",
    ),
  );
  const onlyFollowed = (current: PushPreferences): PushPreferences => ({
    ...current,
    ...Object.fromEntries(
      PUSH_GAME_CATEGORIES.map((category) => [category, "followed"]),
    ),
  });

  return {
    status,
    settings,
    preferences,
    followedPlayers,
    usesFollowed,
    isFollowing,
    load,
    // Nur aus einem Klick heraus: Sonst fragt der Browser nicht nach der Erlaubnis
    activate: async (player?: Player | null) => {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        status.value = permission === "denied" ? "denied" : "inactive";
        return false;
      }
      const { publicKey } = await unwrap(api.push.key.get());
      if (!publicKey)
        throw new Error("Benachrichtigungen sind gerade nicht möglich");
      setSubscription(await subscribe(publicKey));
      // Kommt vom Knopf "Folgen": dann nur Spiele dieser Person
      await save(
        player
          ? {
              preferences: onlyFollowed(DEFAULT_PUSH_PREFERENCES),
              followedPlayers: [player],
            }
          : undefined,
      );
      status.value = "active";
      return true;
    },
    deactivate: async () => {
      const endpoint = subscription?.endpoint;
      await subscription?.unsubscribe().catch(() => {});
      setSubscription(null);
      settings.value = null;
      status.value = "inactive";
      if (endpoint) await unwrap(api.push.unsubscribe.post({ endpoint }));
    },
    setPreferences: (changed: Partial<PushPreferences>) =>
      change({ preferences: { ...preferences.value, ...changed } }),
    follow: async (player: Player) => {
      if (isFollowing(player)) return true;
      if (followedPlayers.value.length >= MAX_FOLLOWED_PLAYERS)
        return run(() =>
          Promise.reject(
            new Error(
              `Mehr als ${MAX_FOLLOWED_PLAYERS} Spielern kannst du nicht folgen`,
            ),
          ),
        );
      // Alles aus: Folgen schaltet die Spiele wieder ein, aber nur die der eigenen Spieler
      const isOff = PUSH_GAME_CATEGORIES.every(
        (category) => preferences.value[category] === "off",
      );
      return change({
        followedPlayers: [...followedPlayers.value, player],
        ...(isOff && { preferences: onlyFollowed(preferences.value) }),
      });
    },
    unfollow: ({ id }: Player) =>
      change({
        followedPlayers: followedPlayers.value.filter(
          (player) => player.id !== id,
        ),
      }),
    // Ausgeschaltete Bereiche bleiben aus
    followOnly: () =>
      change({
        preferences: Object.fromEntries(
          Object.entries(onlyFollowed(preferences.value)).map(
            ([category, mode]) => [
              category,
              preferences.value[category as keyof PushPreferences] === "off"
                ? "off"
                : mode,
            ],
          ),
        ) as PushPreferences,
      }),
    sendTest: () =>
      unwrap(api.push.test.post({ endpoint: subscription!.endpoint })),
  };
};
