import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Module werden frisch geladen, das dauert auf einem ausgelasteten Rechner laenger
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Serveruhr geht 10 Minuten vor. delays: Laufzeit je Anfrage, die Antwort entsteht genau in der Mitte.
const AHEAD = 600_000;
const network = vi.hoisted(() => ({ delays: [] as (number | null)[], extra: 0 }));

const load = async () => { vi.resetModules(); return import('./serverClock'); };
const sync = async (clock: Awaited<ReturnType<typeof load>>) => {
    const result = clock.syncServerClock();
    await vi.runAllTimersAsync();
    return result;
};

describe('Gemeinsame Uhr', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'], now: 1_800_000_000_000 });
        sessionStorage.clear();
        localStorage.clear();
        network.delays = [];
        network.extra = 0;
        vi.stubGlobal('fetch', async () => {
            const delay = network.delays.shift();
            if (delay == null) throw new Error('offline');
            await new Promise(resolve => setTimeout(resolve, delay / 2 + network.extra));
            const now = Date.now() + AHEAD;
            await new Promise(resolve => setTimeout(resolve, delay / 2));
            return { ok: true, json: async () => ({ now }) };
        });
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('nimmt die schnellste Anfrage', async () => {
        const clock = await load();
        network.delays = [900, 300, 40, 500, 200];
        expect(await sync(clock)).toBe(true);
        expect(clock.getServerClock()).toEqual({ offsetMs: AHEAD, errorMs: 20, synced: true });
        expect(clock.serverNow()).toBe(Date.now() + AHEAD);
    });

    it('rechnet den Moment der Beruehrung um, auch wenn der Wurf erst spaeter eingetragen wird', async () => {
        const clock = await load();
        network.delays = [40, 40, 40, 40, 40];
        await sync(clock);
        const touched = Date.now();
        vi.advanceTimersByTime(2250);
        const action = clock.nextActionTime(() => false, touched);
        expect(action).toEqual({ time: touched + AHEAD, clock: 'server' });
        expect(clock.toDeviceTime(action.time)).toBe(touched);
    });

    it('bleibt ohne Verbindung bei der Uhr des Handys und sagt es', async () => {
        const clock = await load();
        expect(await sync(clock)).toBe(false);
        expect(clock.getServerClock()).toEqual({ offsetMs: null, errorMs: null, synced: false });
        expect(clock.nextActionTime()).toEqual({ time: Date.now(), clock: 'local' });
    });

    it('gilt bei sehr langsamem Netz nicht als abgeglichen', async () => {
        const clock = await load();
        network.delays = [3000];
        await sync(clock);
        expect(clock.getServerClock().synced).toBe(false);
        expect(clock.nextActionTime().clock).toBe('local');
    });

    it('laesst einen guten Wert nicht von einer langsamen Anfrage verdraengen, erkennt aber eine umgestellte Uhr', async () => {
        const clock = await load();
        network.delays = [40];
        await sync(clock);
        network.delays = [1000];
        network.extra = 200;
        await sync(clock);
        expect(clock.getServerClock().offsetMs).toBe(AHEAD);
        // Uhr des Handys eine Stunde vorgestellt
        network.extra = 0;
        network.delays = [1000];
        vi.setSystemTime(Date.now() + 3_600_000);
        vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ now: Date.now() + AHEAD - 3_600_000 }) }));
        await sync(clock);
        expect(clock.getServerClock().offsetMs).toBe(AHEAD - 3_600_000);
    });

    it('merkt sich den Abgleich ueber das Neuladen', async () => {
        const first = await load();
        network.delays = [40];
        await sync(first);
        const before = first.nextActionTime().time;
        const second = await load();
        expect(second.getServerClock().synced).toBe(true);
        expect(second.nextActionTime()).toEqual({ time: before + 1, clock: 'server' });
    });

    it('vergibt aufsteigende, eindeutige Zeiten', async () => {
        const clock = await load();
        network.delays = [40];
        await sync(clock);
        const taken = new Set([clock.serverNow() + 1]);
        const times = [1, 2, 3].map(() => clock.nextActionTime(time => taken.has(time)).time);
        expect(times).toEqual([clock.serverNow(), clock.serverNow() + 2, clock.serverNow() + 3]);
    });

    it('springt mitten im Spiel nicht zurueck, wenn die Uhr des Handys vorging', async () => {
        const clock = await load();
        // Dieses Handy geht eine Stunde vor
        vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ now: Date.now() - 3_600_000 }) }));
        const before = clock.nextActionTime();
        await sync(clock);
        vi.advanceTimersByTime(5000);
        expect(clock.nextActionTime()).toEqual({ time: before.time + 5000, clock: 'local' });
        // Naechstes Spiel: gemeinsame Uhr
        clock.resetActionTimes();
        expect(clock.nextActionTime()).toEqual({ time: Date.now() - 3_600_000, clock: 'server' });
    });
});
