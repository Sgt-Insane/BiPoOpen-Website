import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
    extends: ['@bipo/shared-frontend'],
    css: ['web', 'winter'].map(name => fileURLToPath(new URL(`./app/assets/${name}.css`, import.meta.url))),
    // Fuer die Vorschaubilder (server/utils/previewImage.ts)
    nitro: { experimental: { wasm: true } },
    app: {
        head: {
            link: [
                { rel: 'icon', href: '/favicon.png' },
                { rel: 'apple-touch-icon', href: '/pwa-icon-192.png' },
                { rel: 'manifest', href: '/manifest.webmanifest' },
            ],
        },
    },
});
