import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';

// biPoSound liest localStorage beim Laden des Moduls
vi.hoisted(() => { globalThis.localStorage?.setItem('bipo_knecht_muted', 'true'); });

import { cleanActions, cleanTurns } from '../../../../../backend/src/util/ballDetails';
import { AFTER_HOLD_GRACE_MS, AFTER_HOLD_MS } from './knechtBallPath';
import { planEdit } from './knechtEditRepair';
import { replay, type KnechtAction } from './knechtEngine';
import { keepTiming } from './knechtTurnClock';
import KnechtPlayers from './KnechtPlayers.vue';
import { useBiPoKnecht, type BiPoKnechtGame } from './useBiPoKnecht';

const team = (...names: string[]): Team => ({ _id: 'placeholder', players: names.map(name => ({ _id: 'placeholder', name, score: 0 })) });
const createGame = (first = team('Alice', 'Bob'), second = team('Charlie', 'David')) => {
    const game = useBiPoKnecht({ _id: 'placeholder', team1: first, team2: second });
    game.start(0);
    return game;
};
const wait = (ms: number) => vi.advanceTimersByTime(ms);
const lastTiming = (game: BiPoKnechtGame) => game.state.value.turns.at(-1)!.timing;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

describe('Zugzeit', () => {
    it('misst je Spieler vom Antippen bis zum Wurf, beide gleichzeitig, dazu den Abstand', () => {
        const game = createGame();
        game.takeBall(0);
        wait(2000);
        game.takeBall(1);
        expect(game.heldBalls.value).toHaveLength(2);
        wait(1000);
        game.takeBall(0);                       // nur wieder ausgewaehlt, die Uhr laeuft weiter
        expect(game.selectedPlayer.value).toBe(0);
        wait(1000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 4000 });
        wait(3000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 5000, gap: 3000 });
        expect(game.heldBalls.value).toHaveLength(0);
    });

    it('schaetzt ohne Antippen ab dem Ende des Zugs davor, beim allerersten Wurf gar nicht', () => {
        const game = createGame();
        game.throwMiss('miss');
        expect(lastTiming(game)).toBeUndefined();
        wait(1000);
        game.throwMiss('miss');
        wait(9000);
        game.throwMiss('miss');
        wait(2000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 11000, holdEstimated: true, gap: 2000 });
    });

    it('Werfer erst nach dem Wurf angetippt: keine gemessene Fabelzeit', () => {
        const game = createGame();
        game.takeBall(1);
        wait(400);
        game.throwMiss('miss');
        expect(lastTiming(game)).toBeUndefined();
    });

    it('vergessener Ball gilt nur als geschaetzt', () => {
        const game = createGame();
        game.takeBall(0);
        wait(10 * 60 * 1000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 600_000, holdEstimated: true });
    });

    it('zaehlt bis zum Finger auf dem Feld, nicht bis zur Becherwahl oder zum Ablauf der 2 Sekunden', () => {
        const game = createGame();
        game.takeBall(0);
        wait(3000);
        game.placeBall({ kind: 'table', spot: { x: 0, y: -1 } }, Date.now() - 100);
        game.tapCup(4);
        wait(8000);
        expect(game.getHeldMs(game.heldBalls.value[0], Date.now())).toBe(2900);
        game.tapCup(9);
        expect(game.actions.value[0]).toMatchObject({ time: 1_002_900, timing: { hold: 2900 } });

        game.takeBall(1);
        wait(2000);
        game.placeBall({ kind: 'rim', cup: 1, angle: 0 }, Date.now());
        wait(AFTER_HOLD_MS + AFTER_HOLD_GRACE_MS);
        expect(lastTiming(game)).toMatchObject({ hold: 2000 });
    });

    it('Pausen zaehlen nicht, die Uhr steht solange', () => {
        const game = createGame();
        game.takeBall(0);
        wait(2000);
        game.setPaused(true);
        wait(60_000);
        expect(game.getHeldMs(game.heldBalls.value[0], Date.now())).toBe(2000);
        game.setPaused(false);
        wait(1000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 3000 });
        game.setPaused(true);
        wait(60_000);
        game.setPaused(false);
        wait(500);
        game.throwMiss('miss');
        expect(lastTiming(game)?.gap).toBe(500);
    });

    it('Rueckgaengig: die Uhr laeuft wieder, der neu eingetragene Wurf ist nur geschaetzt', () => {
        const game = createGame();
        game.takeBall(0);
        wait(3000);
        game.tapCup(4);
        expect(game.heldBalls.value).toHaveLength(0);
        game.undo();
        expect(game.heldBalls.value).toMatchObject([{ player: 0, since: 1_000_000 }]);
        wait(2000);
        game.tapCup(5);
        expect(lastTiming(game)).toEqual({ hold: 5000, holdEstimated: true });
        // Danach wieder ganz normal
        game.takeBall(1);
        wait(2000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 2000, gap: 2000, gapEstimated: true });
    });

    it('Nullwurf wird zum Fang: gleicher Wurf, gleiche Zeit', () => {
        const game = createGame();
        game.takeBall(0);
        wait(3000);
        game.throwMiss('miss');
        wait(1500);
        game.catchBall(1);
        expect(game.actions.value).toMatchObject([{ type: 'trickshot', time: 1_003_000, timing: { hold: 3000 } }]);
        expect(lastTiming(game)).toEqual({ hold: 3000 });
    });

    it('Trickshot: zaehlt ab dem Fang, der eigene Ball des Faengers laeuft weiter', () => {
        const game = createGame();
        game.takeBall(1);
        wait(2000);
        game.selectPlayer(0);
        game.throwMiss('miss');
        game.catchBall(1);
        wait(1500);
        game.throwMiss('miss');                 // Bob wirft den gefangenen Ball
        expect(lastTiming(game)).toEqual({ hold: 1500, holdEstimated: true, gap: 1500 });
        wait(1000);
        game.throwMiss('miss');                 // und dann seinen eigenen
        expect(lastTiming(game)).toEqual({ hold: 4500, gap: 1000 });
    });

    it('On Fire: neu antippen misst neu, sonst geschaetzt ab dem letzten Wurf; der Mitspieler haelt seinen Ball', () => {
        const game = createGame();
        const round = () => { game.selectPlayer(0); game.tapCup(game.state.value.racks[1].hit.length); game.throwMiss('miss'); game.throwMiss('miss'); game.throwMiss('miss'); wait(5000); };
        round();
        round();
        game.takeBall(1);
        game.selectPlayer(0);
        wait(3000);
        game.tapCup(7);
        expect(game.allowedThrowers.value).toEqual([0]);
        expect(game.canTakeBall(1)).toBe(true);
        wait(4000);
        game.tapCup(8);
        expect(lastTiming(game)).toEqual({ hold: 4000, holdEstimated: true, gap: 4000 });
        wait(1000);
        game.takeBall(0);
        wait(2000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 2000, gap: 3000 });
        game.throwMiss('miss');
        expect(lastTiming(game)).toMatchObject({ hold: 10_000 });
        expect(lastTiming(game)?.holdEstimated).toBeUndefined();
    });

    it('Balls Back und neuer Zug: alte Uhren gelten nicht weiter', () => {
        const game = createGame();
        game.takeBall(0);
        wait(2000);
        game.tapCup(4);
        game.takeBall(1);
        wait(2000);
        game.tapCup(5);
        expect(game.state.value.round.ballsBack).toBe(true);
        expect(game.heldBalls.value).toHaveLength(0);
        wait(6000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 6000, holdEstimated: true, gap: 6000 });
    });

    it('1 gegen 1: Karte antippen, waehrend der Ball noch auf dem Feld liegt = er ist weg, der naechste ist in der Hand', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.placeBall({ kind: 'rim', cup: 1, angle: 0 });
        game.takeBall(0);
        expect(game.actions.value).toHaveLength(1);
        expect(game.heldBalls.value).toHaveLength(1);
        game.placeBall({ kind: 'rim', cup: 1, angle: 0 });
        game.takeBall(0);                       // letzter Ball des Zugs: jetzt ist Bob dran
        expect(game.state.value.activeTeamIndex).toBe(1);
        expect(game.heldBalls.value).toHaveLength(0);
    });

    it('1 gegen 1: einmal antippen reicht fuer beide Baelle des Zugs', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.takeBall(0);
        wait(2000);
        game.throwMiss('miss');
        expect(game.heldBalls.value).toMatchObject([{ player: 0, since: 1_002_000 }]);
        wait(3000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 3000, gap: 3000 });
        expect(game.state.value.activeTeamIndex).toBe(1);
        expect(game.heldBalls.value).toHaveLength(0);

        // Auch ohne Antippen: ab dem ersten Wurf laeuft die Uhr. Im Team zu zweit nicht, da waere unklar, wer wirft
        game.throwMiss('miss');
        expect(game.heldBalls.value).toMatchObject([{ team: 1, player: 0 }]);
        const duo = createGame();
        duo.takeBall(0);
        wait(2000);
        duo.throwMiss('miss');
        expect(duo.heldBalls.value).toHaveLength(0);
    });

    it('Pro-Modus: ohne angetippten Spieler laesst sich kein Ball eintragen, auf keinem Weg', () => {
        const game = createGame();
        game.setPlayerRequired(true);
        expect(game.needsPlayer.value).toBe(true);
        expect(game.tapCup(4)).toBe(false);
        expect(game.throwMiss('miss')).toBe(false);
        expect(game.throwMiss('airball')).toBe(false);
        expect(game.placeBall({ kind: 'rim', cup: 1, angle: 0 })).toBe(false);
        expect(game.actions.value).toHaveLength(0);

        game.takeBall(1);
        expect(game.needsPlayer.value).toBe(false);
        wait(2000);
        game.placeBall({ kind: 'rim', cup: 1, angle: 0 });
        expect(game.tapCup(1)).toBe(true);
        expect(game.actions.value).toMatchObject([{ player: 1, outcome: 'hit' }]);
        // Der zweite Werfer muss auch angetippt werden, ein zurueckgeholter Ball nicht
        expect(game.needsPlayer.value).toBe(true);
        game.takeBall(0);
        game.throwMiss('miss');
        game.catchBall(1);
        expect(game.needsPlayer.value).toBe(false);
        expect(game.throwMiss('miss')).toBe(true);
    });

    it('Pro-Modus allein im Team: nur den ersten Ball des Zugs antippen', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.setPlayerRequired(true);
        expect(game.throwMiss('miss')).toBe(false);
        game.takeBall(0);
        game.throwMiss('miss');
        expect(game.needsPlayer.value).toBe(false);
        expect(game.throwMiss('miss')).toBe(true);
        expect(game.state.value.activeTeamIndex).toBe(1);
        expect(game.needsPlayer.value).toBe(true);
    });

    it('Rueckgaengig nimmt eine gerade gestartete Uhr zurueck, danach erst den Wurf davor', () => {
        const game = createGame();
        game.takeBall(0);
        expect(game.canUndo.value).toBe(true);
        game.undo();
        expect(game.heldBalls.value).toHaveLength(0);
        expect(game.canUndo.value).toBe(false);

        game.takeBall(0);
        wait(2000);
        game.throwMiss('miss');
        game.takeBall(1);
        game.undo();
        expect(game.heldBalls.value).toHaveLength(0);
        expect(game.actions.value).toHaveLength(1);
        game.undo();
        expect(game.actions.value).toHaveLength(0);
        expect(game.heldBalls.value).toMatchObject([{ player: 0 }]);
    });

    it('1 gegen 1: Rueckgaengig nimmt den ersten Wurf zurueck, nicht die Uhr des zweiten Balls', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.takeBall(0);
        wait(2000);
        game.throwMiss('miss');
        game.undo();
        expect(game.actions.value).toHaveLength(0);
        expect(game.heldBalls.value).toMatchObject([{ player: 0, since: 1_000_000 }]);
        wait(1000);
        game.throwMiss('miss');
        expect(game.heldBalls.value).toMatchObject([{ player: 0, since: 1_003_000 }]);
    });

    it('allein im Team: alles zurueckgenommen, dann laeuft auch keine Uhr mehr', () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.takeBall(0);
        wait(2000);
        game.throwMiss('miss');
        game.undo();
        game.undo();
        expect(game.heldBalls.value).toHaveLength(0);
        expect(game.canUndo.value).toBe(false);
    });

    it('mehrere Handys: Wurf eines anderen Handys zaehlt ab der Ankunft und nur geschaetzt', () => {
        const game = createGame();
        game.takeBall(0);
        game.takeBall(1);
        wait(4000);
        // Die Uhr des anderen Handys geht eine Stunde vor
        game.syncActions([{ type: 'throw', player: 1, outcome: 'miss', time: Date.now() + 3_600_000 }]);
        expect(game.heldBalls.value).toMatchObject([{ player: 0 }]);
        wait(2000);
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 6000, gap: 2000, gapEstimated: true });
        wait(3000);
        game.syncActions(copy(game.actions.value));     // eigener Stand vom Server zurueck
        game.throwMiss('miss');
        expect(lastTiming(game)).toEqual({ hold: 3000, holdEstimated: true, gap: 3000 });
    });

    it('ueberlebt das Neuladen, aeltere laufende Spiele ohne Uhr gehen weiter', () => {
        const game = createGame();
        game.takeBall(0);
        wait(2000);
        const match = game.match;
        const resumed = useBiPoKnecht(match, 0, [], copy(game.clock.value));
        wait(1000);
        resumed.throwMiss('miss');
        expect(lastTiming(resumed)).toEqual({ hold: 3000 });

        const old = useBiPoKnecht(match, 0, [{ type: 'turnStart', time: 990_000 }, { type: 'throw', player: 0, outcome: 'miss', time: 1_000_000 }]);
        expect(old.droppedActions).toBe(0);
        old.throwMiss('miss');
        expect(lastTiming(old)).toEqual({ gap: 3000, gapEstimated: true });
    });
});

