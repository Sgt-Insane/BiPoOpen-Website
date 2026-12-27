import type { GameData } from '@/util/gameDataCache';
import { getAllTimeRecords, getProfileMatchHistory, getProfilePlayerNames, toProfilePlayerName } from '@/components/frontend/playerProfile/PlayerProfileUtilFunctions';
import { buildEloGames, computeElo, getEloPlayerKey, getEloRanking, ELO_START, type EloGames } from '@/components/frontend/worldRanking/eloRating';
import { LEAGUE_SEASONS, getRegularSeasonGameCount, type LeagueDivision } from '@/components/frontend/league/LeagueSeasonsData';
import { filterLeagueGames, getDivisionResult, getSeriesResult } from '@/components/frontend/league/LeagueUtilFunctions';
import { getNackteMeilen } from '@/components/frontend/nackteMeilen/nackteMeilen';
import { getTeamDisplayName, getTournamentPodium } from '@/util/tournamentFunctions';
import { checkIfMatchFinished, checkIfTeam1WonVsTeam2, getMatchScore } from '@/util/tournamentMatchFunctions';
import { getBiPoOpenTournamentFallbackTime } from '@/util/bipoOpenTournamentMeta';
import { getScoringTeam, getTurnCups } from '@/components/frontend/biPoKnecht/knechtStats';
import { WRAPPED_TYPES, getWrappedType, type WrappedCardStat, type WrappedType } from './wrappedTypes';

// Alle Zahlen fuer BiPo Wrapped aus denselben Daten wie Profil, Weltrangliste und Liga (gameDataCache).
// Ein Jahr = Kalenderjahr; Spiele nach Mitternacht (bis 6 Uhr) zaehlen zum Spieleabend davor.

const DAY_MS = 24 * 60 * 60 * 1000;
const NIGHT_SHIFT_MS = 6 * 60 * 60 * 1000;
const MIN_GAMES_FOR_TYPE = 10;
const MIN_GAMES_STRICT = 20;

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTHS_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export const formatNumber = (value: number) => value.toLocaleString('de-DE');
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
// Ein Gegner mit vollem Namen, mehrere mit Vornamen: "Giulia & Simon"
export const firstNames = (names: string[]) => names.length === 1 ? names[0] : names.map(firstName).join(' & ');

const yearRange = (year: number) => ({ start: new Date(year, 0, 1).getTime(), end: new Date(year + 1, 0, 1).getTime() });
const inYear = (time: number, year: number) => {
    const { start, end } = yearRange(year);
    return time >= start && time < end;
};

// Spieleabend: Datum des Abends (Spiele bis 6 Uhr morgens zaehlen zum Vortag)
const nightDate = (time: number) => {
    const date = new Date(time - NIGHT_SHIFT_MS);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};
const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

const teamScore = (team: Team) => team.players.reduce((sum, player) => sum + (player.score ?? 0), 0);

// Rechenergebnisse je Datenstand und Jahr
const memoByData = <T>(compute: (data: GameData, year: number) => T) => {
    const cache = new WeakMap<GameData, Map<number, T>>();
    return (data: GameData, year: number): T => {
        let byYear = cache.get(data);
        if (!byYear) cache.set(data, byYear = new Map());
        if (!byYear.has(year)) byYear.set(year, compute(data, year));
        return byYear.get(year)!;
    };
};

////////////////////////
// SPIELE IM JAHR     //
////////////////////////
type YearMatch = { match: Match; time: number };

const getYearMatches = memoByData((data, year): YearMatch[] => {
    const matches: YearMatch[] = [];
    [...data.openGames, ...data.leagueGames].forEach(match => {
        if (match.time && inYear(match.time, year)) matches.push({ match, time: match.time });
    });
    data.tournaments.forEach(({ year: tournamentYear, tournament }) => {
        const fallback = getBiPoOpenTournamentFallbackTime(tournamentYear);
        [...tournament.groupPhase.matches, ...tournament.koPhase.matches].flat().filter(checkIfMatchFinished).forEach(match => {
            const time = match.time || fallback;
            if (inYear(time, year)) matches.push({ match, time });
        });
    });
    return matches;
});

// Spiele je Spieler im Jahr (wie im Profil: Liga-Teams zaehlen fuer ihren Spieler), neuestes zuerst
const getYearHistories = memoByData((data, year) => {
    const histories = new Map<string, MatchHistoryEntry[]>();
    const firstGame = new Map<string, number>();
    getProfilePlayerNames(data).forEach(name => {
        const history = getProfileMatchHistory(data, name);
        const timed = history.filter(entry => entry.time > 0);
        if (timed.length) firstGame.set(name, Math.min(...timed.map(entry => entry.time)));
        const yearHistory = history.filter(entry => entry.time > 0 && inYear(entry.time, year));
        if (yearHistory.length) histories.set(name, yearHistory);
    });
    return { histories, firstGame };
});

export const getYearPlayerNames = (data: GameData, year: number) =>
    [...getYearHistories(data, year).histories.entries()]
        .map(([name, history]) => ({ name, games: history.length }))
        .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name, 'de'));

