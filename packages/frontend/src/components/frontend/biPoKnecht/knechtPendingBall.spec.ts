import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { effectScope } from 'vue';

// biPoSound liest localStorage beim Laden des Moduls
vi.hoisted(() => { globalThis.localStorage?.setItem('bipo_knecht_muted', 'true'); });

import { AFTER_HOLD_GRACE_MS, AFTER_HOLD_MS, type BallContact } from './knechtBallPath';
import { animationLevel, setAnimationLevel } from './knechtAnimations';
import { useBiPoKnecht } from './useBiPoKnecht';
import { cleanTurns } from '../../../../../backend/src/util/ballDetails';

const team = (...names: string[]): Team => ({ _id: 'placeholder', players: names.map(name => ({ _id: 'placeholder', name, score: 0 })) });
const createGame = (first = team('Alice', 'Bob'), second = team('Charlie', 'David')) => {
    const game = useBiPoKnecht({ _id: 'placeholder', team1: first, team2: second });
    game.start(0);
    return game;
};
const rim = (cup: number, angle = 0): BallContact => ({ kind: 'rim', cup, angle });
const table: BallContact = { kind: 'table', spot: { x: .5, y: -1 } };
const TIMEOUT = AFTER_HOLD_MS + AFTER_HOLD_GRACE_MS;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

