import { describe, it, expect } from 'vitest';
import { getKnechtCareerStats, getTurnCups, getTurnHits, getTurnStats } from './knechtStats';
import { countAirballs, isTrickshotAirball } from './knechtEngine';

const turn = (teamIndex: number, playerIndex: number, type: Turn['type'], data: Record<string, unknown> = {}): Turn =>
    ({ teamIndex, playerIndex, type, data, time: 0 } as Turn);

const match = (names: [string[], string[]], scores: [number[], number[]], turns: Turn[]): Match => ({
    _id: 'placeholder',
    team1: { _id: 'a', players: names[0].map((name, index) => ({ _id: name, name, score: scores[0][index] })) },
    team2: { _id: 'b', players: names[1].map((name, index) => ({ _id: name, name, score: scores[1][index] })) },
    turns,
});

describe('Knecht-Statistik', () => {
    it('zaehlt Wuerfe, Treffer, Serien und Sonderwuerfe je Spieler', () => {
        const game = match([['Alice', 'Bob'], ['Chris', 'Dana']], [[3, 1], [0, 0]], [
            turn(0, 0, 'hit', { cupIndex: 0 }), turn(0, 1, 'ballsback', { cupIndex1: 1 }),
            turn(0, 0, 'bouncer', { cupIndex1: 2, cupIndex2: 3 }), turn(0, 1, 'trickshot', { catcherIndex: 0 }), turn(0, 0, 'hit', { cupIndex: 4 }),
            turn(1, 0, 'airball'), turn(1, 1, 'owncup', { cups: [5] }),
        ]);
        const [alice, bob, chris, dana] = getTurnStats(game, game.turns!, [[3, 1], [0, 0]]);
        expect(alice).toMatchObject({ throws: 3, hits: 3, bouncers: 1, trickshotCatches: 1, trickshotHits: 1, bestStreak: 2, points: 3 });
        expect(bob).toMatchObject({ throws: 2, hits: 1, misses: 1, ballsBacks: 1 });
        expect(chris).toMatchObject({ throws: 1, airballs: 1 });
        expect(dana).toMatchObject({ throws: 0, ownCups: 1 });
    });

    it('zaehlt einen Airball beim Trickshot nicht als Wurf und nicht fuer die Shots', () => {
        const turns = [
            turn(0, 1, 'trickshot', { catcherIndex: 0 }), turn(0, 0, 'airball'),    // Trickshot ins Leere
            turn(0, 1, 'airball'),                                                  // normaler Airball
        ];
        const game = match([['Alice', 'Bob'], ['Chris']], [[0, 0], [0]], turns);
        const [alice, bob] = getTurnStats(game, turns, [[0, 0], [0]]);
        expect(alice).toMatchObject({ throws: 0, airballs: 0, trickshotCatches: 1 });
        expect(bob).toMatchObject({ throws: 2, misses: 1, airballs: 1 });
        expect(countAirballs(turns, 0)).toBe(1);
        expect(isTrickshotAirball(turns[1], turns[0])).toBe(true);
        expect(isTrickshotAirball(turns[2], turns[1])).toBe(false);
    });

    it('fasst alle Knecht-Spiele eines Spielers zusammen und ignoriert Spiele ohne Verlauf', () => {
        const games = [
            match([['Alice'], ['Chris']], [[10], [4]], [turn(0, 0, 'hit', { cupIndex: 0 }), turn(0, 0, 'bomb', { cupIndex1: 0, cupIndex2: 1 }), turn(1, 0, 'miss')]),
            match([['Chris'], ['alice']], [[10], [6]], [turn(1, 0, 'miss'), turn(1, 0, 'hit', { cupIndex: 3 }), turn(0, 0, 'deathcup', { cups: [1, 2] })]),
            match([['Alice'], ['Chris']], [[10], [0]], []),
        ];
        const stats = getKnechtCareerStats(games, 'Alice')!;
        expect(stats).toMatchObject({ games: 2, wins: 1, points: 16, throws: 4, hits: 3, bombs: 1, bestStreak: 2 });
        expect(getKnechtCareerStats(games, 'Niemand')).toBeNull();
    });

    it('verkraftet alte Knecht-Spiele, deren Nullwurf, Airball und Trickshot keine data haben', () => {
        const legacy = (teamIndex: number, playerIndex: number, type: Turn['type']): Turn => ({ teamIndex, playerIndex, type, time: 0 } as unknown as Turn);
        const game = match([['Alice'], ['Chris']], [[10], [3]], [
            legacy(0, 0, 'miss'), legacy(0, 0, 'airball'), legacy(1, 0, 'trickshot'), turn(1, 0, 'hit', { cupIndex: 2 }), legacy(0, 0, 'lastCup'),
        ]);
        const stats = getKnechtCareerStats([game], 'Alice')!;
        expect(stats).toMatchObject({ games: 1, wins: 1, throws: 3, hits: 1, misses: 1, airballs: 1, lastCups: 1 });
        expect(game.turns!.map(getTurnCups)).toEqual([0, 0, 0, 1, 1]);
    });

    it('teilt eine Bombe je zur Haelfte auf beide Werfer auf', () => {
        const bomb = (first: Turn, second: Turn, between: Turn[] = []) => getTurnHits([turn(1, 0, 'miss'), first, ...between, second]);
        expect(bomb(turn(0, 0, 'hit', { cupIndex: 4 }), turn(0, 1, 'bomb', { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2 }))).toEqual([0, 1.5, 1.5]);
        // Bouncer-Becher extra geht an den, der gebounct hat
        expect(bomb(turn(0, 0, 'hit', { cupIndex: 4 }), turn(0, 1, 'bomb', { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2, cupIndex4: 5, bouncer: true }))).toEqual([0, 1.5, 2.5]);
        expect(bomb(turn(0, 0, 'bouncer', { cupIndex1: 4, cupIndex2: 3 }), turn(0, 1, 'bomb', { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2 }))).toEqual([0, 2.5, 1.5]);
        // Eigener Becher des Gegners zwischen den Baellen
        expect(bomb(turn(0, 0, 'hit', { cupIndex: 4 }), turn(0, 1, 'bomb', { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2 }), [turn(1, 1, 'owncup', { cups: [7] })])).toEqual([0, 1.5, 1, 1.5]);
        // Erster Ball nicht im Verlauf: Becher wie bisher
        expect(getTurnHits([turn(0, 1, 'bomb', { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2 })])).toEqual([2]);
    });

    it('merkt sich die laengste Serie eigener Wuerfe ohne Treffer', () => {
        const turns = [
            turn(0, 0, 'miss'), turn(0, 0, 'airball'), turn(0, 0, 'hit', { cupIndex: 0 }),
            turn(0, 0, 'miss'), turn(0, 0, 'miss'), turn(0, 0, 'miss'), turn(0, 0, 'hit', { cupIndex: 1 }),
        ];
        const game = match([['Alice'], ['Chris']], [[2], [0]], turns);
        expect(getTurnStats(game, turns, [[2], [0]])[0].longestDrought).toBe(3);
    });
});