////////////////////////
// FOLIE 2: ZAHLEN    //
////////////////////////
export type WrappedNumbers = {
    games: number;
    cups: number;
    players: number;
    newPlayers: number;
    milesDue: number;
    milesDone: number;
    peakDay: { label: string; games: number } | null;
};

const formatPeakDay = (date: Date) => {
    const weekday = WEEKDAYS[date.getDay()].slice(0, 2);
    return `${weekday}, ${date.getDate()}. ${MONTHS_LONG[date.getMonth()]}`;
};

export const getYearNumbers = memoByData((data, year): WrappedNumbers => {
    const matches = getYearMatches(data, year);
    const { histories, firstGame } = getYearHistories(data, year);

    const perDay = new Map<string, { date: Date; games: number }>();
    matches.forEach(({ time }) => {
        const date = nightDate(time);
        const entry = perDay.get(dayKey(date)) ?? { date, games: 0 };
        entry.games++;
        perDay.set(dayKey(date), entry);
    });
    const peak = [...perDay.values()].sort((a, b) => b.games - a.games)[0];

    const { offen, absolviert } = getNackteMeilen([...data.openGames, ...data.leagueGames]);
    const done = absolviert.filter(mile => mile.match && inYear(mile.time, year)).length;

    return {
        games: matches.length,
        cups: Math.round(matches.reduce((sum, { match }) => sum + teamScore(match.team1) + teamScore(match.team2), 0)),
        players: histories.size,
        newPlayers: [...histories.keys()].filter(name => inYear(firstGame.get(name) ?? 0, year)).length,
        milesDue: offen.filter(mile => inYear(mile.time ?? 0, year)).length + done,
        milesDone: done,
        peakDay: peak ? { label: formatPeakDay(peak.date), games: peak.games } : null,
    };
});

////////////////////////
// FOLIE 3: TURNIER   //
////////////////////////
export type BracketTeam = { name: string; score: number | undefined; won: boolean };
export type BracketRound = { label: string; matches: [BracketTeam, BracketTeam][] };
export type WrappedTournament = {
    year: string;
    teams: number;
    games: number;
    champion: { name: string; players: string[] };
    final: { score: string; minutes: number | null } | null;
    rounds: BracketRound[];
};

const ROUND_LABELS = ['FINALE', 'HALBFINALE', 'VIERTELFINALE', 'ACHTELFINALE'];

const toBracketMatch = (match: Match): [BracketTeam, BracketTeam] => {
    const team1Won = checkIfTeam1WonVsTeam2(match);
    const teams: [BracketTeam, BracketTeam] = [
        { name: getTeamDisplayName(match.team1), score: getMatchScore(match, true), won: team1Won === true },
        { name: getTeamDisplayName(match.team2), score: getMatchScore(match, false), won: team1Won === false },
    ];
    // Sieger oben
    return teams[1].won ? [teams[1], teams[0]] : teams;
};

export const getYearTournament = memoByData((data, year): WrappedTournament | null => {
    const entry = data.tournaments.find(tournament => tournament.year === String(year));
    if (!entry) return null;
    const { tournament } = entry;
    const [champion] = getTournamentPodium(tournament);
    if (!champion) return null;

    const koRounds = tournament.koPhase.matches;
    // Letzte Runde: Finale (und Spiel um Platz 3, das hier nicht gezeigt wird)
    const rounds = koRounds.slice(-3).map((round, index, shown) => {
        const fromEnd = shown.length - 1 - index;
        const matches = fromEnd === 0 ? round.slice(0, 1) : round;
        return { label: ROUND_LABELS[fromEnd] ?? `RUNDE ${index + 1}`, matches: matches.map(toBracketMatch) };
    });

    const finalMatch = koRounds[koRounds.length - 1]?.[0];
    const finalScores = finalMatch ? [getMatchScore(finalMatch, true), getMatchScore(finalMatch, false)] : [];
    const final = finalMatch && finalScores.every(score => score !== undefined)
        ? {
            score: [...(finalScores as number[])].sort((a, b) => b - a).join(':'),
            minutes: finalMatch.time && finalMatch.endTime ? Math.round((finalMatch.endTime - finalMatch.time) / 60000) : null,
        }
        : null;

    return {
        year: String(year),
        teams: tournament.teams.length,
        games: [...tournament.groupPhase.matches, ...koRounds].flat().filter(checkIfMatchFinished).length,
        champion: { name: getTeamDisplayName(champion.team), players: champion.team.players.map(player => player.name) },
        final,
        rounds,
    };
});

////////////////////////
// FOLIE 4: LIGA      //
////////////////////////
export type LeagueRow = { place: number; name: string; logo: string | undefined; games: number; wins: number; diff: number };
export type SeriesBox = { winner: { name: string; logo: string | undefined; wins: number }; loser: { name: string; logo: string | undefined; wins: number } };
export type WrappedLeague = {
    seasonLabel: string;
    table: LeagueRow[];
    seeds: number;
    semis: SeriesBox[];
    final: SeriesBox;
    champion: { name: string; logo: string | undefined; place: number; finalScore: string };
};

