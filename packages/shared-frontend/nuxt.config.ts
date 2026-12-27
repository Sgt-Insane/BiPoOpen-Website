// Gemeinsame Nuxt-Schicht fuer Web, Knecht und Admin: Komponenten, Composables und Einstellungen
export default defineNuxtConfig({
    compatibilityDate: '2026-12-01',
    app: { head: { htmlAttrs: { lang: 'de' } } },
    runtimeConfig: {
        // Beim Server-Rendering spricht Nuxt direkt mit dem API-Container (NUXT_API_URL), der Browser geht ueber den Proxy
        apiUrl: 'http://localhost:8080',
    },
    telemetry: false,
});
