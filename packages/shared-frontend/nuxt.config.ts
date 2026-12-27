import { fileURLToPath } from 'node:url';

// Farbschema vor dem ersten Rendern setzen, sonst blitzt die helle Seite kurz auf (Logik: composables/useColorScheme.ts)
const COLOR_SCHEME_SCRIPT = `(function(){var s=null;try{s=localStorage.getItem('colorScheme')}catch(e){}var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches,r=document.documentElement;r.classList.toggle('bp-dark',d);r.style.colorScheme=d?'dark':'light'})()`;

// Gemeinsame Nuxt-Schicht fuer Web, Knecht und Admin: Komponenten, Composables und Einstellungen
export default defineNuxtConfig({
    compatibilityDate: '2026-12-01',
    app: {
        head: {
            htmlAttrs: { lang: 'de' },
            meta: [
                { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
                { name: 'theme-color', content: '#ffffff' },
            ],
            script: [{ innerHTML: COLOR_SCHEME_SCRIPT, tagPosition: 'head' }],
        },
    },
    css: ['primeicons/primeicons.css', fileURLToPath(new URL('./app/assets/base.css', import.meta.url))],
    // Sonst gibt es PrimeVue auf dem Server doppelt, und useToast findet den Dienst der anderen Fassung nicht
    build: { transpile: ['primevue', /@prime(vue|uix)/] },
    // Mit pnpm schreibt Nitro sonst einen Pfad zu Zod, den es im Container nicht gibt
    nitro: {
        externals: { inline: ['zod'] },
        // Nur beim Entwickeln: Wer den Dev-Server direkt oeffnet (z.B. localhost:3001), bekommt die API trotzdem
        devProxy: { '/api': { target: 'http://localhost:8080/api', changeOrigin: true } },
    },
    runtimeConfig: {
        // Beim Server-Rendering spricht Nuxt direkt mit dem API-Container (NUXT_API_URL), der Browser geht ueber den Proxy
        apiUrl: 'http://localhost:8080',
    },
    telemetry: false,
});
