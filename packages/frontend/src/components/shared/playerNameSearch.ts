// Gemeinsame Rangfolge fuer alle Spielersuchen (Kopfzeile, Spiel eintragen, Vergleich):
// 1. ein Wort im Namen beginnt mit der Eingabe ("Ma" -> "Matthias Weck", "We" -> "Matthias Weck")
// 2. kommt irgendwo vor ("ma" -> "Thomas")
// Innerhalb jeder Gruppe: auf diesem Handy zuletzt eingetragen zuerst (nur beim Eintragen, siehe recentPlayers.ts),
// dann wer mehr Spiele hat, dann alphabetisch.
// Vor- und Nachname zaehlen gleich, sonst stuende bei "Weck" ein Profil, das nur "Weck" heisst
// (1 Spiel), vor den aktiven Wecks.

export const normalizePlayerSearch = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

const matchRank = (name: string, search: string) =>
    name.split(' ').some(word => word.startsWith(search)) ? 0 : 1;

export const rankPlayerNames = (names: string[], query: string, matchCounts: Record<string, number> = {}, recentNames: string[] = []) => {
    const search = normalizePlayerSearch(query);
    const recentRanks = new Map(recentNames.map((name, index) => [normalizePlayerSearch(name), index]));
    const recentRank = (name: string) => recentRanks.get(normalizePlayerSearch(name)) ?? recentRanks.size;
    return names
        .filter(name => normalizePlayerSearch(name).includes(search))
        .map(name => ({ name, rank: search ? matchRank(normalizePlayerSearch(name), search) : 0 }))
        .sort((first, second) =>
            first.rank - second.rank ||
            recentRank(first.name) - recentRank(second.name) ||
            (matchCounts[second.name] ?? 0) - (matchCounts[first.name] ?? 0) ||
            first.name.localeCompare(second.name, 'de', { sensitivity: 'base' }))
        .map(entry => entry.name);
};
