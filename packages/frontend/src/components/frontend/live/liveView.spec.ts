import { describe, expect, it } from 'vitest';
import { getStandingCups, replay, type KnechtAction } from '@/components/frontend/biPoKnecht/knechtEngine';
import type { LiveGame } from '@/components/frontend/biPoKnecht/knechtLive';
import { getLiveMatchFormation, getLiveView, getRackFormation } from './liveView';

const team = (name: string): Team => ({ _id: 'placeholder', players: [{ _id: 'placeholder', name, score: 0 }] });
// 1 gegen 1: Team 1 trifft die Becher der Reihe nach, je Zug einen, alles andere geht daneben
const play = (cups: number[]) => {
    const actions: KnechtAction[] = [];
    const state = () => replay({ playerCounts: [1, 1], startTeamIndex: 0 }, actions).state;
    const miss = () => actions.push({ type: 'throw', player: 0, outcome: 'miss', time: actions.length });
    cups.forEach(cup => {
        while (state().activeTeamIndex !== 0 || state().round.ballsDone !== 0) miss();
        actions.push({ type: 'throw', player: 0, outcome: 'hit', cup, time: actions.length });
        miss();
    });
    while (state().activeTeamIndex !== 0) miss();
    return { actions, state };
};

describe('Formation auf der Live-Seite', () => {
    it('nennt die Formation, solange die Becher so stehen', () => {
        expect(getRackFormation(play([]).state(), 1)).toBeNull();
        expect(getRackFormation(play([4]).state(), 1)?.name).toBe('Arschlochbecher');
        expect(getRackFormation(play([4]).state(), 0)).toBeNull();
        expect(getRackFormation(play([4, 0]).state(), 1)).toBeNull();
    });

    it('nennt die Merkel-Raute nur geworfen, nicht nach dem Re-Rack', () => {
        const thrown = play([3, 5, 6, 7, 8, 9]).state();
        expect(getRackFormation(thrown, 1)?.name).toBe('Merkel-Raute');
        const game = play([0, 1, 2, 3, 4, 5]);
        expect(getRackFormation(game.state(), 1)?.name).toBe('Berliner Mauer');
        game.actions.push({ type: 'reRack', time: 999 });
        expect(getStandingCups(game.state().racks[1])).toEqual([0, 1, 2, 4]);
        expect(getRackFormation(game.state(), 1)).toBeNull();
    });

    it('nennt Mirror Match nicht direkt nach einem Re-Rack', () => {
        const base = play([]).state();
        const state = { ...base, racks: base.racks.map(rack => ({ ...rack, hit: [3, 4, 5, 6, 7, 8, 9] })) as typeof base.racks };
        expect(getLiveMatchFormation(state)).toBe('mirror-match');
        expect(getLiveMatchFormation({ ...state, markers: [{ kind: 'reRack', teamIndex: 0, afterTurnIndex: 0, time: 0 }] })).toBeNull();
    });

    it('zaehlt die stehenden Becher fuer die Live-Karte', () => {
        const live = { id: 'x', match: { _id: 'x', team1: team('Alice'), team2: team('Bob') }, startTeamIndex: 0, startedAt: 1, actions: play([4, 0]).actions } as unknown as LiveGame;
        expect(getLiveView(live).standing).toEqual([10, 8]);
        expect(getLiveView({ ...live, startTeamIndex: null, actions: [] }).standing).toBeNull();
    });
});
