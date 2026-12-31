import { fileURLToPath } from "node:url";

// Zwei erfundene Live-Spiele auf der Startseite, nur auf dem eigenen Rechner: im Dev-Server und im lokalen Stack
// (build-local.mjs setzt LIVE_MOCK). Die Images fuer Staging und Prod enthalten sie nie
const liveMock = {
  plugins: [fileURLToPath(new URL("./dev/liveMock.ts", import.meta.url))],
};

export default defineNuxtConfig({
  extends: ["@bipo/ui"],
  css: ["web", "winter"].map((name) =>
    fileURLToPath(new URL(`./app/assets/${name}.css`, import.meta.url)),
  ),
  $development: liveMock,
  $production: process.env.LIVE_MOCK ? liveMock : {},
  // Fuer die Vorschaubilder (server/utils/previewImage.ts)
  nitro: { experimental: { wasm: true } },
  app: {
    head: {
      link: [
        { rel: "icon", href: "/favicon.png" },
        { rel: "apple-touch-icon", href: "/pwa-icon-192.png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
      ],
    },
  },
});