const toSeriesBox = (series: ReturnType<typeof getSeriesResult>, team1: Team, logoOf: (name: string) => string | undefined): SeriesBox | null => {
    if (!series.winner || !series.loser) return null;
    const winnerWins = series.winner === team1 ? series.team1Wins : series.team2Wins;
    const loserWins = series.winner === team1 ? series.team2Wins : series.team1Wins;
    return {
        winner: { name: series.winner.name!, logo: logoOf(series.winner.name!), wins: winnerWins },
        loser: { name: series.loser.name!, logo: logoOf(series.loser.name!), wins: loserWins },
    };
};

// Meister der 1. Liga der Saison, die im Jahr entschieden wurde
export const getYearLeague = memoByData((data, year): WrappedLeague | null => {
    for (const season of [...LEAGUE_SEASONS].reverse()) {
        const division: LeagueDivision | undefined = season.divisions.find(entry => entry.league === 1);
        if (!division) continue;
        const result = getDivisionResult(data.leagueGames, season.slug, division);
        const lastFinalGame = Math.max(0, ...result.finalGames.map(match => match.time ?? 0));
        if (!result.champion || !inYear(lastFinalGame, year)) continue;

        const logoOf = (name: string) => division.teams.find(team => team.teamName === name)?.logo;
        const playerOf = (name: string) => division.teams.find(team => team.teamName === name)?.playerName ?? name;
        const seeds = result.table.slice(0, 4).map(row => ({ _id: '', name: row.name, players: [{ _id: '', name: playerOf(row.name), score: 0 }] } as Team));
        const finalFourGames = filterLeagueGames(data.leagueGames, season.slug, division.league)
            .sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
            .slice(getRegularSeasonGameCount(division));

        const semi1 = getSeriesResult(finalFourGames, seeds[0], seeds[3]);
        const semi2 = getSeriesResult(finalFourGames, seeds[1], seeds[2]);
        const finalSeries = getSeriesResult(finalFourGames, semi1.winner, semi2.winner);
        const semis = [toSeriesBox(semi1, seeds[0], logoOf), toSeriesBox(semi2, seeds[1], logoOf)];
        const final = toSeriesBox(finalSeries, semi1.winner!, logoOf);
        if (!final || semis.some(box => !box)) continue;

        const championPlace = result.table.findIndex(row => row.name === result.champion) + 1;
        return {
            seasonLabel: season.label.replace(/20(\d\d)\/(?:20)?(\d\d)/, '$1/$2'),
            table: result.table.slice(0, 6).map((row, index) => ({
                place: (row.placement ?? index) + 1, name: row.name, logo: logoOf(row.name),
                games: row.ammountOfMatches, wins: row.wins, diff: row.hitDifferenceNumber,
            })),
            seeds: division.finalFourSeeds,
            semis: semis as SeriesBox[],
            final,
            champion: { name: result.champion, logo: logoOf(result.champion), place: championPlace, finalScore: `${final.winner.wins}:${final.loser.wins}` },
        };
    }
    return null;
});

////////////////////////
// WELTRANGLISTE      //
////////////////////////
type Snapshot = { time: number; ranks: Map<string, number>; ratings: Map<string, number>; names: Map<string, string>; leader: string | null };

const getEloGamesFor = (() => {
    const cache = new WeakMap<GameData, EloGames>();
    return (data: GameData) => {
        if (!cache.has(data)) cache.set(data, buildEloGames(data));
        return cache.get(data)!;
    };
})();

const takeSnapshot = (eloGames: EloGames, time: number): Snapshot => {
    const records = computeElo({ games: eloGames.games.filter(game => game.time <= time), displayNames: eloGames.displayNames }, time, 'players');
    const ranking = getEloRanking(records, time);
    return {
        time,
        ranks: new Map(ranking.active.map(entry => [entry.key, entry.rank!])),
        ratings: new Map(records.map(record => [record.key, Math.round(record.rating)])),
        names: new Map(records.map(record => [record.key, record.name])),
        leader: ranking.active[0]?.key ?? null,
    };
};

// Stand am Jahresanfang, am Ende jedes Monats (bis heute) und jede Woche (fuer "Wochen auf Platz 1")
const getYearSnapshots = memoByData((data, year) => {
    const eloGames = getEloGamesFor(data);
    const now = Date.now();
    const { start, end } = yearRange(year);
    const months = MONTHS_SHORT.map((_, month) => {
        const monthStart = new Date(year, month, 1).getTime();
        if (monthStart > now) return null;
        return takeSnapshot(eloGames, Math.min(new Date(year, month + 1, 1).getTime() - 1, now));
    });
    const weeks: Snapshot[] = [];
    for (let weekStart = start; weekStart < Math.min(end, now); weekStart += 7 * DAY_MS)
        weeks.push(takeSnapshot(eloGames, Math.min(weekStart + 7 * DAY_MS - 1, now)));
    const final = [...months].reverse().find(Boolean) ?? takeSnapshot(eloGames, Math.min(end - 1, now));
    return { before: takeSnapshot(eloGames, start - 1), months, weeks, final };
});

