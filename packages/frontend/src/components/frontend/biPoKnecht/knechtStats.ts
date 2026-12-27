import { isHitTurnType, isOffTable, isTrickshotOver, isTrickshotAirball, splitBomb } from './knechtEngine';

// Statistik aus dem Wurfverlauf (Turns) eines Spiels: fuer den Spielende-Bildschirm und das Spielerprofil.
// Rein, ohne Vue und ohne Netzwerk.

export type KnechtPlayerStats = {
    teamIndex: number;
    playerIndex: number;
    name: string;
    points: number;
    throws: number;
    hits: number;
    misses: number;
    airballs: number;
    offTables: number;      // Nullwuerfe "Vom Tisch" (zaehlen auch in misses)
    bouncers: number;
    bombs: number;
    ballsBacks: number;
    onFires: number;
    trickshotCatches: number;
    trickshotHits: number;
    lastCups: number;
    deathcups: number;
    ownCups: number;
    bestStreak: number;
    longestDrought: number; // laengste Serie eigener Wuerfe ohne Treffer
    edges: number;          // Nullwuerfe an die Kante (seit der Kanten-Erkennung)
    penalties: number;      // Ellenbogen-Calls (gelb und rot)
};

// points: Punkte je Team und Spieler (aus dem Regelwerk oder die gespeicherten Scores)
export const getTurnStats = (match: Match, turns: Turn[], points: number[][]): KnechtPlayerStats[] => {
    const stats = [match.team1, match.team2].flatMap((team, teamIndex) => team.players.map((player, playerIndex) => ({
        teamIndex, playerIndex, name: player.name, points: points[teamIndex]?.[playerIndex] ?? 0,
        throws: 0, hits: 0, misses: 0, airballs: 0, offTables: 0, bouncers: 0, bombs: 0, ballsBacks: 0, onFires: 0,
        trickshotCatches: 0, trickshotHits: 0, lastCups: 0, deathcups: 0, ownCups: 0, bestStreak: 0, longestDrought: 0, edges: 0, penalties: 0,
    })));
    const find = (teamIndex: number, playerIndex: number) => stats.find(entry => entry.teamIndex === teamIndex && entry.playerIndex === playerIndex);
    const streaks = new Map<KnechtPlayerStats, number>();
    const droughts = new Map<KnechtPlayerStats, number>();
    const missed = (entry: KnechtPlayerStats) => {
        const drought = (droughts.get(entry) ?? 0) + 1;
        droughts.set(entry, drought);
        entry.longestDrought = Math.max(entry.longestDrought, drought);
    };
    let pendingTrickshot: number | null = null;

    turns.forEach((turn, index) => {
        const entry = find(turn.teamIndex, turn.playerIndex);
        if (!entry) return;
        // Airball beim Trickshot zaehlt nicht als Wurf
        if (isTrickshotAirball(turn, turns[index - 1])) { pendingTrickshot = null; return; }
        // Alte Knecht-Spiele speichern Nullwurf, Airball und Trickshot ohne data
        const data = (turn.data ?? {}) as Record<string, unknown>;

        if (turn.type === 'owncup') { entry.ownCups += (data.cups as number[] | undefined)?.length ?? 0; return; }
        if (turn.type === 'penalty') { entry.penalties++; return; }
        if (turn.type === 'deathcup') { entry.deathcups++; return; }
        if (turn.type === 'trickshot') {
            entry.throws++;
            entry.misses++;
            streaks.set(entry, 0);
            missed(entry);
            const catcher = find(turn.teamIndex, data.catcherIndex as number);
            if (catcher) {
                catcher.trickshotCatches++;
                streaks.set(catcher, 0);
            }
            pendingTrickshot = data.catcherIndex as number;
            return;
        }

        entry.throws++;
        if (isHitTurnType(turn.type)) {
            entry.hits++;
            if (pendingTrickshot === turn.playerIndex) entry.trickshotHits++;
            const streak = (streaks.get(entry) ?? 0) + 1;
            streaks.set(entry, streak);
            entry.bestStreak = Math.max(entry.bestStreak, streak);
            droughts.set(entry, 0);
        } else {
            missed(entry);
            if (turn.type === 'airball') entry.airballs++;
            else entry.misses++;
            if (turn.type === 'miss' && data.edge) entry.edges++;
            if (isOffTable(turn) && !isTrickshotOver(turn, turns[index - 1])) entry.offTables++;
            streaks.set(entry, 0);
        }
        pendingTrickshot = null;

        if (turn.type === 'bouncer' || data.bouncer) entry.bouncers++;
        if (turn.type === 'bomb') entry.bombs++;
        if (turn.type === 'ballsback') entry.ballsBacks++;
        if (turn.type === 'onfire') entry.onFires++;
        if (turn.type === 'lastCup') entry.lastCups++;
    });

    return stats;
};

export const getAccuracy = (stats: { hits: number; throws: number }) => stats.throws ? Math.round(stats.hits / stats.throws * 100) : 0;

// ─── Becher je Eintrag (Spielverlauf auf der Webseite) ───
// Wer bekommt die Becher dieses Eintrags? Beim eigenen Becher der Gegner.
export const getScoringTeam = (turn: Turn) => turn.type === 'owncup' || turn.type === 'penalty' ? 1 - turn.teamIndex : turn.teamIndex;

