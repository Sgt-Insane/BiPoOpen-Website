import type { LiveGame } from '@bipo/shared';

const POLL_MS = 8000;
// Startseite und Karte teilen sich eine Abfrage. Veraendert nur im Browser
const games = shallowRef<LiveGame[]>([]);
let users = 0;
let timer: ReturnType<typeof setInterval> | undefined;

export const useLiveGames = () => {
    const api = useApi();
    const load = async () => {
        if (!document.hidden) games.value = await unwrap(api.live.get()).catch(() => games.value);
    };
    onMounted(() => {
        if (users++) return;
        void load();
        timer = setInterval(load, POLL_MS);
    });
    onBeforeUnmount(() => { if (!--users) clearInterval(timer); });
    return { games };
};
