// Fenster, die von ueberall aufgehen (Kopfzeile, Navigation) und einmal im Layout stehen
export const useSheets = () => ({
    isSearchOpen: useState('sheet-search', () => false),
    isTournamentsOpen: useState('sheet-tournaments', () => false),
    isAddGameOpen: useState('sheet-add-game', () => false),
});
