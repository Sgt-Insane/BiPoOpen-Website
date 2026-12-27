export default defineNuxtConfig({
    extends: ['@bipo/shared-frontend'],
    ssr: false,
    app: { baseURL: '/admin/' },
});
