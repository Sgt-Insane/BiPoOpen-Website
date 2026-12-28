// Service Worker anmelden (public/sw.js) und neue Versionen der Seite bemerken.
// Eine installierte App wird meist nur aus dem Hintergrund geholt und nie neu geladen, deshalb wird dann nachgesehen
const MIN_GAP_MS = 60 * 1000;

export default defineNuxtPlugin(() => {
    // Beim Entwickeln wuerde der Speicher nur stoeren
    if (import.meta.dev || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});

    const { buildId } = useRuntimeConfig().app;
    const isOccupied = () => isRecording() || !!document.querySelector('.p-drawer, .p-dialog');
    let isOutdated = false;
    let lastCheck = Date.now();

    const check = async () => {
        if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - lastCheck < MIN_GAP_MS) return;
        lastCheck = Date.now();
        const latest = await $fetch<{ id: string }>('/_nuxt/builds/latest.json', { cache: 'no-store' }).catch(() => null);
        if (!latest || latest.id === buildId) return;
        isOutdated = true;
        // Nicht mitten im Eintragen oder Filmen: dann erst beim naechsten Seitenwechsel
        if (!isOccupied()) location.reload();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);

    useRouter().beforeEach((to, from) => {
        if (!isOutdated || to.path === from.path) return;
        location.assign(to.fullPath);
        return false;
    });
});
