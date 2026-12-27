import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createApp, h, nextTick, reactive, type App } from 'vue';

vi.hoisted(() => { globalThis.localStorage?.setItem('bipo_knecht_muted', 'true'); });

import KnechtRack from './KnechtRack.vue';
import { AFTER_HOLD_GRACE_MS, AFTER_HOLD_MS } from './knechtBallPath';
import { countAirballs, isTrickshotOver } from './knechtEngine';
import { CUP_SPOTS } from './knechtQuadrants';
import { useBiPoKnecht, type BiPoKnechtGame } from './useBiPoKnecht';

// Fingereingaben am echten Bauteil. happy-dom kennt keine Masse: die Lage der Becher wird vorgegeben.
// Tisch 400 x 400, Airball-Zone oben (0-60), Becher 40 px, Spitze (Becher 1) bei 200/300.
const team = (...names: string[]): Team => ({ _id: 'placeholder', players: names.map(name => ({ _id: 'placeholder', name, score: 0 })) });
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
const centerOf = (cup: number) => ({ x: 200 + CUP_SPOTS[cup].x * 40, y: 300 - CUP_SPOTS[cup].y * 40 });

let app: App;
let game: BiPoKnechtGame;
let rack: HTMLElement;
const view = reactive({ isTarget: true });
let airballHeight = 60;

const fire = (type: string, x: number, y: number, target: Element = rack, pointerId = 1) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId, isPrimary: pointerId === 1, button: 0 }));
const click = (target: Element = rack) => target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
// Wie im Browser: nach dem Loslassen folgt noch ein Klick
const tap = (x: number, y: number, slip = 0) => { fire('pointerdown', x, y); vi.advanceTimersByTime(90); fire('pointerup', x + slip, y); click(); };
const hold = (x: number, y: number, to = { x, y }) => { fire('pointerdown', x, y); vi.advanceTimersByTime(210); fire('pointermove', to.x, to.y); fire('pointerup', to.x, to.y); click(); };

beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.dataset.cup !== undefined) { const { x, y } = centerOf(Number(this.dataset.cup)); return rect(x - 20, y - 20, 40, 40); }
        return this.classList.contains('kn-zone-airball') ? rect(0, 0, 400, airballHeight) : rect(0, 0, 400, 400);
    });
    view.isTarget = true;
    airballHeight = 60;
    game = useBiPoKnecht({ _id: 'placeholder', team1: team('Alice', 'Bob'), team2: team('Charlie', 'David') });
    game.start(0);
    app = createApp({ render: () => h(KnechtRack, { game, teamIndex: 1, direction: 'up', isTarget: view.isTarget }) });
    app.directive('hint', {});
    const host = document.body.appendChild(document.createElement('div'));
    app.mount(host);
    rack = host.querySelector<HTMLElement>('.KnechtRack')!;
});
afterEach(() => { app.unmount(); document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useRealTimers(); });

