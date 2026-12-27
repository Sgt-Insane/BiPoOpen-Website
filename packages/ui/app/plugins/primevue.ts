import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import theme from '../theme';

export default defineNuxtPlugin(({ vueApp }) => {
    vueApp.use(PrimeVue, {
        // Deutsche Texte fuer Suchfelder, Listen und Screenreader-Ansagen (sonst Englisch)
        locale: {
            emptyMessage: 'Keine Einträge',
            emptyFilterMessage: 'Nichts gefunden',
            emptySearchMessage: 'Nichts gefunden',
            emptySelectionMessage: 'Nichts ausgewählt',
            searchMessage: '{0} Treffer',
            selectionMessage: '{0} ausgewählt',
        },
        theme: { preset: theme, options: { darkModeSelector: '.bp-dark' } },
    });
    vueApp.use(ToastService);
    vueApp.use(ConfirmationService);
});