export type RankingRow = { key: string; name: string; rating: number; rank: number; janRank: number | null; ranks: (number | null)[]; move: number | null };
export type WrappedRanking = {
    headline: [string, string];     // zwei Zeilen wie im Design
    top: RankingRow[];
    riser: { name: string; gain: number } | null;
    jump: { name: string; gain: number } | null;
    longestLeader: { name: string; weeks: number } | null;
};

export const getYearRanking = memoByData((data, year): WrappedRanking | null => {
    const { before, months, weeks, final } = getYearSnapshots(data, year);
    const ordered = [...final.ranks.entries()].sort((a, b) => a[1] - b[1]);
    if (!ordered.length) return null;
    const january = months[0];

    const rowOf = ([key, rank]: [string, number]): RankingRow => {
        const janRank = january?.ranks.get(key) ?? null;
        return {
            key, rank, janRank,
            name: final.names.get(key) ?? key,
            rating: final.ratings.get(key) ?? ELO_START,
            ranks: months.map(month => month?.ranks.get(key) ?? null),
            move: janRank ? janRank - rank : null,
        };
    };
    const rows = ordered.map(rowOf);
    const top = rows.slice(0, 5);

    const riser = rows.filter(row => (row.move ?? 0) > 0).sort((a, b) => b.move! - a.move!)[0];
    // Groesster Elo-Gewinn seit Jahresbeginn (Neue starten bei ELO_START)
    const jump = [...final.ratings.entries()]
        .map(([key, rating]) => ({ key, gain: rating - (before.ratings.get(key) ?? ELO_START) }))
        .filter(entry => entry.gain > 0)
        .sort((a, b) => b.gain - a.gain)[0];

    const leaderWeeks = new Map<string, number>();
    weeks.forEach(week => { if (week.leader) leaderWeeks.set(week.leader, (leaderWeeks.get(week.leader) ?? 0) + 1); });
    const longest = [...leaderWeeks.entries()].sort((a, b) => b[1] - a[1])[0];

    const leader = top[0];
    const leaderFirst = firstName(leader.name);
    const headline: [string, string] = leader.janRank === 1 ? [`${leaderFirst} bleibt`, 'die Nummer 1.']
        : leader.janRank ? [`${leaderFirst} zieht an`, 'allen vorbei.']
            : [`${leaderFirst} steht`, 'ganz oben.'];

    return {
        headline,
        top,
        riser: riser ? { name: riser.name, gain: riser.move! } : null,
        jump: jump ? { name: final.names.get(jump.key) ?? jump.key, gain: jump.gain } : null,
        longestLeader: longest ? { name: final.names.get(longest[0]) ?? longest[0], weeks: longest[1] } : null,
    };
});

////////////////////////
// FOLIE 6: REKORDE   //
////////////////////////
export type WrappedRecord = { key: string; icon: string; label: string; title: string; holder: string; value: number; unit: string; muted?: boolean };

export const getRecords = (data: GameData): WrappedRecord[] => {
    const records = getAllTimeRecords(data);
    const list: WrappedRecord[] = [
        { key: 'most-games', icon: '🎮', label: 'MEISTE SPIELE', title: 'meiste Spiele', unit: 'Spiele', ...records['most-games'] },
        { key: 'most-wins', icon: '🏆', label: 'MEISTE SIEGE', title: 'meiste Siege', unit: 'Siege', ...records['most-wins'] },
        { key: 'most-hits', icon: '🎯', label: 'MEISTE TREFFER', title: 'meiste Treffer', unit: 'Becher', ...records['most-hits'] },
        { key: 'streak-record', icon: '🔥', label: 'LÄNGSTE SIEGESSERIE', title: 'längste Siegesserie', unit: 'in Folge', ...records['streak-record'] },
        { key: 'loss-streak-record', icon: '🥀', label: 'LÄNGSTE PLEITE', title: 'längste Pleite', unit: 'in Folge', muted: true, ...records['loss-streak-record'] },
    ];
    return list.filter(record => record.holder && record.value > 0);
};

////////////////////////
// DEIN JAHR          //
////////////////////////
// Seite des Spielers im Spiel (0/1), -1 = nicht dabei. Liga-Teams zaehlen fuer ihren Spieler.
const sideOf = (match: Match, name: string) => {
    if (match.team1.players.some(player => toProfilePlayerName(player.name) === name)) return 0;
    if (match.team2.players.some(player => toProfilePlayerName(player.name) === name)) return 1;
    return -1;
};

const teamsOf = (match: Match) => [match.team1, match.team2];

// Sieg nach mindestens 3 Bechern Rueckstand (nur Spiele, die im BiPo Knecht gezaehlt wurden)
const isComeback = (match: Match, side: number) => {
    if (!match.turns?.length) return false;
    const score = [0, 0];
    let worst = 0;
    match.turns.forEach(turn => {
        const cups = getTurnCups(turn);
        if (!cups) return;
        score[getScoringTeam(turn)] += cups;
        worst = Math.min(worst, score[side] - score[1 - side]);
    });
    return worst <= -3;
};

const isCompetitive = (entry: MatchHistoryEntry) => entry.source === 'BiPo League' || entry.source === 'BiPo League Cup' || entry.source === 'BiPo Open Turniere';

