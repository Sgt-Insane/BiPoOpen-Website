import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { getAllowedThrowers, getPlayerOpenThrows, getStandingCups, isOffTable, KNECHT_RULES, replay } from './knechtEngine';
import { useBiPoKnecht } from './useBiPoKnecht';

// Zufaellige Eingaben am Spielgeraet (Tippen, Halten, Fangen, Rueckgaengig, Ablauf des Rings): kein Wurf geht verloren oder
// zaehlt doppelt, es gibt immer einen Werfer, und das Spiel ist nach jedem Schritt aus seinen Aktionen nachspielbar.

const SEEDS = 12;
const MAX_STEPS = 300;

const makeRandom = (seed: number) => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const makeTeam = (letter: string, size: number): Team =>
    ({ _id: 'placeholder', players: Array.from({ length: size }, (_, i) => ({ _id: 'placeholder', name: letter + i, score: 0 })) });

beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

const playRandomGame = (size: number, knechtRules: number | undefined, seed: number) => {
    const random = makeRandom(seed);
    const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
    const game = useBiPoKnecht({ _id: 'placeholder', team1: makeTeam('a', size), team2: makeTeam('b', size), ...(knechtRules && { knechtRules }) } as Match);
    game.start(seed % 2);

    for (let step = 0; step < MAX_STEPS && !game.isOver.value; step++) {
        vi.advanceTimersByTime(100 + Math.floor(random() * 900));
        const where = `Spiel ${seed}, Schritt ${step}`;
        const before = game.actions.value;
        const state = game.state.value;
        const wasPending = !!game.pendingBall.value;
        // Ein offener Ball gehoert zum naechsten Tipp: genau ein Wurf mehr, egal ob gehalten wurde
        const expectOneMore = () => expect(game.actions.value.length, where).toBe(before.length + 1);
        const roll = random();

        if (game.pick.value) {
            const { candidates, chosen } = game.pick.value;
            if (roll < .1) { game.cancelPick(); expect(game.actions.value, where).toBe(before); }
            else game.tapCup(pick(candidates.filter(cup => !chosen.includes(cup))));
        } else if (roll < .33) {
            game.tapCup(pick([...game.hittableCups.value]));
            if (!game.pick.value) expectOneMore();
        } else if (roll < .5) {
            game.throwMiss('miss', { spot: { x: 1, y: 2 } });
            expectOneMore();
            expect(game.catchOffer.value, where).not.toBeNull();
        } else if (roll < .58) {
            const offTable = game.offTableZone.value;
            game.throwMiss('airball');
            expectOneMore();
            expect(game.catchOffer.value, where).toBeNull();
            expect(isOffTable(game.state.value.turns.at(-1)!), where).toBe(offTable);
        } else if (roll < .76) {
            const rack = state.racks[1 - state.activeTeamIndex];
            game.placeBall(random() < .6 ? { kind: 'rim', cup: pick(getStandingCups(rack)), angle: 10 } : { kind: 'table', spot: { x: 1, y: 1 } });
            expect(game.actions.value, where).toBe(before);
        } else if (roll < .86 && game.catchOffer.value) {
            const { team } = game.catchOffer.value;
            game.catchBall(Math.floor(random() * size));
            expect(game.actions.value.length, where).toBe(before.length + (wasPending ? 1 : 0));
            expect(game.state.value.activeTeamIndex, where).toBe(team);
            expect(game.offTableZone.value, where).toBe(true);
            if (random() < .4) {
                game.undo();
                if (!wasPending) expect(game.actions.value, where).toEqual(before);
                expect(game.catchOffer.value, where).not.toBeNull();
            }
        } else if (roll < .92 && game.canUndo.value) {
            game.undo();
            if (wasPending) expect(game.actions.value, where).toBe(before);
        } else {
            vi.advanceTimersByTime(3000);
            expect(game.pendingBall.value, where).toBeNull();
            expect(game.actions.value.length, where).toBe(before.length + (wasPending ? 1 : 0));
        }

        const after = game.state.value;
        const replayed = replay(game.config.value, game.actions.value);
        expect(replayed.error, where).toBeNull();
        expect(replayed.state, where).toEqual(after);
        if (game.isOver.value) break;
        const allowed = getAllowedThrowers(after);
        expect(allowed, where).toContain(game.selectedPlayer.value);
        // Neue Reihenfolge: wer in einer Zusatzrunde werfen darf, hat dafuer auch ein Symbol
        const isExtraRound = after.round.ballsBack || after.round.fireRun || after.nachwurfTeamIndex !== null;
        if (knechtRules && isExtraRound && !after.decider && !after.round.current?.resolved)
            allowed.forEach(player => expect(getPlayerOpenThrows(after, after.activeTeamIndex, player).length, where).toBeGreaterThan(0));
    }
};

describe('Zufaellige Spiele', () => {
    it.each([[1, KNECHT_RULES], [2, KNECHT_RULES], [3, KNECHT_RULES], [4, KNECHT_RULES], [2, undefined]])('Teams zu %i, Regelversion %s', (size, knechtRules) => {
        for (let seed = 1; seed <= SEEDS; seed++) {
            const scope = effectScope();
            scope.run(() => playRandomGame(size, knechtRules, seed));
            scope.stop();
        }
    }, 60000);
});
