// Alle Spieler fuer Suche und Vorschlaege, einmal geladen und nach Aenderungen neu
export const usePlayers = () => {
    const api = useApi();
    return useAsyncData('players', () => unwrap(api.players.get()), {
        default: () => [],
        // Erst im Browser: Die Liste wuerde sonst jede vom Server gelieferte Seite aufblaehen
        server: false,
        getCachedData: (key, nuxtApp, { cause }) => (cause === 'initial' ? nuxtApp.payload.data[key] : undefined),
    });
};