type PlayerMetrics = {
    name: string;
    games: number;
    wins: number;
    winrate: number;
    avgHits: number;
    shutoutRate: number;
    shutouts: number;
    comebacks: number;
    comebackRate: number;
    clutchRate: number;
    competitive: { games: number; winrate: number };
    open: { games: number; winrate: number };
    distinctPartners: number;
    topPartner: { name: string; games: number } | null;
    nightShare: number;
    oneCupLosses: number;
    oneCupLossRate: number;
};

const getMetrics = (name: string, history: MatchHistoryEntry[]): PlayerMetrics => {
    const games = history.length;
    const wins = history.filter(entry => entry.won).length;
    const tracked = history.filter(entry => entry.hitsTracked);
    const partners = new Map<string, number>();
    let shutouts = 0, comebacks = 0, clutch = 0, night = 0, oneCupLosses = 0;

    history.forEach(entry => {
        const side = sideOf(entry.match, name);
        const margin = entry.ownScore - entry.opponentScore;
        if (entry.won && entry.opponentScore === 0) shutouts++;
        const comeback = entry.won && side >= 0 && isComeback(entry.match, side);
        if (comeback) comebacks++;
        if (entry.won && (comeback || margin <= 2)) clutch++;
        if (!entry.won && margin === -1) oneCupLosses++;
        const hour = new Date(entry.time).getHours();
        if (hour >= 22 || hour < 6) night++;
        if (side >= 0) teamsOf(entry.match)[side].players
            .map(player => toProfilePlayerName(player.name))
            .filter(partner => partner !== name)
            .forEach(partner => partners.set(partner, (partners.get(partner) ?? 0) + 1));
    });

    const competitive = history.filter(isCompetitive);
    const open = history.filter(entry => !isCompetitive(entry));
    const rate = (list: MatchHistoryEntry[]) => list.length ? list.filter(entry => entry.won).length / list.length : 0;
    const topPartner = [...partners.entries()].sort((a, b) => b[1] - a[1])[0];

    return {
        name, games, wins,
        winrate: games ? wins / games : 0,
        avgHits: tracked.length ? tracked.reduce((sum, entry) => sum + entry.hits, 0) / tracked.length : 0,
        shutouts, shutoutRate: games ? shutouts / games : 0,
        comebacks, comebackRate: games ? comebacks / games : 0,
        clutchRate: games ? clutch / games : 0,
        competitive: { games: competitive.length, winrate: rate(competitive) },
        open: { games: open.length, winrate: rate(open) },
        distinctPartners: partners.size,
        topPartner: topPartner ? { name: topPartner[0], games: topPartner[1] } : null,
        nightShare: games ? night / games : 0,
        oneCupLosses, oneCupLossRate: games ? oneCupLosses / games : 0,
    };
};

const getAllMetrics = memoByData((data, year) => {
    const { histories } = getYearHistories(data, year);
    return new Map([...histories.entries()].map(([name, history]) => [name, getMetrics(name, history)]));
});

// Besser als wie viel Prozent der anderen (0-100)
const percentile = (value: number, values: number[]) => {
    if (values.length <= 1) return 100;
    const below = values.filter(other => other < value).length;
    return Math.round(below / (values.length - 1) * 100);
};

////////////////////////
// SPIELERTYP         //
////////////////////////
export type TextPart = { text: string; bold?: boolean };
export type PlayerTypeResult = { type: WrappedType; sentence: TextPart[]; card: Record<WrappedCardStat, number> };

const pct = (value: number) => `${Math.round(value * 100)} %`;
const b = (text: string): TextPart => ({ text, bold: true });
const plain = (text: string): TextPart => ({ text });

// Die drei grossen Titel des Jahres: BiPo Open, Liga-Meister, Platz 1 der Weltrangliste am Jahresende
export const getYearTitles = (data: GameData, year: number, name: string) => {
    const tournament = getYearTournament(data, year);
    const league = getYearLeague(data, year);
    const { final } = getYearSnapshots(data, year);
    return {
        open: !!tournament?.champion.players.some(player => toProfilePlayerName(player) === name),
        league: !!league && toProfilePlayerName(league.champion.name) === name,
        rank: final.leader === getEloPlayerKey(name),
    };
};

const legendSentence = (titles: ReturnType<typeof getYearTitles>): TextPart[] => {
    const parts: TextPart[][] = [];
    if (titles.open) parts.push([b('BiPo Open'), plain(' gewonnen')]);
    if (titles.league) parts.push([b('Liga-Meister'), plain(' geworden')]);
    if (titles.rank) parts.push([b('Platz 1'), plain(' der Weltrangliste')]);
    const joined = parts.flatMap((part, index) => [
        ...(index === 0 ? [] : [plain(index === parts.length - 1 ? ' und ' : ', ')]),
        ...part,
    ]);
    return parts.length === 3
        ? [plain('Alle drei großen Titel in einem Jahr: '), ...joined, plain('. Mehr geht nicht.')]
        : [plain('Zwei der drei großen Titel in einem Jahr: '), ...joined, plain('. Das schaffen die wenigsten.')];
};

