// Treffer je Spieler: ganze und halbe Treffer (Bombe 1,5 je Werfer, eigene Becher 0,5)
const MAX_SCORE = 100;

export const isValidScore = (score: unknown) =>
    typeof score === 'number' && score >= 0 && score <= MAX_SCORE && Number.isInteger(score * 2);

const getScores = (game: any): unknown[] =>
    [game?.team1, game?.team2].flatMap(team => Array.isArray(team?.players) ? Array.from(team.players as any[], player => player?.score) : []);

// Sind alle Treffer gueltig? Fehlende prueft das Schema. stored: gespeichertes Spiel beim Bearbeiten,
// dessen Werte bleiben erlaubt (alte Spiele koennen andere Bruchteile haben).
export const hasValidScores = (game: any, stored?: any) => {
    const known = new Set(getScores(stored));
    return getScores(game).every(score => score == null || known.has(score) || isValidScore(score));
};

// Turnier: Ergebnisse stehen je Spiel in result. Schon gespeicherte Werte bleiben erlaubt.
export const hasValidResults = (matches: any[][], stored: any[][] = []) => {
    const getResults = (list: any[][]) => list.flat().flatMap(match =>
        Object.entries(match?.result ?? {}).filter(([key]) => key.endsWith('Score')).map(([, score]) => score));
    const known = new Set(getResults(stored));
    return getResults(matches).every(score => score == null || known.has(score) || isValidScore(score));
};
