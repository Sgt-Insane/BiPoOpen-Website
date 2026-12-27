// Holt einen Abzug der Live-Daten ueber die oeffentliche API der alten Seite, Aufruf: pull.ts [Zieldatei]
// Push-Anmeldungen gibt diese API nicht heraus: Beim Entwickeln gehen so nie echte Nachrichten raus.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { LegacyCup, LegacyData } from './legacy';
import seasons from './league-seasons.json';

const BACKEND = process.env.LEGACY_BACKEND_URL ?? 'https://bipoopen-backend.vercel.app';
const target = resolve(process.argv[2] ?? 'live/live.json');

const get = async (path: string, optional = false) => {
    const response = await fetch(`${BACKEND}${path}`, { signal: AbortSignal.timeout(30_000) });
    if (optional && response.status === 404) return null;
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
};

const [tournaments, openGames, leagueGames, shots, cups] = await Promise.all([
    get('/tournaments/get'),
    get('/openGames/get'),
    get('/leagueGames/get'),
    get('/shots/get'),
    Promise.all(seasons.map(season => get(`/leagueCups/get/${season.slug}`, true))),
]);

const data: LegacyData = {
    tournaments: tournaments.tournaments,
    openGames: openGames.openGames,
    leagueGames: leagueGames.leagueGames,
    shots: shots.shots,
    leagueCups: cups.filter(Boolean).map((cup: { leagueCup: LegacyCup }) => cup.leagueCup),
};

mkdirSync(dirname(target), { recursive: true });
// Erst fertig schreiben, dann austauschen: Ein Abbruch hinterlaesst keine halbe Datei
writeFileSync(`${target}.tmp`, JSON.stringify(data));
renameSync(`${target}.tmp`, target);
console.log(`Live-Daten geholt: ${data.tournaments.length} Turniere, ${data.openGames.length} offene Spiele, ${data.leagueGames.length} Liga- und Pokalspiele`);
