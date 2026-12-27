// Holt einen Abzug der Live-Daten ueber die oeffentliche API der alten Seite, Aufruf: pull.ts [Zieldatei]
// Push-Anmeldungen gibt diese API nicht heraus: Beim Entwickeln gehen so nie echte Nachrichten raus.
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LegacyCup, LegacyData } from './legacy';
import seasons from './league-seasons.json';
import { getLeagueLogoRef, LEAGUE_FALLBACK_LOGO, type LeagueTeam, type LegacyImages } from './media';
import { stableId } from './stableId';

const BACKEND = process.env.LEGACY_BACKEND_URL ?? 'https://bipoopen-backend.vercel.app';
const SITE = process.env.LEGACY_SITE_URL ?? 'https://bipoopen.de';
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

const folder = dirname(target);
const mediaFolder = join(folder, 'media');
mkdirSync(mediaFolder, { recursive: true });
// Erst fertig schreiben, dann austauschen: Ein Abbruch hinterlaesst keine halbe Datei
const write = (file: string, content: string | Uint8Array) => {
    writeFileSync(`${file}.tmp`, content);
    renameSync(`${file}.tmp`, file);
};
write(target, JSON.stringify(data));

// ─── Bilder ───

// Der Speicher der Turnierlogos ist oeffentlich, seine Adresse steht im JavaScript der alten Seite
const getLogoStorage = async () => {
    const getText = async (url: string) => (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text();
    const script = (await getText(SITE)).match(/<script[^>]+src="([^"]+\.js)"/)?.[1];
    const storage = script && (await getText(new URL(script, SITE).href)).match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0];
    if (!storage) throw new Error('Adresse der Turnierlogos nicht gefunden');
    return `${storage}/storage/v1/object/public/${encodeURIComponent('BiPo Open Bilder')}`;
};

const images: LegacyImages = { players: {}, logos: {} };
const downloads: { id: string; url: string }[] = [];

for (const { playerName, updatedAt } of await get('/playerImages/list') as { playerName: string; updatedAt: number }[]) {
    const id = images.players[playerName] = stableId('media', 'player', playerName, updatedAt);
    downloads.push({ id, url: `${BACKEND}/playerImages/raw/${encodeURIComponent(playerName)}?v=${updatedAt}` });
}
const logoRefs = [...new Set(data.tournaments.flatMap(({ teams }) => teams.flatMap(({ logo }) => logo || [])))];
if (logoRefs.length) {
    const storage = await getLogoStorage();
    for (const ref of logoRefs) {
        const id = images.logos[ref] = stableId('media', 'logo', ref);
        downloads.push({ id, url: `${storage}/${ref.split('/').map(encodeURIComponent).join('/')}` });
    }
}
const leagueFolder = fileURLToPath(new URL('../../../frontend/src/assets/league/teams', import.meta.url));
for (const file of new Set(seasons.flatMap(({ divisions }) => divisions.flatMap(({ teams }) => (teams as LeagueTeam[]).flatMap(({ logo, winterLogo }) => [logo, winterLogo ?? []].flat()))))) {
    if (file === LEAGUE_FALLBACK_LOGO) continue;
    const id = images.logos[getLeagueLogoRef(file)] = stableId('media', getLeagueLogoRef(file));
    copyFileSync(join(leagueFolder, file), join(mediaFolder, id));
}

// Ein geaendertes Bild hat eine neue id: Was schon da ist, stimmt noch
const missing = downloads.filter(({ id }) => !existsSync(join(mediaFolder, id)));
for (let index = 0; index < missing.length; index += 8)
    await Promise.all(missing.slice(index, index + 8).map(async ({ id, url }) => {
        const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) return console.warn(`Bild nicht geladen (${response.status}): ${url}`);
        write(join(mediaFolder, id), new Uint8Array(await response.arrayBuffer()));
    }));
const used = new Set([...Object.values(images.players), ...Object.values(images.logos)]);
for (const file of readdirSync(mediaFolder)) if (!used.has(file)) rmSync(join(mediaFolder, file));
write(join(folder, 'images.json'), JSON.stringify(images));
console.log(`Bilder: ${used.size}, davon ${missing.length} neu geladen`);
console.log(`Live-Daten geholt: ${data.tournaments.length} Turniere, ${data.openGames.length} offene Spiele, ${data.leagueGames.length} Liga- und Pokalspiele`);
