// Gerade im Knecht eingetragene Spiele, mehrere nach einer Revanche. Die Webseite zeigt danach einmal, was neu erreicht wurde
const KEY = 'bipo_new_games';
export const takeNewGames = (): string[] => {
    try {
        const ids: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
        sessionStorage.removeItem(KEY);
        return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
    } catch {
        return [];
    }
};
export const rememberNewGame = (id: string) => {
    const ids = [...new Set([...takeNewGames(), id])];
    try { sessionStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* dann ohne Hinweis */ }
};
