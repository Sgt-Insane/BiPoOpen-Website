// Service Worker der installierten App. Liegt absichtlich unter derselben Adresse wie der alte (vite-plugin-pwa):
// So ersetzt er ihn auf den Handys von selbst, raeumt dessen Speicher weg, und die alte Seite laedt sich neu.
// Alles kommt zuerst aus dem Netz. Der Speicher hilft nur ohne Verbindung, damit niemand alte Ergebnisse sieht.

const CACHES = {
  offline: { name: "bipo-offline-v1", max: 5 },
  pages: { name: "bipo-pages-v1", max: 40 },
  api: { name: "bipo-api-v1", max: 150 },
  assets: { name: "bipo-assets-v1", max: 400 },
  images: { name: "bipo-images-v1", max: 300 },
};
const OFFLINE_PAGE = "/offline.html";
// Haengt das Netz so lange, hilft ein gespeicherter Stand mehr als weiteres Warten
const TIMEOUT_MS = 10_000;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHES.offline.name)
      .then((cache) =>
        cache.addAll([
          new Request(OFFLINE_PAGE, { cache: "reload" }),
          "/pwa-icon-192.png",
        ]),
      ),
  );
});

self.addEventListener("activate", (event) => {
  const known = Object.values(CACHES).map(({ name }) => name);
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (!known.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// ─── Benachrichtigungen (Inhalt: PushMessage in packages/shared/src/push.ts) ───

// Zahl auf dem App-Symbol: angezeigte, noch nicht weggetippte Nachrichten
const updateBadge = async () => {
  if (!self.navigator.setAppBadge) return;
  const { length } = await self.registration.getNotifications();
  await (length
    ? self.navigator.setAppBadge(length)
    : self.navigator.clearAppBadge());
};

// Neuere Nachrichten zum selben Spiel ersetzen aeltere (gleiche tag). Apple macht das nicht von selbst: dort vorher schliessen
const IS_APPLE =
  /iPhone|iPad|Macintosh/.test(self.navigator.userAgent) &&
  !/Chrome|Firefox/.test(self.navigator.userAgent);
const closeOld = async (tag) => {
  try {
    for (const notification of await self.registration.getNotifications())
      if (notification.tag === tag) notification.close();
  } catch {
    /* dann bleibt die alte stehen */
  }
};

self.addEventListener("push", (event) => {
  const read = () => {
    try {
      return event.data?.json() ?? {};
    } catch {
      return { body: event.data.text() };
    }
  };
  const {
    title = "Weck BiPo Open",
    body = "",
    url = "/",
    image,
    tag,
    actions = [],
  } = read();
  event.waitUntil(
    (async () => {
      if (tag && IS_APPLE) await closeOld(tag);
      await self.registration.showNotification(title, {
        body,
        image,
        tag,
        icon: "/pwa-icon-192.png",
        badge: "/push-badge.png", // Statusleiste auf Android, dort zaehlt nur die Form
        renotify: !!tag,
        actions: actions
          .slice(0, 2)
          .map(({ action, title }) => ({ action, title })),
        data: {
          url,
          actionUrls: Object.fromEntries(
            actions.map(({ action, url }) => [action, url]),
          ),
        },
      });
      await updateBadge();
    })(),
  );
});

// Fragt die offene Seite, ob sie selbst wechselt. Startet sie gerade erst oder wurde sie schlafen gelegt, antwortet sie nicht
const ACK_MS = 1000;
const askToNavigate = (client, url) =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve(true);
    setTimeout(resolve, ACK_MS, false);
    client.postMessage({ type: "push-navigate", url }, [port2]);
  });

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url = "/", actionUrls = {} } = event.notification.data ?? {};
  const target = actionUrls[event.action] ?? url;
  event.waitUntil(
    (async () => {
      await updateBadge();
      // Offene Webseite: dort wechseln, ohne neu zu laden (plugins/appUpdate.client.ts). Admin und Knecht bleiben ungestoert
      const findOpen = async () =>
        (await self.clients.matchAll({ type: "window" })).find(
          (client) => !FOREIGN.test(new URL(client.url).pathname),
        );
      const open = await findOpen();
      if (!open) return self.clients.openWindow(target);
      // Zuerst nach vorne holen: Das geht nur direkt nach dem Tipp, und eine schlafende Seite wacht dadurch auf
      const client = await open.focus().catch(() => open);
      if (await askToNavigate(client, target)) return;
      // Sonst bliebe man auf der Seite, die gerade offen war (meist die Startseite)
      // Hat sie sich inzwischen fuer eine neue Version neu geladen, gilt sie als neues Fenster
      await ((await findOpen()) ?? client)
        .navigate(target)
        .catch(() => self.clients.openWindow(target));
    })(),
  );
});

