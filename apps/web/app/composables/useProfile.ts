// Wer auf diesem Handy spielt, ohne Konto. Bleibt im Browser, unter denselben Namen wie auf der alten Seite
const NAME_KEY = 'bipo_profile_name';
const DEVICE_KEY = 'bipo_device_id';

// Veraendert nur im Browser
const name = ref<string | null>(null);
let deviceId = '';

export const readSetting = (key: string) => {
    try { return localStorage.getItem(key); } catch { return null; }
};
export const writeSetting = (key: string, value: string | null) => {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch { /* Speicher gesperrt: gilt bis zum Neuladen */ }
};

export const useProfile = () => {
    onMounted(() => { name.value ??= readSetting(NAME_KEY); });
    const { data: players } = usePlayers();
    return {
        name: readonly(name),
        player: computed(() => players.value.find(player => player.name === name.value)),
        setName: (value: string | null) => {
            name.value = value?.trim().replace(/\s+/g, ' ') || null;
            writeSetting(NAME_KEY, name.value);
        },
        // Unterscheidet die Handys in einer Lobby. Nur im Browser aufrufen
        getDeviceId: () => {
            deviceId ||= readSetting(DEVICE_KEY) || crypto.randomUUID();
            writeSetting(DEVICE_KEY, deviceId);
            return deviceId;
        },
    };
};