export const getPlayerType = (data: GameData, year: number, name: string): PlayerTypeResult | null => {
    const all = getAllMetrics(data, year);
    const me = all.get(name);
    if (!me || me.games < MIN_GAMES_FOR_TYPE) return null;

    const pool = [...all.values()].filter(metrics => metrics.games >= MIN_GAMES_FOR_TYPE);
    const strict = pool.filter(metrics => metrics.games >= MIN_GAMES_STRICT);
    const meanGames = pool.reduce((sum, metrics) => sum + metrics.games, 0) / pool.length;
    const { final } = getYearSnapshots(data, year);
    const eloOf = (metrics: PlayerMetrics) => final.ratings.get(getEloPlayerKey(metrics.name)) ?? ELO_START;

    // Werte fuer die Karte (besser als x % der Spieler mit mind. 10 Spielen), 1 bis 99
    const cardValue = (pick: (metrics: PlayerMetrics) => number) =>
        Math.min(99, Math.max(1, percentile(pick(me), pool.map(pick))));
    const card: Record<WrappedCardStat, number> = {
        games: cardValue(metrics => metrics.games),
        elo: cardValue(eloOf),
        wins: cardValue(metrics => metrics.winrate),
        hits: cardValue(metrics => metrics.avgHits),
        clutch: cardValue(metrics => metrics.clutchRate),
        partner: cardValue(metrics => metrics.distinctPartners / metrics.games),
    };

    const result = (key: WrappedType['key'], sentence: TextPart[]): PlayerTypeResult => ({ type: getWrappedType(key), sentence, card });

    // 1. Seltene Typen zuerst
    const titles = getYearTitles(data, year, name);
    if (Number(titles.open) + Number(titles.league) + Number(titles.rank) >= 2) return result('legend', legendSentence(titles));
    if (me.games >= 100 && me.winrate >= 0.75)
        return result('dominator', [plain('Am Tisch gegen dich? Lieber nicht. '), b(pct(me.winrate)), plain(' Siegquote bei '), b(`${me.games} Spielen`), plain(`, so dominant war ${year} kaum jemand.`)]);

    // 2. Sonst der staerkste Wert (besser als x % der Spieler, die fuer den Typ zaehlen), 3. bei Gleichstand der weiter oben
    const candidates: { key: WrappedType['key']; score: number; sentence: () => TextPart[] }[] = [];
    const add = (key: WrappedType['key'], eligible: PlayerMetrics[], pick: (metrics: PlayerMetrics) => number, sentence: () => TextPart[], extra = true) => {
        if (!extra || !eligible.includes(me)) return;
        candidates.push({ key, score: percentile(pick(me), eligible.map(pick)), sentence });
    };
    const competitiveGap = (metrics: PlayerMetrics) => metrics.competitive.winrate - metrics.open.winrate;

    add('broom', strict, metrics => metrics.shutoutRate,
        () => [plain('Du kehrst den Tisch leer. '), b(`${me.shutouts} ${me.shutouts === 1 ? 'Sieg' : 'Siege'} zu null`), plain(', der Gegner hat keinen einzigen Becher getroffen.')], me.shutouts > 0);
    add('comeback', pool, metrics => metrics.comebackRate,
        () => [plain('Abgeschrieben? Niemals. '), b(`${me.comebacks} ${me.comebacks === 1 ? 'Spiel' : 'Spiele'}`), plain(' hast du nach Rückstand noch gedreht.')], me.comebacks > 0);
    add('fox', pool.filter(metrics => metrics.competitive.games >= 10 && metrics.open.games > 0), competitiveGap,
        () => [plain('Wenn es zählt, bist du da. In Liga, Pokal und Turnier gewinnst du '), b(pct(me.competitive.winrate)), plain(', im offenen Spiel nur '), b(pct(me.open.winrate)), plain('.')], competitiveGap(me) > 0);
    add('sniper', strict, metrics => metrics.avgHits,
        () => [plain('Wenn du wirfst, wird getrunken. Im Schnitt '), b(`${me.avgHits.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Treffer`), plain(' pro Spiel, besser als '), b(`${percentile(me.avgHits, strict.map(metrics => metrics.avgHits))} %`), plain(' aller Spieler.')]);
    add('inseparable', strict, metrics => (metrics.topPartner?.games ?? 0) / metrics.games,
        () => [plain('Du und '), b(me.topPartner!.name), plain(', das ist eine feste Größe. '), b(pct(me.topPartner!.games / me.games)), plain(' deiner Spiele habt ihr zusammen gespielt.')], !!me.topPartner);
    add('teamplayer', strict, metrics => metrics.distinctPartners / metrics.games,
        () => [plain('Mit dir kann einfach jeder. '), b(`${me.distinctPartners} verschiedene Partner`), plain(` in ${me.games} Spielen, so viele wie bei kaum jemandem.`)], me.distinctPartners > 1);
    add('marathon', pool, metrics => metrics.games,
        () => [plain('Kein Abend ohne dich. Du hast '), b(`${me.games} Spiele`), plain(' gemacht, mehr als '), b(`${percentile(me.games, pool.map(metrics => metrics.games))} %`), plain(' aller Spieler.')], me.games > meanGames);
    add('opportunist', pool.filter(metrics => metrics.games < meanGames), metrics => metrics.winrate,
        () => [plain('Selten da, aber wenn, dann richtig. Nur '), b(`${me.games} Spiele`), plain(', davon aber '), b(pct(me.winrate)), plain(' gewonnen.')]);
    add('nightOwl', strict, metrics => metrics.nightShare,
        () => [plain('Je später der Abend, desto besser dein Wurf. '), b(pct(me.nightShare)), plain(' deiner Spiele liefen nach 22 Uhr.')], me.nightShare > 0);
    add('unlucky', strict, metrics => metrics.oneCupLossRate,
        () => [plain('So knapp, und das immer wieder. '), b(`${me.oneCupLosses} ${me.oneCupLosses === 1 ? 'Niederlage' : 'Niederlagen'}`), plain(' mit nur einem Becher Unterschied. Nächstes Jahr fällt der Becher!')], me.oneCupLosses > 0);

    const order = WRAPPED_TYPES.map(type => type.key);
    const best = candidates.sort((x, y) => y.score - x.score || order.indexOf(x.key) - order.indexOf(y.key))[0];
    // Mindestens 10 Spiele: Marathonlaeufer oder Gelegenheitsheld passt immer (ueber oder unter dem Schnitt)
    return best ? result(best.key, best.sentence()) : null;
};

