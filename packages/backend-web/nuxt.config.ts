import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
    extends: ['@bipo/shared-frontend'],
    css: [fileURLToPath(new URL('./app/assets/web.css', import.meta.url))],
    app: { head: { link: [{ rel: 'icon', href: '/favicon.png' }] } },
});