describe('Zugzeit beim Korrigieren', () => {
    const config = { playerCounts: [2, 2] as [number, number], startTeamIndex: 0 };
    const miss = (player: number, time: number, timing?: ThrowTiming): KnechtAction => ({ type: 'throw', player, outcome: 'miss', time, ...(timing && { timing }) });

    it('geloeschter Wurf: der Abstand des naechsten reicht bis zum Wurf davor', () => {
        const actions = [miss(0, 1000), miss(1, 3000, { hold: 1500, gap: 2000 }), miss(0, 8000, { gap: 5000 })];
        // Letzter Wurf des Zugs geloescht: der naechste gehoerte dem anderen Team, das bleibt gesperrt
        expect(planEdit(config, actions, 1, null, () => '').error).not.toBeNull();
        const hits: KnechtAction[] = [miss(0, 1000), { type: 'trickshot', player: 1, catcher: 1, time: 3000, timing: { gap: 2000 } }, miss(1, 8000, { hold: 5000, gap: 5000 })];
        const plan = planEdit(config, hits, 1, null, () => '');
        expect(plan.error).toBeNull();
        expect(plan.actions[1]).toMatchObject({ timing: { hold: 5000, gap: 7000 } });
        // Vor dem ersten Wurf gibt es keinen Abstand
        expect(replay(config, planEdit(config, [{ type: 'trickshot', player: 1, catcher: 1, time: 3000 }, hits[2]], 0, null, () => '').actions).state.turns[0].timing).toEqual({ hold: 5000 });
    });

    it('anderer Werfer: Haltezeit nur noch geschaetzt', () => {
        expect(keepTiming({ hold: 4000, gap: 1000 }, false)).toEqual({ timing: { hold: 4000, gap: 1000, holdEstimated: true } });
        expect(keepTiming({ hold: 4000 }, true)).toEqual({ timing: { hold: 4000 } });
        expect(keepTiming(undefined, false)).toEqual({});
    });
});