////////////////////////
// FOLIE 8-11         //
////////////////////////
export type Opponent = { names: string[]; label: string; wins: number; losses: number };
export type WrappedPlayer = {
    name: string;
    firstName: string;
    games: number;
    wins: number;
    winrate: number;
    hits: number;
    avgHits: number;
    days: number;
    heatmap: number[];          // 53 Wochen x 7 Tage (Mo-So), -1 = ausserhalb des Jahres, sonst Spiele am Abend
    activeMonth: string | null;
    dayStreak: number;
    favoriteWeekday: string | null;
    elo: { ratings: (number | null)[]; start: number; end: number; startRank: number | null; endRank: number | null } | null;
    biggestWin: { score: string; opponent: string } | null;
    bestStreak: number;
    maxHits: number;
    miles: { count: number; doneDate: Date | null; open: number };
    partner: { name: string; games: number; wins: number } | null;
    favoriteOpponent: Opponent | null;
    nemesis: Opponent | null;
    type: PlayerTypeResult | null;
    rank: number | null;
    achievements: { icon: string; text: string; gold?: boolean }[];
};

const heatmapStart = (year: number) => {
    const jan1 = new Date(year, 0, 1);
    const mondayOffset = (jan1.getDay() + 6) % 7;
    return new Date(year, 0, 1 - mondayOffset);
};