// Wie viele Becher ein Eintrag abraeumt. Bei der Bombe ist cupIndex1 der Becher des ersten Balls,
// der schon mit dem ersten Wurf gezaehlt wurde. Alte Trickshots (vor dem neuen Knecht) waren selbst Treffer.
export const getTurnCups = (turn: Turn) => {
    const data = (turn.data ?? {}) as Record<string, unknown>;
    const cupKeys = Object.keys(data).filter(key => key.startsWith('cupIndex')).length;
    if (turn.type === 'deathcup' || turn.type === 'owncup' || turn.type === 'penalty') return (data.cups as number[] | undefined)?.length ?? 0;
    if (turn.type === 'bomb') return Math.max(0, cupKeys - 1);
    if (turn.type === 'lastCup' && data.double) return 0;       // der erste Ball hat den Becher schon gezaehlt
    if (turn.type === 'lastCup' && !cupKeys) return 1;          // alte Knecht-Spiele: letzter Becher ohne data
    if (isHitTurnType(turn.type) || turn.type === 'trickshot') return cupKeys;
    return 0;
};

// Erster Ball einer Bombe: der letzte Treffer desselben Zugs in den Bombenbecher (eigene Becher und Karten liegen dazwischen)
const findBombPartner = (turns: Turn[], bombIndex: number) => {
    const bomb = turns[bombIndex];
    const cup = ((bomb.data ?? {}) as Record<string, unknown>).cupIndex1;
    for (let index = bombIndex - 1; index >= 0; index--) {
        const turn = turns[index];
        if (turn.type === 'owncup' || turn.type === 'penalty') continue;
        if (turn.teamIndex !== bomb.teamIndex) return -1;
        const data = (turn.data ?? {}) as Record<string, unknown>;
        if (turn.type !== 'bomb' && isHitTurnType(turn.type) && cup !== undefined && (data.cupIndex ?? data.cupIndex1) === cup) return index;
    }
    return -1;
};

// Treffer je Eintrag, wie das Regelwerk sie gutschreibt: wie getTurnCups, aber die Becher einer Bombe zaehlen je zur
// Haelfte fuer beide Werfer (1,5 + 1,5). Die Summe bleibt gleich. Findet sich der erste Ball nicht, zaehlen die Becher.
export const getTurnHits = (turns: Turn[]): number[] => {
    const hits = turns.map(getTurnCups);
    const isBouncer = (turn: Turn) => turn.type === 'bouncer' || !!((turn.data ?? {}) as Record<string, unknown>).bouncer;
    turns.forEach((turn, index) => {
        if (turn.type !== 'bomb') return;
        const partner = findBombPartner(turns, index);
        if (partner < 0) return;
        const share = splitBomb(hits[partner] + hits[index], isBouncer(turns[partner]), isBouncer(turn));
        hits[partner] = share.first;
        hits[index] = share.second;
    });
    return hits;
};

// ─── Spielerprofil: alle mit dem Knecht gezaehlten Spiele eines Spielers ───
export type KnechtCareerStats = Omit<KnechtPlayerStats, 'teamIndex' | 'playerIndex' | 'name'> & {
    games: number;
    wins: number;
};

const teamScore = (team: Team) => team.players.reduce((sum, player) => sum + (player.score ?? 0), 0);

export const getKnechtCareerStats = (matches: Match[], playerName: string): KnechtCareerStats | null => {
    const nameLower = playerName.toLowerCase();
    const career: KnechtCareerStats = {
        games: 0, wins: 0, points: 0, throws: 0, hits: 0, misses: 0, airballs: 0, offTables: 0, bouncers: 0, bombs: 0, ballsBacks: 0, onFires: 0,
        trickshotCatches: 0, trickshotHits: 0, lastCups: 0, deathcups: 0, ownCups: 0, bestStreak: 0, longestDrought: 0, edges: 0, penalties: 0,
    };

    matches.forEach(match => {
        if (!match.turns?.length) return;
        const teams = [match.team1, match.team2];
        const teamIndex = teams.findIndex(team => team.players.some(player => player.name.toLowerCase() === nameLower));
        if (teamIndex < 0) return;
        const playerIndex = teams[teamIndex].players.findIndex(player => player.name.toLowerCase() === nameLower);
        const points = teams.map(team => team.players.map(player => player.score ?? 0));
        // Ein kaputter Spielverlauf darf nie das ganze Spielerprofil mitreissen: dieses Spiel dann auslassen
        let own: KnechtPlayerStats | undefined;
        try {
            own = getTurnStats(match, match.turns, points).find(entry => entry.teamIndex === teamIndex && entry.playerIndex === playerIndex);
        } catch {
            return;
        }
        if (!own) return;
        const stats = own;

        career.games++;
        if (teamScore(teams[teamIndex]) > teamScore(teams[1 - teamIndex])) career.wins++;
        (Object.keys(career) as (keyof KnechtCareerStats)[]).forEach(key => {
            if (key === 'games' || key === 'wins') return;
            career[key] = key === 'bestStreak' || key === 'longestDrought' ? Math.max(career[key], stats[key]) : career[key] + stats[key];
        });
    });

    return career.games ? career : null;
};
