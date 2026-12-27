import type { GameEvent, GameEventType } from '../gameEvent';
import { getCupHistory, getEventCups } from './cupHistory';
import { CUP_COUNT } from './formations';
import { getPlayerSide, getWinner, type StatGame } from './statGame';

// Auswertung der Wuerfe aus dem BiPo Knecht

const HIT_TYPES: GameEventType[] = ['hit', 'bouncer', 'bomb', 'ballsback', 'lastCup', 'onfire'];

const createStats = () => ({
    throws: 0, hits: 0, airballs: 0, bouncers: 0, bombs: 0, ballsBacks: 0, onFires: 0, trickshotHits: 0, lastCups: 0, deathcups: 0, ownCups: 0,
    bestStreak: 0,          // Treffer in Folge
});
export type ThrowStats = ReturnType<typeof createStats>;

// Wurfstatistik je Seite und Platz im Team
export const getThrowStats = (events: GameEvent[], { sides }: Pick<StatGame, 'sides'>): ThrowStats[][] => {
    const stats = sides.map(side => side.players.map(createStats));
    const streaks = sides.map(side => side.players.map(() => 0));
    let catcher: number | null = null;      // hat den Trickshot gefangen und wirft als Naechster

    for (const { type, data, side, position } of events) {
        const entry = position === null ? undefined : stats[side]?.[position];
        if (!entry || position === null) continue;
        const isCatcher = catcher === position;
        if (type === 'owncup') entry.ownCups += data.cups.length;
        else if (type === 'deathcup') entry.deathcups++;
        else if (type === 'trickshot') {
            entry.throws++;
            streaks[side]![position] = 0;
            catcher = data.catcherIndex ?? null;
            if (catcher !== null) streaks[side]![catcher] = 0;
        } else if (type !== 'penalty') {
            catcher = null;
            // Airball beim Trickshot zaehlt nicht als Wurf
            if (type === 'airball' && isCatcher) continue;
            entry.throws++;
            if (HIT_TYPES.includes(type)) {
                entry.hits++;
                streaks[side]![position]!++;
                if (isCatcher) entry.trickshotHits++;
                entry.bestStreak = Math.max(entry.bestStreak, streaks[side]![position]!);
            } else streaks[side]![position] = 0;
            if (type === 'airball') entry.airballs++;
            if (type === 'bouncer' || ('bouncer' in data && data.bouncer)) entry.bouncers++;
            if (type === 'bomb') entry.bombs++;
            if (type === 'ballsback') entry.ballsBacks++;
            if (type === 'onfire') entry.onFires++;
            if (type === 'lastCup') entry.lastCups++;
        }
    }
    return stats;
};

export type GameEvents = Map<string, GameEvent[]>;      // Spiel -> Ereignisse, nur Spiele mit dem Knecht

const isOwnMistake = ({ type }: GameEvent) => type === 'owncup' || type === 'penalty';

// Stellungen, die Wuerfe einer Seite haben stehen lassen. Im Doppel zaehlen sie fuer beide Partner
export const getSideFormations = (events: GameEvent[], side: 0 | 1) => (getCupHistory(events)?.formations ?? [])
    .filter(({ event }) => event.side === side && !isOwnMistake(event)).map(({ formation }) => formation.name);

// Alle mit dem Knecht gezaehlten Spiele eines Spielers. null = noch keins
export const getPlayerThrows = (games: StatGame[], events: GameEvents, playerId: string) => {
    const total = createStats();
    // Becher (0-9, aus Sicht des Werfers), auf die jemand trifft und an deren Kante der Ball landet
    const cupHits = Array.from({ length: CUP_COUNT }, () => 0);
    const cupEdges = Array.from({ length: CUP_COUNT }, () => 0);
    let gameCount = 0, wins = 0, points = 0;

    for (const game of games) {
        const gameEvents = events.get(game.id);
        const side = game.isRanked && gameEvents ? getPlayerSide(game, playerId) : null;
        if (side === null || !gameEvents) continue;
        const position = game.sides[side].players.findIndex(player => player.id === playerId);
        gameCount++;
        if (getWinner(game) === side) wins++;
        points += game.sides[side].players[position]!.hits;

        const stats = getThrowStats(gameEvents, game)[side]![position]!;
        for (const key of Object.keys(total) as (keyof ThrowStats)[]) total[key] = key === 'bestStreak' ? Math.max(total[key], stats[key]) : total[key] + stats[key];

        const isOwn = (event: GameEvent) => event.side === side && event.position === position && !isOwnMistake(event);
        // Ohne passenden Becherverlauf zaehlt die Position aus dem Wurf
        const phases = getCupHistory(gameEvents)?.racks[side === 0 ? 1 : 0];
        const hits = phases
            ? phases.flatMap(({ falls }) => [...falls].filter(([, { event }]) => isOwn(event)).map(([cup]) => cup))
            : gameEvents.filter(isOwn).flatMap(getEventCups);
        for (const cup of hits) cupHits[cup]!++;
        for (const event of gameEvents) if (event.type === 'miss' && event.data.edge && isOwn(event)) cupEdges[event.data.edge.cup]!++;
    }
    return gameCount ? { games: gameCount, wins, points, ...total, cupHits, cupEdges } : null;
};
