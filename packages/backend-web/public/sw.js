// Service Worker der installierten App. Liegt absichtlich unter derselben Adresse wie der alte (vite-plugin-pwa):
// So ersetzt er ihn auf den Handys von selbst, raeumt dessen Speicher weg, und die alte Seite laedt sich neu.
// Alles kommt zuerst aus dem Netz. Der Speicher hilft nur ohne Verbindung, damit niemand alte Ergebnisse sieht.

const CACHES = {
    offline: { name: 'bipo-offline-v1', max: 5 },
    pages: { name: 'bipo-pages-v1', max: 40 },
    api: { name: 'bipo-api-v1', max: 150 },
    assets: { name: 'bipo-assets-v1', max: 400 },
    images: { name: 'bipo-images-v1', max: 300 },
};
const OFFLINE_PAGE = '/offline.html';
// Haengt das Netz so lange, hilft ein gespeicherter Stand mehr als weiteres Warten
const TIMEOUT_MS = 10_000;

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(caches.open(CACHES.offline.name).then(cache => cache.addAll([new Request(OFFLINE_PAGE, { cache: 'reload' }), '/pwa-icon-192.png'])));
});

self.addEventListener('activate', (event) => {
    const known = Object.values(CACHES).map(({ name }) => name);
    event.waitUntil((async () => {
        for (const name of await caches.keys()) if (!known.includes(name)) await caches.delete(name);
        await self.clients.claim();
    })());
});

const save = async ({ name, max }, request, response) => {
    const cache = await caches.open(name);
    // Neu eintragen, damit die aeltesten vorne stehen
    await cache.delete(request);
    await cache.put(request, response);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map(key => cache.delete(key)));
};
const find = async ({ name }, request) => (await caches.open(name)).match(request);
const isCacheable = response => response.ok && response.type === 'basic' && !response.redirected;

const networkFirst = async (event, cache, fallback) => {
    const { request } = event;
    const network = fetch(request).then((response) => {
        if (isCacheable(response)) event.waitUntil(save(cache, request, response.clone()).catch(() => {}));
        return response;
    });
    // Laeuft auch dann weiter, wenn schon der gespeicherte Stand gezeigt wird
    event.waitUntil(network.catch(() => {}));
    const slow = new Promise(resolve => setTimeout(resolve, TIMEOUT_MS)).then(() => find(cache, request));
    try {
        return await Promise.race([network, slow]) ?? await network;
    } catch (error) {
        const stored = await find(cache, request) ?? await fallback?.();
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
    if (isCacheable(response)) event.waitUntil(save(cache, request, response.clone()).catch(() => {}));
    return response;
};

const FOREIGN = /^\/(admin|Knecht)(\/|$)/;
// Was vom Konto abhaengt, wird nie gespeichert
const isPrivate = ({ pathname, searchParams }) => /^\/api\/(auth|manage|health)(\/|$)/.test(pathname) || searchParams.has('deleted');

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || FOREIGN.test(url.pathname)) return;
    // Anfragen aus dem Admin gehen am Speicher vorbei
    if (request.referrer && FOREIGN.test(new URL(request.referrer).pathname)) return;

    if (request.mode === 'navigate') event.respondWith(networkFirst(event, CACHES.pages, () => find(CACHES.offline, OFFLINE_PAGE)));
    else if (url.pathname.startsWith('/api/media/')) event.respondWith(cacheFirst(event, CACHES.images));
    else if (url.pathname.startsWith('/api/')) {
        if (!isPrivate(url)) event.respondWith(networkFirst(event, CACHES.api));
    } else if (url.pathname.startsWith('/_nuxt/') && !url.pathname.startsWith('/_nuxt/builds/')) event.respondWith(cacheFirst(event, CACHES.assets));
    else if (/\.(png|jpe?g|webp|svg|webmanifest)$/.test(url.pathname) && !url.pathname.startsWith('/vorschau/')) event.respondWith(networkFirst(event, CACHES.images));
});
