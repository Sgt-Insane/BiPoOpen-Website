import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, reactive, type App } from 'vue';

// biPoSound liest localStorage beim Laden des Moduls
vi.hoisted(() => { globalThis.localStorage?.setItem('bipo_knecht_muted', 'true'); });

import rulesPage from '@/components/frontend/_Rules.vue?raw';
import { GLOSSARY } from '@/components/shared/glossary';
import { getCupChartMoments } from '@/components/shared/MatchElement/cupChart';
import { buildCupHistory } from '@/components/shared/MatchElement/cupHistory';
import { getLiveView } from '@/components/frontend/live/liveView';
import { KNECHT_RULES, type KnechtAction } from './knechtEngine';
import { buildKnechtMatch } from './KnechtUtilFunctions';
import KnechtPlayers from './KnechtPlayers.vue';
import type { LiveGame } from './knechtLive';
import { useBiPoKnecht, type BiPoKnechtGame } from './useBiPoKnecht';

// Neue Wurfreihenfolge in der Oberflaeche: Symbole am Spieler, Auswahl, Zugzeit, Verlauf und Texte

const team = (...names: string[]): Team => ({ _id: 'placeholder', players: names.map(name => ({ _id: 'placeholder', name, score: 0 })) });
const createMatch = (knechtRules?: number): Match => ({ _id: 'placeholder', team1: team('Alice', 'Bob'), team2: team('Charlie', 'David'), ...(knechtRules && { knechtRules }) });
let time = 0;
const hit = (player: number, cup: number): KnechtAction => ({ type: 'throw', player, outcome: 'hit', cup, time: ++time });
const miss = (player: number): KnechtAction => ({ type: 'throw', player, outcome: 'miss', time: ++time });
// Alice hat 2 Treffer in Folge, Team 1 ist am Zug
const warm = () => [hit(0, 0), miss(1), miss(0), miss(1), hit(0, 1), miss(1), miss(0), miss(1)];
const createGame = (actions: KnechtAction[], rules = KNECHT_RULES) => useBiPoKnecht(createMatch(rules), 0, actions);

