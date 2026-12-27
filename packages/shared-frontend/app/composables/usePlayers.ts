// Alle Spieler fuer Suche und Vorschlaege, einmal geladen und nach Aenderungen neu
export const usePlayers = () => {
    const api = useApi();
    return useAsyncData('players', () => unwrap(api.players.get()), { default: () => [], getCachedData: (key, nuxtApp, { cause }) => (cause === 'initial' ? nuxtApp.payload.data[key] : undefined) });
};
