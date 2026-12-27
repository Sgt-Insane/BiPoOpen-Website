import { describe, expect, it } from 'vitest';
import { filterThrows, getHeatBlobs, getHeatOpacity, getHitCounts, getMissTendency, getPlayerThrows, isOnMap, type ThrowFilter } from './playerHeatmap';
import { CUP_SPOTS, ROW_STEP } from '@/components/frontend/biPoKnecht/knechtQuadrants';

const turn = (teamIndex: number, type: Turn['type'], data: unknown = null, playerIndex = 0): Turn =>
    ({ teamIndex, playerIndex, type, data: data as Turn['data'], time: 0 });
const match = (turns: Turn[], time = 0, knechtRules: number | null = 2): Match => ({
    _id: 'm', time, knechtRules,
    team1: { players: [{ name: 'Anna', score: 0 }, { name: 'Cleo', score: 0 }] },
    team2: { players: [{ name: 'Ben', score: 0 }] },
    turns,
} as unknown as Match);
const ALL: ThrowFilter = { recent: false, standing: 'all', kind: 'all' };

describe('getPlayerThrows', () => {
    it('zaehlt Treffer nach Becher, nur vom gesuchten Spieler', () => {
        const throws = getPlayerThrows([match([turn(0, 'hit', { cupIndex: 0 }), turn(0, 'hit', { cupIndex: 7 }, 1), turn(1, 'hit', { cupIndex: 2 }), turn(0, 'hit', { cupIndex: 4 })])], 'anna');
        expect(getHitCounts(throws)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
    });

    it('zaehlt bei Bouncer und Bombe nur den getroffenen Becher', () => {
        const throws = getPlayerThrows([match([
            turn(0, 'bouncer', { cupIndex1: 3, cupIndex2: 9, bounceSpot: { x: .5, y: -1 } }),
            turn(1, 'miss'),
            turn(0, 'hit', { cupIndex: 5 }, 1),
            turn(0, 'bomb', { cupIndex1: 5, cupIndex2: 0, cupIndex3: 1 }),
        ])], 'Anna');
        expect(throws.map(entry => [entry.cup, entry.kind])).toEqual([[3, 'bouncer'], [5, 'direct']]);
        expect(throws[0].spot).toEqual({ x: .5, y: -1 });
    });

    it('nimmt beim Fehlwurf die erste Beruehrung', () => {
        const edge = { cup: 0, side: 'vorne', angle: 0 };
        const [table, rim, onlyEdge] = getPlayerThrows([match([
            turn(0, 'miss', { spot: { x: 1, y: -1 }, edge, touches: [{ x: 1, y: -1 }, { cup: 0, angle: 0 }] }),
            turn(0, 'miss', { spot: { x: 1, y: -1 }, edge, touches: [{ cup: 0, angle: 90 }, { x: 1, y: -1 }] }),
            turn(0, 'miss', { edge }),
        ])], 'Anna');
        expect(table.spot).toEqual({ x: 1, y: -1 });
        expect(rim.spot!.x).toBeCloseTo(.5);
        expect(rim.spot!.y).toBeCloseTo(0);
        expect(onlyEdge).toMatchObject({ kind: 'edge', spot: { x: 0, y: -.5 } });
    });

    it('rechnet Stellen aus alten Spielen auf die heutigen Becherabstaende um', () => {
        // Mitte von Becher 5 lag frueher zwei Reihen zu je 1,14 hinter Becher 1
        const [entry] = getPlayerThrows([match([turn(0, 'miss', { spot: { x: 0, y: 2.28 } })], 0, null)], 'Anna');
        expect(entry.spot!.y).toBeCloseTo(2 * ROW_STEP);
        expect(entry.spot!.y).toBeCloseTo(CUP_SPOTS[4].y);
    });

    it('zaehlt alte Spiele ohne Re-Racks mit, aber ohne Becherzahl', () => {
        const old = match([turn(0, 'hit', { cupIndex: 0 }), turn(0, 'hit', { cupIndex: 0 }), turn(1, 'owncup', { cups: [3] })], 0, null);
        const throws = getPlayerThrows([old], 'Anna');
        expect(getHitCounts(throws)[0]).toBe(2);
        expect(filterThrows(throws, { ...ALL, standing: 'many' })).toHaveLength(0);
        expect(getPlayerThrows([old], 'Ben')).toEqual([]);
    });

    it('laesst Fehlwuerfe ohne Stelle weg, Airballs nicht', () => {
        const throws = getPlayerThrows([match([turn(0, 'miss'), turn(0, 'miss', { spot: { x: null, y: 1 } }), turn(0, 'airball', { side: 'links' })])], 'Anna');
        expect(throws).toEqual([{ game: 0, standing: 10, result: 'airball', kind: 'direct', side: 'links' }]);
    });
});

describe('filterThrows', () => {
    it('begrenzt auf die letzten zehn Spiele, egal in welcher Reihenfolge sie kommen', () => {
        const games = [3, 12, 1, 7, 9, 2, 11, 5, 8, 10, 4, 6].map(time => match([turn(0, 'hit', { cupIndex: time <= 2 ? 9 : 0 })], time));
        const counts = getHitCounts(filterThrows(getPlayerThrows(games, 'Anna'), { ...ALL, recent: true }));
        expect([counts[0], counts[9]]).toEqual([10, 0]);
    });

    it('filtert nach stehenden Bechern und Wurfart zusammen', () => {
        const throws = getPlayerThrows([match([
            ...[9, 8, 7].map(cup => turn(0, 'hit', { cupIndex: cup })),
            turn(0, 'miss', { spot: { x: 0, y: 0 } }),
            turn(0, 'hit', { cupIndex: 6 }),
            turn(0, 'miss', { edge: { cup: 0, side: 'vorne' } }),
            turn(0, 'miss', { spot: { x: 0, y: 0 } }),
        ])], 'Anna');
        expect(filterThrows(throws, { ...ALL, standing: 'some' }).map(entry => entry.kind)).toEqual(['edge', 'direct']);
        expect(filterThrows(throws, { ...ALL, standing: 'some', kind: 'edge' })).toHaveLength(1);
        expect(filterThrows(throws, { ...ALL, standing: 'many' })).toHaveLength(5);
    });
});

describe('Karte', () => {
    const misses = (count: number, x: number, y: number) => getPlayerThrows([match(Array.from({ length: count }, () => turn(0, 'miss', { spot: { x, y } })))], 'Anna');

    it('nennt eine Tendenz erst ab 15 Stellen und nur, wenn sie deutlich ist', () => {
        expect(getMissTendency(misses(14, -1, -1))).toBeNull();
        expect(getMissTendency(misses(15, -1, -1))).toBe('Fehlwürfe meist zu kurz und zu weit links');
        expect(getMissTendency([...misses(10, -1, -1), ...misses(10, 1, 4)])).toBe('Fehlwürfe verteilen sich gleichmäßig');
    });

    it('bleibt bei vielen Wuerfen an der dichtesten Stelle gleich kraeftig', () => {
        const total = (count: number) => 1 - Math.pow(1 - getHeatOpacity(Array(count).fill({ x: 0, y: 0 })), count);
        expect(total(20)).toBeCloseTo(.9);
        expect(total(2000)).toBeCloseTo(.9);
    });

    it('fasst fast gleiche Stellen zu einem Fleck zusammen', () => {
        const blobs = getHeatBlobs([...Array(30).fill({ x: .01, y: 0 }), { x: 2, y: 1 }]);
        expect(blobs).toHaveLength(2);
        expect(blobs[0].opacity).toBeGreaterThan(blobs[1].opacity * 5);
    });

    it('zeigt alle Becher und den Tisch davor', () => {
        expect(CUP_SPOTS.every(isOnMap)).toBe(true);
        expect(isOnMap({ x: 0, y: -1.5 })).toBe(true);
        expect(isOnMap({ x: 0, y: 4 })).toBe(false);
    });
});
