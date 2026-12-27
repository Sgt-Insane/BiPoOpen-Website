export default defineNuxtConfig({
    extends: ['@bipo/shared-frontend'],
    ssr: false,
    app: {
        baseURL: '/admin/',
        head: { title: 'BiPo Verwaltung', link: [{ rel: 'icon', href: '/admin/favicon.png' }], meta: [{ name: 'robots', content: 'noindex' }] },
    },
});