describe('Wohin danach?', () => {
    it('Kante und nichts weiter = nach Ablauf genau ein Nullwurf, mit Zeit und Werfer des Wurfs', () => {
        const game = createGame();
        game.selectPlayer(1);
        game.placeBall(rim(4, 90), 999_000);
        expect(game.actions.value).toHaveLength(0);
        vi.advanceTimersByTime(TIMEOUT - 1);
        expect(game.actions.value).toHaveLength(0);
        vi.advanceTimersByTime(1);
        expect(game.actions.value).toMatchObject([{ player: 1, outcome: 'miss', time: 999_000, edge: { cup: 4, side: 'rechts', count: 1 } }]);
        vi.advanceTimersByTime(TIMEOUT * 3);
        expect(game.actions.value).toHaveLength(1);
    });

    it('Kante, dann Becher = Treffer ueber die Kante, der Countdown traegt nichts nach', () => {
        const game = createGame();
        game.placeBall(rim(4));
        expect(game.tapCup(5)).toBe(true);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.state.value.turns).toHaveLength(1);
        expect(game.state.value.turns[0]).toMatchObject({ type: 'hit', data: { cupIndex: 5, edge: { cup: 4 } } });
    });

    it('Tisch, dann Becher = Bouncer mit Zusatzbecher und Aufprallstelle', () => {
        const game = createGame();
        game.placeBall(table);
        game.tapCup(4);
        expect(game.pick.value).toMatchObject({ bouncer: true, needed: 1 });
        vi.advanceTimersByTime(TIMEOUT * 2);                    // in Ruhe waehlen
        expect(game.actions.value).toHaveLength(0);
        game.tapCup(9);
        expect(game.state.value.turns).toMatchObject([{ type: 'bouncer', data: { cupIndex1: 4, cupIndex2: 9, bounceSpot: { x: .5, y: -1 } } }]);
    });

    it('Bombenbecher: Kante daran, dann rein = Bombe', () => {
        const game = createGame();
        game.tapCup(4);
        expect(game.placeBall(rim(4, 45))).toBe(true);
        game.tapCup(4);
        expect(game.pick.value).toMatchObject({ type: 'bomb', needed: 2 });
        game.tapCup(0);
        game.tapCup(1);
        expect(game.state.value.turns[1]).toMatchObject({ type: 'bomb', playerIndex: 1, data: { edge: { cup: 4, angle: 45 } } });
    });

    it('zweite Kante, dann Tisch = Nullwurf an der Doppelkante mit Landestelle', () => {
        const game = createGame();
        game.placeBall(rim(2));
        game.placeBall(rim(5, 180));
        game.throwMiss('miss', { spot: { x: 2, y: 3 }, edge: { cup: 9, side: 'links' } });
        expect(game.actions.value).toMatchObject([{ outcome: 'miss', spot: { x: 2, y: 3 }, edge: { cup: 2, count: 2 } }]);
    });

    it('Airball-Zone danach = "Vom Tisch", kein Airball', () => {
        const game = createGame();
        game.placeBall(rim(2));
        game.throwMiss('airball', { side: 'links' });
        expect(game.actions.value).toMatchObject([{ outcome: 'miss', offTable: true, edge: { cup: 2 } }]);
        expect(game.catchOffer.value).toBeNull();
    });

    it('Trickshot = gefangen, nur ein Eintrag', () => {
        const game = createGame();
        game.placeBall(table);
        game.catchBall(1);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.state.value.turns).toMatchObject([{ type: 'trickshot', playerIndex: 0, data: { catcherIndex: 1, spot: { x: .5, y: -1 } } }]);
        expect(game.selectedPlayer.value).toBe(1);
    });

    it('Rueckgaengig nimmt nur den Ball vom Feld', () => {
        const game = createGame();
        game.throwMiss('miss');
        game.placeBall(rim(3));
        game.undo();
        expect(game.pendingBall.value).toBeNull();
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.actions.value).toHaveLength(1);
    });

    it('Countdown steht bei Finger, Pause und Menue und laeuft danach von vorne', () => {
        const game = createGame();
        game.placeBall(rim(3));
        vi.advanceTimersByTime(AFTER_HOLD_MS - 100);
        game.holdPending('finger', true);
        game.holdPending('overlay', true);
        expect(game.pendingCountdown.value).toBeNull();
        vi.advanceTimersByTime(60_000);
        game.holdPending('finger', false);
        vi.advanceTimersByTime(60_000);
        expect(game.actions.value).toHaveLength(0);
        game.holdPending('overlay', false);
        vi.advanceTimersByTime(TIMEOUT - 1);
        expect(game.actions.value).toHaveLength(0);
        vi.advanceTimersByTime(1);
        expect(game.actions.value).toHaveLength(1);
    });

    it('anderer Spieler gewaehlt: der Ball davor ist sofort weg und zaehlt fuer seinen Werfer', () => {
        const game = createGame();
        game.placeBall(rim(3));
        game.selectPlayer(1);
        expect(game.actions.value).toMatchObject([{ player: 0, outcome: 'miss' }]);
        game.tapCup(6);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.actions.value).toMatchObject([{ player: 0 }, { player: 1, outcome: 'hit', cup: 6 }]);
    });

    it('Wurf direkt nach dem Ablauf gehoert dem naechsten Werfer', () => {
        const game = createGame();
        game.placeBall(rim(3));
        vi.advanceTimersByTime(TIMEOUT);
        game.tapCup(3);
        expect(game.actions.value).toMatchObject([{ player: 0, outcome: 'miss' }, { player: 1, outcome: 'hit', cup: 3 }]);
        expect(game.actions.value[1]).not.toHaveProperty('edge');
    });

    it('Seite verlassen: nichts wird nachgetragen', () => {
        const scope = effectScope();
        const game = scope.run(() => createGame())!;
        game.placeBall(rim(3));
        scope.stop();
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.actions.value).toHaveLength(0);
    });

    it('anderes Handy: Wurf des Mitspielers laesst den Ball liegen, Wurf desselben Spielers oder Rueckgaengig verwirft ihn', () => {
        const mate = createGame();
        mate.selectPlayer(1);
        mate.tapCup(7);

        const game = createGame();
        game.placeBall(rim(3));
        expect(game.syncActions(copy(mate.actions.value))).toBeNull();
        expect(game.pendingBall.value).toMatchObject({ player: 0 });
        vi.advanceTimersByTime(TIMEOUT);
        expect(game.actions.value).toMatchObject([{ player: 1, cup: 7 }, { player: 0, outcome: 'miss' }]);

        const same = createGame();
        same.throwMiss('miss');
        const other = createGame();
        other.placeBall(rim(3));
        other.syncActions(copy(same.actions.value));
        expect(other.pendingBall.value).toBeNull();
        other.placeBall(rim(3));
        other.syncActions([]);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(other.actions.value).toHaveLength(0);
    });

    it('Handy traegt nicht mehr fuer den Werfer ein: Ball verworfen', () => {
        const game = createGame();
        game.placeBall(rim(3));
        game.setInputFilter((_, player) => player === 1);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.actions.value).toHaveLength(0);
    });

    it('eigener Becher waehrenddessen: erst ist der Ball weg, dann der Becher; kein Re-Rack', () => {
        const game = createGame();
        game.placeBall(rim(3));
        expect(game.reRack()).toBe(false);
        game.ownCup(0, 0, [2]);
        vi.advanceTimersByTime(TIMEOUT * 2);
        expect(game.state.value.turns.map(entry => entry.type)).toEqual(['miss', 'owncup']);
    });

    it('kein Halten an abgeraeumten Bechern oder waehrend der Becherauswahl', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.tapCup(0); game.throwMiss('miss'); game.throwMiss('miss'); game.throwMiss('miss');
        expect(game.placeBall(rim(0))).toBe(false);
        game.placeBall({ kind: 'table', spot: { x: 0, y: -1 } });
        game.tapCup(1);
        expect(game.placeBall(rim(2))).toBe(false);
    });

    it('Kante, Tisch, dieselbe Kante: die ganze Folge steht in der richtigen Reihenfolge am Wurf', () => {
        const touches = [{ cup: 4, angle: 90 }, { x: .5, y: -1 }, { cup: 4, angle: 10 }];
        const place = (game: ReturnType<typeof createGame>) => { game.placeBall(rim(4, 90)); game.placeBall(table); game.placeBall(rim(4, 10)); };
        const lost = createGame();
        place(lost);
        vi.advanceTimersByTime(TIMEOUT);
        expect(lost.state.value.turns[0]).toMatchObject({ type: 'miss', data: { touches, spot: { x: .5, y: -1 }, edge: { cup: 4, count: 2 } } });

        const inside = createGame();
        place(inside);
        inside.tapCup(5);
        inside.tapCup(0);
        expect(inside.state.value.turns[0]).toMatchObject({ type: 'bouncer', data: { cupIndex1: 5, cupIndex2: 0, touches } });
        expect(cleanTurns(copy(inside.state.value.turns))).toEqual(copy(inside.state.value.turns));
        expect(cleanTurns([{ type: 'miss', data: { touches: [{ cup: 12, angle: 0 }] } }])).toEqual([{ type: 'miss', data: {} }]);
    });

    it('eigene Karte angetippt: der Ball ist sofort weg', () => {
        const game = createGame();
        game.placeBall(rim(3));
        game.takeBall(0);
        expect(game.actions.value).toMatchObject([{ player: 0, outcome: 'miss' }]);
        expect(game.selectedPlayer.value).toBe(1);
    });

    it('nur der letzte Ball des Zugs uebergibt an das andere Team', () => {
        const game = createGame();
        game.placeBall(rim(3));
        expect(game.pendingEndsTurn.value).toBe(false);
        game.throwMiss('miss');
        game.placeBall(rim(3));
        expect(game.pendingEndsTurn.value).toBe(true);
    });

    it('Animation nach dem Countdown oder dem Wurf eines anderen Handys faengt keinen Tipp ab', () => {
        const before = animationLevel.value;
        setAnimationLevel('all');
        const game = createGame();
        game.placeBall(rim(3));
        vi.advanceTimersByTime(TIMEOUT);
        expect(game.celebration.value).not.toBeNull();
        expect(game.celebrationGuard.value).toBe(false);
        game.tapCup(5);
        expect(game.celebrationGuard.value).toBe(true);
        const other = createGame();
        other.syncActions(copy(game.actions.value));
        expect(other.celebration.value).not.toBeNull();
        expect(other.celebrationGuard.value).toBe(false);
        setAnimationLevel(before);
    });

    it('anderes Handy: Wurf des Mitspielers bricht die eigene Becherwahl nicht ab', () => {
        const mate = createGame();
        mate.selectPlayer(1);
        mate.throwMiss('miss');
        const game = createGame();
        game.placeBall({ kind: 'table', spot: { x: 0, y: -1 } });
        game.tapCup(4);
        expect(game.syncActions(copy(mate.actions.value))).toBeNull();
        expect(game.pick.value).toMatchObject({ cup: 4, needed: 1 });
        game.tapCup(9);
        expect(game.actions.value).toMatchObject([{ player: 1, outcome: 'miss' }, { player: 0, outcome: 'hit', cup: 4, extraCups: [9] }]);
    });

    it('meldet die Landestelle des Nullwurfs, aber keine gehaltene Kante', () => {
        const game = createGame();
        game.throwMiss('miss', { spot: { x: 1, y: 0 } });
        expect(game.missFlash.value).toMatchObject({ rackTeam: 1, spot: { x: 1, y: 0 } });

        const held = createGame();
        held.throwMiss('miss', { spot: { x: 1, y: 0 }, edge: { cup: 2, side: 'rechts', angle: 90, contacts: [{ cup: 2, angle: 90 }], count: 1 } });
        expect(held.missFlash.value).toBeNull();
    });
});
