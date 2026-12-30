import { fileURLToPath } from "node:url";

export default defineNuxtConfig({
  extends: ["@bipo/ui"],
  css: ["web", "winter"].map((name) =>
    fileURLToPath(new URL(`./app/assets/${name}.css`, import.meta.url)),
  ),
  // Zwei erfundene Live-Spiele auf der Startseite, nie im fertigen Build
  $development: {
    plugins: [fileURLToPath(new URL("./dev/liveMock.ts", import.meta.url))],
  },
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