self.addEventListener("notificationclose", (event) =>
  event.waitUntil(updateBadge()),
);

// ─── Speicher ───

const save = async ({ name, max }, request, response) => {
  const cache = await caches.open(name);
  // Neu eintragen, damit die aeltesten vorne stehen
  await cache.delete(request);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(
    keys
      .slice(0, Math.max(0, keys.length - max))
      .map((key) => cache.delete(key)),
  );
};
const find = async ({ name }, request) =>
  (await caches.open(name)).match(request);
const isCacheable = (response) =>
  response.ok && response.type === "basic" && !response.redirected;

// key: Adresse, unter der gespeichert wird
const networkFirst = async (event, cache, fallback, key = event.request) => {
  const network = fetch(event.request).then((response) => {
    if (isCacheable(response))
      event.waitUntil(save(cache, key, response.clone()).catch(() => {}));
    return response;
  });
  // Laeuft auch dann weiter, wenn schon der gespeicherte Stand gezeigt wird
  event.waitUntil(network.catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS)).then(
    () => find(cache, key),
  );
  try {
    return (await Promise.race([network, slow])) ?? (await network);
  } catch (error) {
    const stored = (await find(cache, key)) ?? (await fallback?.());
    if (stored) return stored;
    throw error;
  }
};

// Fuer Dateien, deren Inhalt sich unter derselben Adresse nie aendert
const cacheFirst = async (event, cache) => {
  const { request } = event;
  const stored = await find(cache, request);
  if (stored) return stored;
  const response = await fetch(request);
  if (isCacheable(response))
    event.waitUntil(save(cache, request, response.clone()).catch(() => {}));
  return response;
};

const FOREIGN = /^\/(admin|Knecht)(\/|$)/;
const ADMIN = /^\/admin(\/|$)/;
// Der Knecht laeuft auch ohne Netz: Seine Seite ist immer dieselbe, egal was hinter dem Fragezeichen steht
const KNECHT_PAGE = "/Knecht/";
// Was vom Konto abhaengt oder nur gerade jetzt stimmt, wird nie gespeichert
const isPrivate = ({ pathname, searchParams }) =>
  /^\/api\/(auth|health|live|lobbies|manage|push)(\/|$)/.test(pathname) ||
  // Videos sind zu gross, und das iPhone holt sie in Teilen
  /^\/api\/games\/[^/]+\/video(\/|$)/.test(pathname) ||
  searchParams.has("deleted");

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    ADMIN.test(url.pathname)
  )
    return;
  // Anfragen aus dem Admin gehen am Speicher vorbei
  if (request.referrer && ADMIN.test(new URL(request.referrer).pathname))
    return;

  if (request.mode === "navigate" && url.pathname === KNECHT_PAGE)
    event.respondWith(
      networkFirst(
        event,
        CACHES.pages,
        () => find(CACHES.offline, OFFLINE_PAGE),
        KNECHT_PAGE,
      ),
    );
  else if (request.mode === "navigate")
    event.respondWith(
      networkFirst(event, CACHES.pages, () =>
        find(CACHES.offline, OFFLINE_PAGE),
      ),
    );
  else if (url.pathname.startsWith("/api/media/"))
    event.respondWith(cacheFirst(event, CACHES.images));
  else if (url.pathname.startsWith("/api/")) {
    if (!isPrivate(url)) event.respondWith(networkFirst(event, CACHES.api));
  } else if (/^(\/Knecht)?\/_nuxt\/(?!builds\/)/.test(url.pathname))
    event.respondWith(cacheFirst(event, CACHES.assets));
  else if (
    /\.(png|jpe?g|webp|svg|webmanifest)$/.test(url.pathname) &&
    !url.pathname.startsWith("/vorschau/")
  )
    event.respondWith(networkFirst(event, CACHES.images));
});
