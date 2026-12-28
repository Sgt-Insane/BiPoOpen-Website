const SITE_NAME = "Weck BiPo Open";

// Titel im Browser und Vorschau beim Teilen. Der Server schreibt beides ins HTML, WhatsApp und Co. lesen kein JavaScript.
// preview: Motiv und Inhalt des Bilds, Titel und Text gelten auch dort, wenn sie nicht eigens angegeben sind
export const usePageMeta = (
  title: MaybeRefOrGetter<string>,
  description: MaybeRefOrGetter<string>,
  preview: MaybeRefOrGetter<Partial<Preview>> = {},
) => {
  const { origin } = useRequestURL();
  const route = useRoute();
  const event = useRequestEvent();
  const fullTitle = () =>
    toValue(title) === SITE_NAME
      ? SITE_NAME
      : `${toValue(title)} · ${SITE_NAME}`;
  const getImage = () => {
    const addPreview = event?.context.addPreview as
      ((preview: Preview) => string) | undefined;
    return addPreview
      ? addPreview({
          title: toValue(title),
          text: toValue(description),
          ...toValue(preview),
        })
      : "/metaImage.jpg";
  };
  useSeoMeta({
    title: fullTitle,
    description: () => toValue(description),
    ogTitle: fullTitle,
    ogDescription: () => toValue(description),
    ogSiteName: SITE_NAME,
    ogType: "website",
    ogLocale: "de_DE",
    ogUrl: () => origin + route.path,
    ogImage: () => origin + getImage(),
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
  });
};