export const getWrappedPlayer = (data: GameData, year: number, name: string): WrappedPlayer | null => {
    const history = getYearHistories(data, year).histories.get(name);
    if (!history?.length) return null;
    const metrics = getAllMetrics(data, year).get(name)!;
    const chronological = [...history].sort((a, b) => a.time - b.time);

    // Spieleabende
    const perDay = new Map<string, number>();
    chronological.forEach(entry => {
        const key = dayKey(nightDate(entry.time));
        perDay.set(key, (perDay.get(key) ?? 0) + 1);
    });
    const start = heatmapStart(year);
    const heatmap = Array.from({ length: 53 * 7 }, (_, index) => {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
        return date.getFullYear() === year ? perDay.get(dayKey(date)) ?? 0 : -1;
    });

    const monthCounts = new Array(12).fill(0);
    const weekdayCounts = new Array(7).fill(0);
    chronological.forEach(entry => {
        const date = nightDate(entry.time);
        monthCounts[date.getMonth()]++;
        weekdayCounts[date.getDay()]++;
    });
    const activeMonth = Math.max(...monthCounts) > 0 ? MONTHS_LONG[monthCounts.indexOf(Math.max(...monthCounts))] : null;
    const favoriteWeekday = Math.max(...weekdayCounts) > 0 ? WEEKDAYS[weekdayCounts.indexOf(Math.max(...weekdayCounts))] : null;

    const days = [...new Set(chronological.map(entry => nightDate(entry.time).getTime()))].sort((a, b) => a - b);
    let dayStreak = days.length ? 1 : 0;
    days.reduce((run, day, index) => {
        const next = index && Math.round((day - days[index - 1]) / DAY_MS) === 1 ? run + 1 : 1;
        dayStreak = Math.max(dayStreak, next);
        return next;
    }, 0);

    // Siegesserie und groesster Sieg im Jahr
    let bestStreak = 0;
    chronological.reduce((run, entry) => {
        const next = entry.won ? run + 1 : 0;
        bestStreak = Math.max(bestStreak, next);
        return next;
    }, 0);

    const opponentsOf = (entry: MatchHistoryEntry) => {
        const side = sideOf(entry.match, name);
        const team = side >= 0 ? teamsOf(entry.match)[1 - side] : entry.match.team2;
        return [...new Set(team.players.map(player => toProfilePlayerName(player.name)))].sort((a, c) => a.localeCompare(c, 'de'));
    };
    const biggest = history.filter(entry => entry.won).sort((a, c) => (c.ownScore - c.opponentScore) - (a.ownScore - a.opponentScore))[0];

    // Elo-Verlauf: Stand am Ende jedes Monats
    const { before, months, final } = getYearSnapshots(data, year);
    const eloKey = getEloPlayerKey(name);
    const ratings = months.map(month => month?.ratings.get(eloKey) ?? null);
    const end = final.ratings.get(eloKey);
    const elo = end !== undefined && ratings.some(rating => rating !== null)
        ? {
            ratings,
            start: before.ratings.get(eloKey) ?? ELO_START,
            end,
            startRank: months[0]?.ranks.get(eloKey) ?? null,
            endRank: final.ranks.get(eloKey) ?? null,
        }
        : null;

    // Nackte Meilen (0 Treffer in offenen und Liga-Spielen)
    const { offen, absolviert } = getNackteMeilen([...data.openGames, ...data.leagueGames]);
    const isMine = (playerName: string) => toProfilePlayerName(playerName) === name;
    const openMiles = offen.filter(mile => isMine(mile.name) && inYear(mile.time ?? 0, year));
    const doneMiles = absolviert.filter(mile => isMine(mile.name) && mile.match && inYear(mile.time, year));

    // Freund & Feind
    const partner = metrics.topPartner
        ? {
            name: metrics.topPartner.name, games: metrics.topPartner.games,
            wins: history.filter(entry => entry.won && sideOf(entry.match, name) >= 0
                && teamsOf(entry.match)[sideOf(entry.match, name)].players.some(player => toProfilePlayerName(player.name) === metrics.topPartner!.name)).length,
        }
        : null;
    const rivals = new Map<string, Opponent>();
    history.forEach(entry => {
        const names = opponentsOf(entry);
        const key = names.join('|');
        const rival = rivals.get(key) ?? { names, label: firstNames(names), wins: 0, losses: 0 };
        if (entry.won) rival.wins++; else rival.losses++;
        rivals.set(key, rival);
    });
    const rivalList = [...rivals.values()].filter(rival => rival.wins + rival.losses >= 3);
    const favoriteOpponent = rivalList.filter(rival => rival.wins > rival.losses)
        .sort((x, y) => (y.wins - y.losses) - (x.wins - x.losses) || y.wins - x.wins)[0] ?? null;
    const nemesis = rivalList.filter(rival => rival.losses > rival.wins)
        .sort((x, y) => (y.losses - y.wins) - (x.losses - x.wins) || y.losses - x.losses)[0] ?? null;

    // Erfolge fuer das Bild zum Teilen, wichtigste zuerst
    const titles = getYearTitles(data, year, name);
    const tournament = getYearTournament(data, year);
    const league = getYearLeague(data, year);
    const records = getRecords(data).filter(record => record.holder === name && !record.muted);
    const rank = final.ranks.get(eloKey) ?? null;
    const achievements: WrappedPlayer['achievements'] = [];
    if (titles.open && tournament) achievements.push({ icon: '🏆', text: `Sieger BiPo Open ${tournament.year}`, gold: true });
    if (titles.league && league) achievements.push({ icon: '🏆', text: `Meister BiPo League ${league.seasonLabel}`, gold: true });
    if (rank === 1) achievements.push({ icon: '👑', text: 'Platz 1 der Weltrangliste', gold: true });
    records.forEach(record => achievements.push({ icon: '📜', text: `Rekord: ${record.title} aller Zeiten` }));
    if (rank && rank > 1 && rank <= 10) achievements.push({ icon: '🌍', text: `Platz ${rank} der Weltrangliste` });
    if (bestStreak >= 3) achievements.push({ icon: '🔥', text: `${bestStreak} Siege am Stück` });
    const maxHits = Math.max(0, ...history.filter(entry => entry.hitsTracked).map(entry => entry.hits));
    if (maxHits > 0) achievements.push({ icon: '🎯', text: `${formatNumber(maxHits)} Treffer in einem Spiel` });

    return {
        name,
        firstName: firstName(name),
        games: metrics.games,
        wins: metrics.wins,
        winrate: metrics.winrate,
        hits: history.reduce((sum, entry) => sum + entry.hits, 0),
        avgHits: metrics.avgHits,
        days: days.length,
        heatmap,
        activeMonth,
        dayStreak,
        favoriteWeekday,
        elo,
        biggestWin: biggest ? { score: `${biggest.ownScore}:${biggest.opponentScore}`, opponent: firstNames(opponentsOf(biggest)) } : null,
        bestStreak,
        maxHits,
        miles: {
            count: openMiles.length + doneMiles.length,
            open: openMiles.length,
            doneDate: doneMiles.map(mile => mile.completedAt).sort((a, c) => c.getTime() - a.getTime())[0] ?? null,
        },
        partner,
        favoriteOpponent,
        nemesis,
        type: getPlayerType(data, year, name),
        rank,
        achievements: achievements.slice(0, 3),
    };
};
