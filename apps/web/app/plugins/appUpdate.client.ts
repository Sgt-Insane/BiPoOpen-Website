// Service Worker anmelden (public/sw.js) und neue Versionen der Seite bemerken.
// Eine installierte App wird meist nur aus dem Hintergrund geholt und nie neu geladen, deshalb wird dann nachgesehen
const MIN_GAP_MS = 60 * 1000;

export default defineNuxtPlugin((nuxtApp) => {
  // Beim Entwickeln wuerde der Speicher nur stoeren
  if (import.meta.dev || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});

  const { buildId } = useRuntimeConfig().app;
  const isOccupied = () =>
    isRecording() || !!document.querySelector(".p-drawer, .p-dialog");
  const router = useRouter();
  let isOutdated = false;
  let isOpeningPush = false;
  let lastCheck = Date.now();

  const compareVersion = async () => {
    const latest = await $fetch<{ id: string }>("/_nuxt/builds/latest.json", {
      cache: "no-store",
      timeout: 3000,
    }).catch(() => null);
    if (latest && latest.id !== buildId) isOutdated = true;
  };
  const check = async () => {
    if (
      document.visibilityState !== "visible" ||
      !navigator.onLine ||
      Date.now() - lastCheck < MIN_GAP_MS
    )
      return;
    lastCheck = Date.now();
    await compareVersion();
    // Nicht mitten im Eintragen oder Filmen: dann erst beim naechsten Seitenwechsel.
    // Und nicht nach einem Tipp auf eine Nachricht, sonst bliebe man auf der alten Seite statt am Ziel
    if (isOutdated && !isOccupied() && !isOpeningPush) location.reload();
  };
  document.addEventListener("visibilitychange", check);
  window.addEventListener("online", check);

  // Tipp auf eine Nachricht bei offener Seite: Der Service Worker schickt das Ziel.
  // Gibt es eine neue Version, laedt das Ziel gleich mit ihr
  const openPush = async (url: string) => {
    isOpeningPush = true;
    if (!isOutdated) await compareVersion();
    const { pathname } = new URL(url, location.origin);
    // Admin und Knecht sind eigene Apps
    if (
      /^\/(admin|Knecht)(\/|$)/.test(pathname) ||
      (isOutdated && pathname === router.currentRoute.value.path)
    )
      return location.assign(url);
    // Laedt bei einer neuen Version ebenfalls neu, siehe beforeEach
    await router.push(url);
    if (!isOutdated) isOpeningPush = false;
  };
  nuxtApp.hook("app:mounted", () =>
    navigator.serviceWorker.addEventListener("message", ({ data, ports }) => {
      if (data?.type !== "push-navigate") return;
      // Ohne Antwort laedt der Service Worker das Ziel selbst
      ports[0]?.postMessage("ok");
      void openPush(data.url);
    }),
  );

  router.beforeEach((to, from) => {
    if (!isOutdated || to.path === from.path) return;
    location.assign(to.fullPath);
    return false;
  });
});
