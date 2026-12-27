import type { KnechtAction, LiveCreate, LiveState } from '@bipo/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startApi, type Api } from './server';

const STATE: LiveState = { startSide: 0, startedAt: new Date('2026-12-28T20:00:00Z'), cupColors: [], actions: [], isPaused: false, pausedBy: null, readyDeviceIds: [] };
const hit = (cup: number): KnechtAction => ({ type: 'throw', player: 0, outcome: 'hit', cup, time: 1 });
const input = (extra: Partial<LiveCreate> = {}): LiveCreate => ({
    sides: [{ players: [{ name: 'Anna Alt' }, { name: 'Ben Bunt' }] }, { players: [{ name: 'Cem Blau' }, { name: 'Neu Ling' }] }],
    state: STATE, device: { name: 'Annas Handy', binding: { side: null, position: null } }, ...extra,
});

let api: Api;
beforeAll(async () => {
    api = await startApi();
    await api.admin.games.post({ playedAt: new Date(), cupColors: [], sides: [{ score: 10, players: [{ name: 'Anna Alt', score: 10 }] }, { score: 5, players: [{ name: 'Cem Blau', score: 5 }] }] });
});
afterAll(() => api.stop());

const as = (token: string) => ({ headers: { 'x-live-token': token } });
const create = async (extra?: Partial<LiveCreate>) => {
    const { data, error } = await api.admin.live.post(input(extra));
    if (!data) throw new Error(JSON.stringify(error));
    return { ...data, route: api.guest.live({ id: data.live.id }) };
};
const second = { name: null, binding: { side: 1 as const, position: null } };

it('zeigt ein Spiel ohne Schreibrecht, Code oder neue Spieler', async () => {
    const before = await api.db.player.count();
    const { live, code, token, route } = await create();
    const { data } = await route.get({ query: {} });
    expect(JSON.stringify(data)).not.toContain(token);
    expect(JSON.stringify(data)).not.toContain(code);
    expect(data?.live?.game.sides[0].players.map(({ player }) => player?.name)).toEqual(['Anna Alt', 'Ben Bunt']);
    expect(data?.live?.game.sides[0].players[0]?.player?.slug).toBe('anna-alt');
    expect(await api.db.player.count()).toBe(before);
    expect((await api.guest.live.get()).data?.map(({ id }) => id)).toContain(live.id);

    const waiting = await create({ state: { ...STATE, startSide: null } });
    expect((await api.guest.live.get()).data?.map(({ id }) => id)).not.toContain(waiting.live.id);
});

it('nimmt neue Wuerfe nur auf dem aktuellen Stand und nur von Geraeten, die dabei sind', async () => {
    const { token, route } = await create();
    const state = { ...STATE, actions: [hit(0)] };
    expect((await route.put({ version: 0, state }, as('falsch'))).error?.status).toBe(404);
    const { data: first } = await route.put({ version: 0, state }, as(token));
    expect(first).toMatchObject({ isAccepted: true, live: { version: 1 } });
    const { data: late } = await route.put({ version: 0, state: { ...STATE, actions: [hit(5)] } }, as(token));
    expect(late?.isAccepted).toBe(false);
    expect(late?.live.state.actions).toEqual([hit(0)]);
    expect((await route.put({ version: 1, state: { ...STATE, actions: [{ type: 'quatsch' } as never] } }, as(token))).error?.status).toBe(422);
});

it('meldet Aenderungen sofort an alle, die warten', async () => {
    const { token, route } = await create();
    const startedAt = Date.now();
    const waiting = [route.get({ query: { since: 0 } }), route.get({ query: { since: 0 } })];
    setTimeout(() => void route.put({ version: 0, state: { ...STATE, actions: [hit(3)] } }, as(token)), 300);
    for (const { data } of await Promise.all(waiting)) expect(data?.live?.version).toBe(1);
    expect(Date.now() - startedAt).toBeLessThan(3000);
});

it('teilt den Tisch auf mehrere Handys auf', async () => {
    const { code, token, route, deviceId } = await create();
    expect((await api.guest.live.peek.post({ code: code.toLowerCase() })).data?.devices).toHaveLength(1);
    expect((await api.guest.live.peek.post({ code: 'AAAAA' })).error?.status).toBe(404);
    const joins = await Promise.all([1, 2].map(() => api.guest.live.join.post({ code, device: second })));
    expect(joins.map(({ error }) => error?.status ?? 200).sort()).toEqual([200, 409]);
    const joined = joins.find(({ data }) => data)!.data!;
    // Das erste Handy hatte den ganzen Tisch und steht jetzt an der anderen Seite
    expect(joined.live.devices.map(({ side }) => side)).toEqual([0, 1]);
    expect((await route.device.put({ side: 1, position: null }, as(token))).error?.status).toBe(409);
    expect((await route.device.put({ side: 1, position: 7 }, as(token))).error?.status).toBe(400);

    await route.devices({ deviceId }).delete(undefined, as(joined.token));
    expect((await route.put({ version: 9, state: STATE }, as(token))).error?.status).toBe(404);
    const { data } = await route.devices({ deviceId: joined.deviceId }).delete(undefined, as(joined.token));
    expect(data?.live).toMatchObject({ status: 'live', devices: [], state: { isPaused: true } });
});

it('laesst nur ein Handy eintragen', async () => {
    const { live, code, token, route, deviceId } = await create();
    const { data: joined } = await api.guest.live.join.post({ code, device: second });
    expect((await route.status.put({ status: 'saving' }, as(token))).data).toMatchObject({ isAccepted: true, live: { savingDeviceId: deviceId } });
    expect((await route.status.put({ status: 'saving' }, as(joined!.token))).data?.isAccepted).toBe(false);
    expect((await route.status.put({ status: 'live' }, as(joined!.token))).data?.isAccepted).toBe(false);
    // Abgestuerzt: Nach einer Minute darf das andere
    await api.db.liveGame.update({ where: { id: live.id }, data: { updatedAt: new Date(Date.now() - 2 * 60_000) } });
    expect((await route.status.put({ status: 'saving' }, as(joined!.token))).data?.isAccepted).toBe(true);
    expect((await route.status.put({ status: 'done' }, as(joined!.token))).data?.live.status).toBe('done');
    expect((await route.status.put({ status: 'aborted' }, as(token))).data?.isAccepted).toBe(false);
    expect((await api.guest.live.join.post({ code, device: { name: null, binding: { side: 0, position: 0 } } })).error?.status).toBe(404);
});

it('beendet verlassene Spiele', async () => {
    const { live, route } = await create();
    await api.db.liveGame.update({ where: { id: live.id }, data: { updatedAt: new Date(Date.now() - 3 * 60 * 60_000) } });
    expect((await route.get({ query: {} })).data?.live?.status).toBe('aborted');
    expect((await api.guest.live.get()).data?.map(({ id }) => id)).not.toContain(live.id);
});
