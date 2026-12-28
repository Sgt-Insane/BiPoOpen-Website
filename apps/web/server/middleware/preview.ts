// usePageMeta laeuft im Vue-Teil des Servers und erreicht die Liste der Bilder nur hierueber
export default defineEventHandler((event) => {
  event.context.addPreview = addPreview;
});