describe('KnechtRack: Tippen und Halten', () => {
    it('ein Tipp = genau ein Eintrag (Becher, Tisch, Airball)', () => {
        tap(centerOf(4).x, centerOf(4).y);
        tap(40, 380);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 4 }, { outcome: 'miss' }]);
        expect(game.actions.value).toHaveLength(2);
    });

    it('zwischen den Bechern gibt es keinen Tisch: ein Tipp trifft immer den naechsten Becher, ohne Kante', () => {
        const [a, b, c] = [1, 3, 4].map(centerOf);
        tap((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3 - 2);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit' }]);
        const tip = centerOf(0);
        tap(tip.x, tip.y + 27);
        expect(game.actions.value[1]).toMatchObject({ outcome: 'hit', cup: 0 });
        tap(tip.x, tip.y + 32);
        expect(game.actions.value[2]).toMatchObject({ outcome: 'miss' });
        expect(game.actions.value[2]).not.toHaveProperty('edge');
    });

    it('zwischen den Bechern halten = Kante', () => {
        const [a, b] = [4, 5].map(centerOf);
        hold((a.x + b.x) / 2 - 1, a.y);
        expect(game.pendingBall.value?.path).toMatchObject([{ kind: 'rim', cup: 4 }]);
    });

    it('Airball merkt sich die Seite des Tipps', () => {
        tap(60, 30);
        tap(350, 30);
        expect(game.actions.value).toMatchObject([{ outcome: 'airball', side: 'links' }, { outcome: 'airball', side: 'rechts' }]);
    });

    it('Becher, die auf niedrigen Bildschirmen in die Airball-Zone ragen, bleiben treffbar', () => {
        const back = centerOf(7);
        airballHeight = back.y + 10;
        tap(back.x, back.y);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 7 }]);
        hold(centerOf(8).x, centerOf(8).y);
        expect(game.pendingBall.value).not.toBeNull();
        tap(20, back.y);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit' }, { outcome: 'miss', offTable: true, edge: { cup: 8 } }]);
    });

    it('schneller Tipp mit etwas Rutschen bleibt ein Treffer, ein Wischen zaehlt nicht', () => {
        tap(centerOf(4).x, centerOf(4).y, 18);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 4 }]);
        tap(40, 380, 120);
        expect(game.actions.value).toHaveLength(1);
    });

    it('langsames Wischen ist kein Halten', () => {
        fire('pointerdown', 40, 380);
        vi.advanceTimersByTime(100);
        fire('pointermove', 160, 380);
        vi.advanceTimersByTime(400);
        fire('pointerup', 300, 380);
        click();
        expect(game.pendingBall.value).toBeNull();
        expect(game.actions.value).toHaveLength(0);
    });

    it('Halten auf einen Becher: Ball rastet an seiner Kante ein, nie im Becher', async () => {
        const { x, y } = centerOf(4);
        fire('pointerdown', x + 5, y);
        vi.advanceTimersByTime(210);
        fire('pointermove', x + 12, y);
        await nextTick();
        expect(document.querySelector('.kbp-loupe-label')?.textContent).toBe('Kante 5');
        fire('pointerup', x + 12, y);
        click();
        expect(game.pendingBall.value).toMatchObject({ player: 0, time: 1_000_000, path: [{ kind: 'rim', cup: 4, angle: 90 }] });
        expect(game.actions.value).toHaveLength(0);
        await nextTick();
        expect(document.querySelector('.kbp-ring-time--running')).not.toBeNull();
        tap(centerOf(8).x, centerOf(8).y);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 8, edge: { cup: 4, angle: 90 } }]);
    });

    it('gehalten ziehen: Tisch, Becher, Nachbarbecher und wieder Tisch, es zaehlt die Stelle beim Loslassen', () => {
        const [a, b] = [7, 8].map(centerOf);
        const moves = [{ x: 60, y: 350 }, a, b, { x: 60, y: 350 }];
        const drag = (count: number) => {
            fire('pointerdown', moves[0].x, moves[0].y);
            vi.advanceTimersByTime(210);
            moves.slice(1, count).forEach(({ x, y }) => fire('pointermove', x, y));
            fire('pointerup', moves[count - 1].x, moves[count - 1].y);
            click();
            const path = game.pendingBall.value?.path;
            game.undo();
            return path;
        };
        expect(drag(2)).toMatchObject([{ kind: 'rim', cup: 7 }]);
        expect(drag(3)).toMatchObject([{ kind: 'rim', cup: 8 }]);
        expect(drag(4)).toMatchObject([{ kind: 'table' }]);
        // Auf einem Becher angefangen: loest sich genauso
        hold(a.x, a.y, { x: 60, y: 350 });
        expect(game.pendingBall.value?.path).toMatchObject([{ kind: 'table' }]);
        expect(game.actions.value).toHaveLength(0);
    });

    it('Pro-Modus: Feld ist blass und gesperrt, bis der Werfer angetippt ist', async () => {
        game.setPlayerRequired(true);
        await nextTick();
        expect(rack.classList.contains('kn-rack--locked')).toBe(true);
        tap(centerOf(4).x, centerOf(4).y);
        hold(centerOf(4).x, centerOf(4).y);
        tap(60, 30);
        expect(game.pendingBall.value).toBeNull();
        expect(game.actions.value).toHaveLength(0);
        // Jeder Tipp weist genau einmal darauf hin
        expect(game.playerAsked.value).toBe(3);
        await nextTick();
        expect(document.querySelector('.kn-player-warning')?.textContent).toContain('Erst Spieler antippen!');
        game.takeBall(0);
        await nextTick();
        expect(document.querySelector('.kn-player-warning')).toBeNull();
        expect(rack.classList.contains('kn-rack--locked')).toBe(false);
        tap(centerOf(4).x, centerOf(4).y);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 4 }]);
    });

    it('Ball bleibt kurz an der getippten Stelle liegen und geht auch ohne Animationsende wieder weg', async () => {
        tap(40, 380);
        await nextTick();
        const ball = document.querySelector<HTMLElement>('.kn-landed')!;
        expect(Math.abs(parseFloat(ball.style.left) - 40)).toBeLessThan(1);
        expect(Math.abs(parseFloat(ball.style.top) - 380)).toBeLessThan(1);
        vi.advanceTimersByTime(900);
        await nextTick();
        expect(document.querySelector('.kn-landed')).toBeNull();
    });

    it('Halten auf dem Tisch, dann nichts = ein Nullwurf mit Aufprallstelle', () => {
        hold(200, 380);
        expect(game.pendingBall.value?.path).toEqual([{ kind: 'table', spot: { x: 0, y: -2 } }]);
        vi.advanceTimersByTime(AFTER_HOLD_MS + AFTER_HOLD_GRACE_MS);
        expect(game.actions.value).toMatchObject([{ outcome: 'miss', spot: { x: 0, y: -2 } }]);
    });

    it('Halten in der Airball-Zone bleibt ein Airball', () => {
        hold(300, 30);
        expect(game.actions.value).toMatchObject([{ outcome: 'airball', side: 'rechts' }]);
    });

    it('gehaltenen Ball in die Airball-Zone ziehen: Zone leuchtet, loslassen = Airball, zurueckziehen = Tisch', async () => {
        const aimed = () => !!rack.querySelector('.kn-zone--aimed');
        fire('pointerdown', 60, 350);
        vi.advanceTimersByTime(210);
        await nextTick();
        expect(aimed()).toBe(false);
        fire('pointermove', 300, 30);
        await nextTick();
        expect(aimed()).toBe(true);
        expect(document.querySelector('.kbp-loupe')).toBeNull();
        fire('pointermove', 60, 350);
        await nextTick();
        expect(aimed()).toBe(false);
        expect(document.querySelector('.kbp-loupe')).not.toBeNull();
        fire('pointermove', 300, 30);
        fire('pointerup', 300, 30);
        click();
        await nextTick();
        expect(aimed()).toBe(false);
        expect(game.pendingBall.value).toBeNull();
        expect(game.actions.value).toMatchObject([{ outcome: 'airball', side: 'rechts' }]);
    });

    it('lag der Ball vorher schon auf Kante oder Tisch, ist es "Vom Tisch" und kein Airball', () => {
        hold(centerOf(4).x, centerOf(4).y);
        hold(60, 350, { x: 300, y: 30 });
        expect(game.actions.value).toMatchObject([{ outcome: 'miss', offTable: true, edge: { cup: 4 } }]);
        expect(game.actions.value).toHaveLength(1);
    });

    it('nach dem Halten heisst die Airball-Zone "Vom Tisch", ein Tipp ist sofort fertig', async () => {
        const label = () => rack.querySelector('.kn-zone-airball')?.textContent?.trim();
        expect(label()).toBe('Airball');
        hold(centerOf(4).x, centerOf(4).y);
        await nextTick();
        expect(label()).toBe('Vom Tisch');
        tap(300, 30);
        await nextTick();
        expect(game.actions.value).toMatchObject([{ outcome: 'miss', offTable: true, edge: { cup: 4 } }]);
        expect(label()).toBe('Airball');
        tap(40, 380);
        // Trickshot: heisst "Airball", zaehlt aber nicht als einer
        game.catchBall(0);
        await nextTick();
        expect(label()).toBe('Airball');
        tap(300, 30);
        expect(game.actions.value.at(-1)).toMatchObject({ outcome: 'miss', offTable: true });
        const turns = game.state.value.turns;
        expect(countAirballs(turns, 0)).toBe(0);
        expect(isTrickshotOver(turns.at(-1)!, turns.at(-2))).toBe(true);
    });

    it('zweiter Finger stoert den ersten nicht', () => {
        const { x, y } = centerOf(4);
        fire('pointerdown', x, y);
        fire('pointerdown', 40, 380, rack, 2);
        fire('pointerup', 40, 380, rack, 2);
        vi.advanceTimersByTime(90);
        fire('pointerup', x, y);
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 4 }]);
    });

    it('Feld nicht mehr am Zug, waehrend der Finger liegt: nichts eingetragen', async () => {
        fire('pointerdown', 200, 380);
        view.isTarget = false;
        await nextTick();
        vi.advanceTimersByTime(300);
        fire('pointerup', 200, 380);
        expect(game.pendingBall.value).toBeNull();
        expect(game.actions.value).toHaveLength(0);
    });

    it('Tastatur geht weiter, und das Kontextmenue bleibt zu', () => {
        rack.querySelector<HTMLElement>('[data-cup="3"]')!.click();
        expect(game.actions.value).toMatchObject([{ outcome: 'hit', cup: 3 }]);
        const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        rack.dispatchEvent(menu);
        expect(menu.defaultPrevented).toBe(true);
    });
});
