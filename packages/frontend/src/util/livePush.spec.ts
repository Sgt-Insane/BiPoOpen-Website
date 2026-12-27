// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveGame from '../../../backend/src/models/LiveGame';
import liveGames from '../../../backend/src/controllers/LiveGame';
import liveStreams from '../../../backend/src/controllers/LiveStream';
import * as notify from '../../../backend/src/util/notify';

vi.mock('../../../backend/src/util/notify', async (load) => ({ ...await load<object>(), notify: vi.fn(async () => {}) }));

const names = (...list: string[]) => ({ players: list.map(name => ({ name })) });
const stored = (extra: object = {}) => ({
    _id: 'g1', version: 1, status: 'live', devices: [], actions: [], livePushedAt: null, streamPushedAt: null,
    match: { team1: names('Anna', 'Ben'), team2: names('Cem') }, ...extra,
});

// Ohne Datenbank: der Stand nach dem Schreiben ist vorgegeben
const call = (controller: Function, game: object, body: object) => {
    vi.spyOn(LiveGame, 'findOneAndUpdate').mockReturnValue({ lean: async () => game } as any);
    return new Promise<number>(resolve => {
        let code = 0;
        const res = { status: (value: number) => { code = value; return res; }, json: () => resolve(code) };
        controller({ body, params: { id: 'g1' }, query: {}, get: () => 'eigenes-handy' }, res);
    });
};
const claim = (modifiedCount: number) => vi.spyOn(LiveGame, 'updateOne').mockResolvedValue({ modifiedCount } as any);
const sync = (game: object) => call(liveGames.sync, game, { token: 't', baseVersion: 0, actions: [] });

beforeEach(() => { vi.mocked(notify.notify).mockClear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('Push zu Live-Spielen', () => {
    it('meldet das Spiel mit dem ersten Wurf, nicht an das eintragende Handy', async () => {
        claim(1);
        expect(await sync(stored({ actions: [{ type: 'throw' }] }))).toBe(200);
        expect(notify.notify).toHaveBeenCalledTimes(1);
        const [category, payload, players, exclude, options] = vi.mocked(notify.notify).mock.calls[0];
        expect(category).toBe('liveGames');
        expect(payload).toMatchObject({ title: '🔴 Anna & Ben gegen Cem', url: '/Live/g1', tag: 'live-g1' });
        expect(players).toEqual(['Anna', 'Ben', 'Cem']);
        expect(exclude).toBe('eigenes-handy');
        expect(options).toEqual({ ttlSeconds: 900 });
    });

    it('schweigt vor dem ersten Wurf und wenn schon gemeldet wurde', async () => {
        const update = claim(1);
        await sync(stored());
        await sync(stored({ actions: [{ type: 'throw' }], livePushedAt: 5 }));
        expect(update).not.toHaveBeenCalled();
        expect(notify.notify).not.toHaveBeenCalled();
    });

    it('meldet nur einmal, wenn ein anderes Handy schneller war', async () => {
        claim(0);
        await sync(stored({ actions: [{ type: 'throw' }] }));
        expect(notify.notify).not.toHaveBeenCalled();
    });

    it('meldet den Livestream', async () => {
        claim(1);
        expect(await call(liveStreams.start, stored(), { audio: true })).toBe(201);
        expect(vi.mocked(notify.notify).mock.calls[0][0]).toBe('livestreams');
        expect(vi.mocked(notify.notify).mock.calls[0][1].title).toBe('🎥 Anna & Ben gegen Cem');
    });

    it('laesst den Wurf durch, auch wenn der Push scheitert', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(LiveGame, 'updateOne').mockRejectedValue(new Error('Datenbank weg'));
        expect(await sync(stored({ actions: [{ type: 'throw' }] }))).toBe(200);
    });
});
