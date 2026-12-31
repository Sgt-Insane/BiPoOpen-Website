// Wer auf diesem Handy spielt: der Spieler des Kontos. Ohne Konto gibt man in der Lobby einen Namen an, er gilt nur dort
const LOBBY_NAME_KEY = "bipo_lobby_name";
const DEVICE_KEY = "bipo_device_id";
// Bis Dezember 2026 merkte sich das Handy hier einen Namen ohne Anmeldung
const OLD_NAME_KEY = "bipo_profile_name";

// Veraendert nur im Browser
const lobbyName = ref<string | null>(null);
let deviceId = "";

// Ueberlebt den Wechsel zum Knecht und das Neuladen, aber nicht das Schliessen der App
const readLobbyName = () => {
  try {
    return sessionStorage.getItem(LOBBY_NAME_KEY);
  } catch {
    return null;
  }
};
const setLobbyName = (value: string | null) => {
  lobbyName.value = value?.trim().replace(/\s+/g, " ") || null;
  try {
    if (lobbyName.value)
      sessionStorage.setItem(LOBBY_NAME_KEY, lobbyName.value);
    else sessionStorage.removeItem(LOBBY_NAME_KEY);
  } catch {
    /* gilt bis zum Neuladen */
  }
};

export const useProfile = () => {
  const { user } = useViewer();
  onMounted(() => {
    lobbyName.value ??= readLobbyName();
    writeSetting(OLD_NAME_KEY, null);
  });
  const { data: players } = usePlayers();
  const name = computed(
    () =>
      (user.value?.player || user.value?.isPending ? user.value.name : null) ??
      lobbyName.value,
  );
  return {
    name,
    player: computed(
      () =>
        user.value?.player ??
        players.value.find((player) => player.name === name.value),
    ),
    setLobbyName,
    // Unterscheidet die Handys in einer Lobby. Nur im Browser aufrufen
    getDeviceId: () => {
      deviceId ||= readSetting(DEVICE_KEY) || crypto.randomUUID();
      writeSetting(DEVICE_KEY, deviceId);
      return deviceId;
    },
  };
};