let app: App;
let host: HTMLElement;
const mount = (game: BiPoKnechtGame, props: Record<string, unknown> = {}) => {
    host = document.body.appendChild(document.createElement('div'));
    app = createApp({ render: () => h(KnechtPlayers, { game, teamIndex: 0, ...props }) });
    app.directive('hint', {});
    app.directive('fit-text', {});
    app.mount(host);
};
const cards = () => [...host.querySelectorAll<HTMLButtonElement>('.kn-player')];
const labels = () => cards().map(card => card.querySelector('.kn-open-throws')?.getAttribute('aria-label') ?? null);
const nextSymbols = () => cards().map(card => card.querySelectorAll('.kn-open-throw--next').length);

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { app?.unmount(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('Offene Wuerfe am Spieler', () => {
    it('zeigt On Fire und Balls Back in Wurfreihenfolge, geworfene verschwinden', async () => {
        const game = createGame([...warm(), hit(0, 2)]);
        mount(game);
        // Bob ist dran, Alice hat ihren Lauf noch vor sich
        expect(labels()).toEqual(['Offene Würfe: On Fire', null]);
        expect(nextSymbols()).toEqual([0, 0]);
        expect(cards().map(card => card.disabled)).toEqual([true, false]);
        expect(cards()[0].className).toContain('kn-player--waiting');
        expect(cards()[0].className).not.toContain('kn-player--done');

        game.tapCup(3);     // Bob trifft: erst Alices On Fire, dann Balls Back
        await nextTick();
        expect(labels()).toEqual(['Offene Würfe: On Fire, dann Balls Back', 'Offene Würfe: Balls Back']);
        // Genau eine Karte ist waehlbar und schon gewaehlt
        expect(host.querySelector('.kn-turn-badge')!.textContent).toBe('On Fire · Alice');
        expect(game.selectedPlayer.value).toBe(0);
        expect(cards().map(card => card.disabled)).toEqual([false, true]);
        expect(nextSymbols()).toEqual([1, 0]);
        expect(cards()[0].className).toContain('kn-player--on-fire');
        game.throwMiss('miss');
        await nextTick();
        expect(labels()).toEqual(['Offene Würfe: Balls Back', 'Offene Würfe: Balls Back']);
        expect(nextSymbols()).toEqual([1, 1]);
        expect(host.querySelector('.kn-turn-badge')!.textContent).toBe('Balls Back · Ball 1/2');
        expect(cards().map(card => card.disabled)).toEqual([false, false]);

        game.selectPlayer(0);
        game.throwMiss('miss');
        game.throwMiss('miss');
        await nextTick();
        expect(game.state.value.activeTeamIndex).toBe(1);
        expect(labels()).toEqual([null, null]);
    });

    it('Heaten Up steht auch am Namen, waehrend das andere Team wirft', () => {
        const actions = warm();
        const game = createGame(actions.slice(0, -2));
        expect(game.state.value.activeTeamIndex).toBe(1);
        mount(game, { compact: true });
        const pill = host.querySelector('.kn-fire-pill--heating-up')!;
        expect(pill.textContent).toContain('Alice');
    });

    it('fasst mehrere gleiche Wuerfe im Nachwurf zusammen', () => {
        const game = createGame([miss(0), miss(1), miss(0), miss(1), { type: 'ownCup', team: 0, player: 0, cups: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], time: 99 }, hit(0, 0), hit(1, 1), hit(0, 2), miss(1)]);
        mount(game);
        expect(labels()).toEqual(['Offene Würfe: 2× Nachwurf', 'Offene Würfe: Nachwurf']);
    });

    it('aeltere Spiele: Alice wirft sofort weiter', () => {
        const game = createGame([...warm(), hit(0, 2)], 0);     // ohne Regelversion
        mount(game);
        expect(labels()).toEqual(['Offene Würfe: On Fire', null]);
        expect(nextSymbols()).toEqual([1, 0]);
        expect(game.selectedPlayer.value).toBe(0);
    });
});

describe('Spielablauf', () => {
    it('merkt sich den ersten Werfer des Zugs, nicht den des On-Fire-Laufs', async () => {
        const game = createGame([...warm()]);
        game.selectPlayer(1);
        game.throwMiss('miss');
        game.tapCup(2);                 // Alice, 3. Treffer
        await nextTick();
        expect(game.state.value.round.fireRun?.player).toBe(0);
        game.throwMiss('miss');
        await nextTick();
        game.throwMiss('miss');
        game.throwMiss('miss');
        await nextTick();
        expect(game.state.value.activeTeamIndex).toBe(0);
        expect(game.selectedPlayer.value).toBe(1);
    });

    it('misst die Zugzeit im Lauf ab dem Wurf davor und mit Antippen ab dem Ball in der Hand', () => {
        const game = createGame([...warm()]);
        game.selectPlayer(0);
        game.tapCup(2);
        vi.advanceTimersByTime(1000);
        game.throwMiss('miss');         // Bob, danach beginnt der Lauf
        vi.advanceTimersByTime(3000);
        game.tapCup(3);
        expect(game.state.value.turns.at(-1)!.timing).toEqual({ hold: 3000, holdEstimated: true, gap: 3000 });
        vi.advanceTimersByTime(1000);
        game.takeBall(0);
        expect(game.heldBalls.value).toMatchObject([{ player: 0 }]);
        vi.advanceTimersByTime(2000);
        game.throwMiss('miss');
        expect(game.state.value.turns.at(-1)!.timing).toEqual({ hold: 2000, gap: 3000 });
        expect(game.heldBalls.value).toEqual([]);
    });

    it('faellt der Server auf die alte Regelversion zurueck, rechnet das laufende Spiel sofort so weiter', () => {
        const match = reactive(createMatch(KNECHT_RULES)) as Match;
        const game = useBiPoKnecht(match, 0, [...warm(), hit(0, 2)]);
        expect(game.allowedThrowers.value).toEqual([1]);
        delete match.knechtRules;
        expect(game.allowedThrowers.value).toEqual([0]);
    });
});

describe('Verlauf und Ticker', () => {
    const actions = () => [...warm(), hit(0, 2), hit(1, 3), hit(0, 4), hit(0, 5), miss(0), miss(0), miss(1)];

    it('Becherverlauf stimmt, On Fire steht je Zug einmal in der Grafik', () => {
        const match = createMatch(KNECHT_RULES);
        const saved = buildKnechtMatch(match, createGame(actions()).state.value);
        expect(saved.knechtRules).toBe(KNECHT_RULES);
        const history = buildCupHistory(saved)!;
        expect(Object.keys(history[1].phases[0].falls).map(Number)).toEqual([0, 1, 2, 3, 4, 5]);
        expect(getCupChartMoments(saved).filter(moment => moment.icon === 'onfire')).toHaveLength(1);
    });

    it('der Live-Ticker rechnet mit der Regelversion des Spiels', () => {
        const live = { match: createMatch(KNECHT_RULES), startTeamIndex: 0, startedAt: 1, actions: actions(), version: 1, status: 'live', devices: [] } as unknown as LiveGame;
        expect(getLiveView(live).state.turns).toHaveLength(15);
        const { knechtRules: _knechtRules, ...old } = live.match;
        // Dieselben Wuerfe passen nicht zur alten Reihenfolge
        expect(getLiveView({ ...live, match: old }).state.turns.length).toBeLessThan(15);
    });
});

describe('Regeltexte', () => {
    it('Regelseite und Glossar nennen ueberall dieselbe Reihenfolge', () => {
        expect(rulesPage).toContain('On-Fire startet erst, wenn auch der Mitspieler seinen Ball geworfen hat');
        expect(rulesPage).toContain('dann On-Fire bis zum Fehlwurf, dann Balls-Back');
        expect(rulesPage).toContain('erst werfen beide, dann On-Fire, bis man verfehlt, dann der Wurf durch Balls-Back');
        expect(rulesPage).not.toMatch(/Balls-Back, (dann|danach) On-Fire/);
        expect(GLOSSARY.onFire.text).toContain('wenn auch der Mitspieler geworfen hat');
        expect(GLOSSARY.gentleman.text).toContain('dann On Fire, Balls Back');
    });
});
