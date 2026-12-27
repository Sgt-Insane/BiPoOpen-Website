// Nie mit … kuerzen: zu langer Text wird kleiner (und bricht notfalls um), siehe utils/fitText.ts
export default defineNuxtPlugin(({ vueApp }) => {
    vueApp.directive('fit-text', vFitText);
});
