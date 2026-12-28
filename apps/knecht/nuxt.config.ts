export default defineNuxtConfig({
  extends: ["@bipo/ui"],
  // Laeuft komplett im Browser: Spielstand und Einstellungen liegen auf dem Geraet
  ssr: false,
  app: {
    baseURL: "/Knecht/",
    head: {
      title: "BiPo Knecht",
      link: [
        { rel: "icon", href: "/favicon.png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
      ],
    },
  },
});
