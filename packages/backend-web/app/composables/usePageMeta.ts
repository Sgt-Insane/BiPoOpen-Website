const SITE_NAME = 'Weck BiPo Open';

// Titel im Browser und Vorschau beim Teilen. Der Server schreibt beides ins HTML, WhatsApp und Co. lesen kein JavaScript
export const usePageMeta = (title: MaybeRefOrGetter<string>, description: MaybeRefOrGetter<string>) => {
    const { origin } = useRequestURL();
    const route = useRoute();
    const fullTitle = () => (toValue(title) === SITE_NAME ? SITE_NAME : `${toValue(title)} · ${SITE_NAME}`);
    useSeoMeta({
        title: fullTitle,
        description: () => toValue(description),
        ogTitle: fullTitle,
        ogDescription: () => toValue(description),
        ogSiteName: SITE_NAME,
        ogType: 'website',
        ogLocale: 'de_DE',
        ogUrl: () => origin + route.path,
        ogImage: `${origin}/metaImage.jpg`,
        twitterCard: 'summary_large_image',
    });
};