describe('Zugzeit im Backend', () => {
    it('laesst gueltige Zeiten unveraendert und entfernt ungueltige, der Wurf bleibt', () => {
        const good = { type: 'throw', timing: { hold: 3000, gap: 12, gapEstimated: true } };
        expect(cleanActions([good])[0]).toBe(good);
        for (const timing of [{ hold: -1 }, { hold: '3' }, { hold: 1e12 }, { gap: NaN }, { hold: 1, extra: 1 }, { holdEstimated: 'ja' }, [], 'x', null]) {
            expect(cleanActions([{ type: 'throw', timing }])[0]).toEqual({ type: 'throw' });
            expect(cleanTurns([{ type: 'miss', data: {}, timing }])[0]).toEqual({ type: 'miss', data: {} });
        }
        const turn = { type: 'miss', data: {}, timing: { hold: 3000 } };
        expect(cleanTurns([turn])[0]).toBe(turn);
    });
});

describe('Spielerkarten', () => {
    let app: App | null = null;
    let host: HTMLElement;
    const mount = (game: BiPoKnechtGame) => {
        host = document.body.appendChild(document.createElement('div'));
        app = createApp({ render: () => h(KnechtPlayers, { game, teamIndex: 0 }) });
        app.directive('hint', {});
        app.directive('fit-text', {});
        app.mount(host);
    };
    const cards = () => [...host.querySelectorAll<HTMLButtonElement>('.kn-player')];
    afterEach(() => { app?.unmount(); document.body.innerHTML = ''; });

    it('zaehlt ab dem Aufsetzen des Fingers, sichtbar am Namen, auch beim vorgewaehlten Spieler', async () => {
        const game = createGame();
        mount(game);
        cards()[0].dispatchEvent(new Event('pointerdown'));
        wait(150);
        cards()[0].click();
        wait(2050);
        await nextTick();
        expect(cards()[0].querySelector('.KnechtBallClock')?.textContent?.trim()).toBe('2,2 s');
        expect(cards()[1].querySelector('.KnechtBallClock')).toBeNull();
        expect(game.heldBalls.value).toMatchObject([{ player: 0, since: 1_000_000 }]);
    });

    it('letzter Ball des Gegners liegt noch da: ein Tipp auf die Karte beendet den Zug und startet die Uhr', async () => {
        const game = createGame(team('Alice'), team('Bob'));
        game.throwMiss('miss');
        game.throwMiss('miss');
        game.throwMiss('miss');
        game.placeBall({ kind: 'rim', cup: 1, angle: 0 });
        mount(game);
        cards()[0].click();
        expect(game.state.value.activeTeamIndex).toBe(0);
        expect(game.heldBalls.value).toMatchObject([{ team: 0, player: 0 }]);
    });

    it('nach Heaten Up bleiben die Spieler waehlbar, die Animation gibt das Feld gleich wieder frei', async () => {
        const game = createGame();
        const round = (first: 'hit' | 'miss') => { game.selectPlayer(0); first === 'hit' ? game.tapCup(game.state.value.racks[1].hit.length) : game.throwMiss('miss'); };
        round('hit');
        game.throwMiss('miss');
        game.throwMiss('miss');
        game.throwMiss('miss');
        await nextTick();
        round('hit');
        expect(game.state.value.streaks[0][0]).toBe(2);
        expect(game.celebrationGuard.value).toBe(true);
        wait(600);
        expect(game.celebration.value).not.toBeNull();
        expect(game.celebrationGuard.value).toBe(false);
        mount(game);
        expect(cards().map(card => card.disabled)).toEqual([true, false]);
        // Klar erkennbar, warum der andere nicht geht
        expect(cards()[0].textContent).toContain('hat geworfen');
        expect(cards()[1].textContent).toMatch(/nur .+ wirft/);
        cards()[1].click();
        expect(game.selectedPlayer.value).toBe(1);
        game.tapCup(7);                         // auch Balls Back: beide wieder frei
        await nextTick();
        expect(cards().map(card => card.disabled)).toEqual([false, false]);
        cards()[0].click();
        expect(game.selectedPlayer.value).toBe(0);
    });
});

describe('Zugzeit und Serverzeit', () => {
    it('misst mit der Uhr des Handys, auch wenn die Serveruhr anders geht', async () => {
        const { createTurnClock, getThrowTiming, recordThrow, takeBall } = await import('./knechtTurnClock');
        const { createInitialState, applyAction } = await import('./knechtEngine');
        const AHEAD = 600_000;
        const start = 1_800_000_000_000;
        const state = createInitialState({ playerCounts: [2, 2], startTeamIndex: 0 });
        const clock = takeBall(createTurnClock(), state, [], 0, start);
        expect(getThrowTiming(clock, state, [], 0, start + 4000)).toMatchObject({ hold: 4000 });
        const first = { type: 'throw', player: 0, outcome: 'miss', time: start + 4000 + AHEAD, clock: 'server' } as const;
        const after = recordThrow(clock, state, [first].slice(1), first, start + 4000);
        expect(getThrowTiming(after, applyAction(state, first), [first], 1, start + 7000)).toMatchObject({ gap: 3000 });
    });
});
