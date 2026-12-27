// @vitest-environment node
import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { devLiveServer } from './devLiveServer';
import { isGameId } from './src/util/gameId';

// Dieselben Pruefungen fuer den Dev-Server und die echten Controller des Backends: beide muessen sich gleich verhalten.
// Die Datenbank ist nachgestellt (nur die Abfragen, die die Controller benutzen).

// Module werden frisch geladen, das dauert auf einem ausgelasteten Rechner laenger
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Doc = Record<string, any>;
const copy = <T>(value: T): T => value === undefined ? value : JSON.parse(JSON.stringify(value));
const valueAt = (doc: Doc, key: string) => {
    const [first, ...rest] = key.split('.');
    const value = doc[first];
    if (!rest.length) return value;
    return Array.isArray(value) ? value.map(entry => entry[rest[0]]) : value?.[rest[0]];
};
const matches = (doc: Doc, filter: Doc): boolean => Object.entries(filter).every(([key, wanted]) => {
    if (key === '$or') return wanted.some((entry: Doc) => matches(doc, entry));
    const value = valueAt(doc, key);
    if (wanted && typeof wanted === 'object') return Object.entries(wanted as Doc).every(([operator, operand]) =>
        operator === '$in' ? operand.includes(value) : operator === '$gt' ? value > operand : operator === '$lt' ? value < operand : value !== operand);
    return Array.isArray(value) ? value.includes(wanted) : value === wanted;
});
const query = (result: unknown) => {
    const chain: any = { select: () => chain, lean: () => chain, then: (resolve: any, reject: any) => Promise.resolve(copy(result)).then(resolve, reject) };
    return chain;
};

const createLiveModel = () => {
    const docs: Doc[] = [];
    const find = (filter: Doc) => docs.find(doc => matches(doc, filter)) ?? null;
    return {
        findOne: (filter: Doc) => query(find(filter)),
        findById: (_id: string) => query(find({ _id })),
        exists: async (filter: Doc) => find(filter),
        create: async (data: Doc) => {
            const doc = { _id: String(docs.length + 1).padStart(24, '0'), version: 0, status: 'live', stream: null, savingBy: null, ...copy(data) };
            docs.push(doc);
            return copy(doc);
        },
        findOneAndUpdate: (filter: Doc, update: Doc) => {
            const doc = find(filter);
            if (doc) {
                Object.assign(doc, copy(update.$set));
                doc.version += update.$inc?.version ?? 0;
            }
            return query(doc);
        },
    };
};

// Gespeicherte Spiele mit Unique-Index auf gameId. race: das andere Handy speichert zwischen Pruefung und Anlegen
const createGameModel = () => {
    const docs: Doc[] = [];
    const state = { race: false };
    class Game {
        [key: string]: any;
        constructor(data: Doc) { Object.assign(this, data); }
        // Wie Mongoose: ohne undefined, set laesst fehlende Felder stehen, overwrite entfernt sie
        toObject() { return Object.fromEntries(Object.entries(this).filter(([, value]) => value !== undefined)); }
        overwrite(data: Doc) { Object.keys(this).forEach(key => { delete this[key]; }); return this.set(data); }
        set(data: Doc) { Object.assign(this, data); return this; }
        async save() {
            if (this.gameId && docs.some(doc => doc !== this && doc.gameId === this.gameId)) throw Object.assign(new Error('duplicate'), { code: 11000 });
            if (!docs.includes(this)) docs.push(this);
            return this;
        }
        static async findOne(filter: Doc) {
            if (state.race) { state.race = false; docs.push(new Game({ _id: 'other', ...filter })); return null; }
            return docs.find(doc => matches(doc, filter)) ?? null;
        }
        static async findById(_id: string) { return docs.find(doc => String(doc._id) === _id) ?? null; }
    }
    return { Game, docs, state };
};

const backend = (file: string) => path.resolve(__dirname, '../backend/src', file);
const notify = vi.fn(async () => {});
const open = createGameModel();
const league = createGameModel();

const createResponse = () => {
    const result: { status: number; body: any } = { status: 200, body: null };
    let done: () => void;
    const finished = new Promise<void>(resolve => { done = resolve; });
    const res = { on: () => {}, status: (status: number) => { result.status = status; return res; }, json: (body: unknown) => { result.body = copy(body); done(); return res; } };
    return { res, result, finished };
};
type Handler = (req: unknown, res: unknown, next?: unknown) => unknown;
const callHandler = async (handler: Handler, params: Doc, body: unknown) => {
    const { res, result, finished } = createResponse();
    handler({ params, body: copy(body), query: {}, headers: {}, get: () => undefined }, res);
    await finished;
    return result;
};

type Post = (url: string, body: unknown) => Promise<{ status: number; body: any }>;
let server: Server;
let devPost: Post;
let livePost: Post;
let openController: Record<string, Handler>;
let leagueController: Record<string, Handler>;

beforeAll(async () => {
    const plugin = devLiveServer() as unknown as { configureServer: (server: unknown) => void };
    plugin.configureServer({ middlewares: { use: (_path: string, handler: Parameters<typeof createServer>[1]) => { server = createServer(handler as any); } } });
    await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve); });
    const { port } = server.address() as AddressInfo;
    devPost = async (url, body) => {
        const response = await fetch(`http://127.0.0.1:${port}/${url}`, { method: 'POST', body: JSON.stringify(body) });
        return { status: response.status, body: await response.json() };
    };

    const LiveModel = createLiveModel();
    vi.doMock(backend('models/LiveGame.ts'), () => ({ default: LiveModel }));
    vi.doMock(backend('models/LiveViewer.ts'), () => ({ default: {} }));
    vi.doMock(backend('models/KnechtSession.ts'), () => ({ default: { exists: async () => null } }));
    vi.doMock(backend('models/OpenGame.ts'), () => ({ default: open.Game }));
    vi.doMock(backend('models/LeagueGame.ts'), () => ({ default: league.Game }));
    vi.doMock(backend('util/notify.ts'), () => ({
        notify, cardTeam: () => null, describeResult: () => ({ title: '', winnerName: 'Anna A', opponents: '' }), gamePlayerNames: () => [],
        playerProfilePath: () => '', pushEndpointOf: () => null, resultImageUrl: () => '',
    }));
    const load = async (file: string) => (await import(/* @vite-ignore */ backend(file))).default;
    const live = await load('controllers/LiveGame.ts');
    const stream = await load('controllers/LiveStream.ts');
    openController = await load('controllers/OpenGame.ts');
    leagueController = await load('controllers/LeagueGame.ts');
    livePost = (url, body) => {
        const parts = url.split('/');
        if (parts.length === 1) return callHandler(live[parts[0]], {}, body);
        return callHandler(parts[1] === 'stream' ? stream[parts[2]] : live[parts[1]], { id: parts[0] }, body);
    };
}, 60_000);
afterAll(() => { server.close(); vi.resetModules(); }, 60_000);

const [first, second] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const team = (name: string) => ({ _id: 'placeholder', players: [{ _id: 'placeholder', name, score: 0 }] });
const match = (gameId?: unknown) => ({ _id: 'placeholder', team1: team('Anna'), team2: team('Ben'), ...(gameId !== undefined && { gameId }) });
const miss = { type: 'throw', player: 0, outcome: 'miss', time: 1, clock: 'server' };
const progress = (gameId?: unknown, actions: unknown[] = [], startTeamIndex: number | null = 0) => ({ match: match(gameId), actions, startTeamIndex, startedAt: 1 });

describe.each([['Dev-Server', () => devPost], ['Backend', () => livePost]] as const)('Live-Spiel: %s', (_name, getPost) => {
    const create = async (gameId?: unknown) => {
        const { body } = await getPost()('create', { ...progress(gameId, [], null), device: { name: 'Anna' } });
        return { id: body.game.id as string, code: body.code as string, token: body.token as string, deviceId: body.deviceId as string, game: body.game };
    };
    const sync = (live: { id: string; token: string }, baseVersion: number, body: unknown) => getPost()(`${live.id}/sync`, { token: live.token, baseVersion, ...body as object });

    it('liefert die Serverzeit', async () => {
        const before = Date.now();
        const { status, body } = await getPost()('time', undefined);
        expect(status).toBe(200);
        expect(body.now).toBeGreaterThanOrEqual(before);
        expect(body.now).toBeLessThanOrEqual(Date.now());
    });

    it('traegt die Spiel-ID im Live-Spiel, im match und im Livestream', async () => {
        const live = await create(first);
        expect(live.game).toMatchObject({ gameId: first, match: { gameId: first } });
        const started = await getPost()(`${live.id}/stream/start`, { audio: false });
        expect(started.body.gameId).toBe(first);
        const { body } = await getPost()(`${live.id}/wait`, {});
        expect(body.game.stream.gameId).toBe(first);
    });

    it('behaelt die ID bei Wuerfen und beim Zuruecknehmen, die Revanche bekommt im selben Live-Spiel eine neue', async () => {
        const live = await create(first);
        expect((await sync(live, 0, progress(first, [miss]))).body.game.gameId).toBe(first);
        expect((await sync(live, 1, progress(first, []))).body.game.gameId).toBe(first);
        const { body } = await sync(live, 2, progress(second, [], null));
        expect(body.game).toMatchObject({ id: live.id, gameId: second, match: { gameId: second } });
    });

    it('vergibt fuer aeltere Seiten selbst eine ID, neu nur bei der Revanche', async () => {
        const live = await create();
        const id = live.game.gameId;
        expect(isGameId(id)).toBe(true);
        expect((await sync(live, 0, progress(undefined, [{ ...miss, clock: undefined }]))).body.game.match.gameId).toBe(id);
        expect((await sync(live, 1, progress(undefined, []))).body.game.gameId).toBe(id);
        await sync(live, 2, progress(undefined, [miss]));
        const next = (await sync(live, 3, progress(undefined, [], null))).body.game.gameId;
        expect(isGameId(next)).toBe(true);
        expect(next).not.toBe(id);
    });

    it('nimmt keine ungueltige ID und keine unbekannte Uhr an', async () => {
        const live = await create({ $ne: null });
        expect(isGameId(live.game.gameId)).toBe(true);
        expect((await sync(live, 0, progress('kaputt', [miss]))).body.game.gameId).toBe(live.game.gameId);
        expect((await sync(live, 1, progress(first, [{ ...miss, clock: 'x' }]))).status).toBe(400);
        expect((await sync(live, 1, progress(first, [null]))).status).toBe(400);
    });

    it('laesst dasselbe Handy das Eintragen wiederholen, ein anderes nicht', async () => {
        const live = await create(first);
        const { body: other } = await getPost()('join', { code: live.code, device: { name: 'Ben', team: 1 } });
        expect((await getPost()(`${live.id}/claim`, { token: live.token })).status).toBe(200);
        expect((await getPost()(`${live.id}/claim`, { token: live.token })).status).toBe(200);
        expect((await getPost()(`${live.id}/claim`, { token: other.token })).status).toBe(409);
    });
});

// Regelversion (Wurfreihenfolge): alle Handys eines Spiels rechnen gleich, die neue gilt nur, wenn jedes sie kennt
describe.each([['Dev-Server', () => devPost], ['Backend', () => livePost]] as const)('Regelversion im Live-Spiel: %s', (_name, getPost) => {
    const withRules = (gameId: string, actions: unknown[] = [], startTeamIndex: number | null = 0) => {
        const body = progress(gameId, actions, startTeamIndex);
        return { ...body, match: { ...body.match, knechtRules: 2 } };
    };
    const create = async () => {
        const { body } = await getPost()('create', { ...withRules(first, [], null), device: { name: 'Anna', rules: 2 } });
        return { id: body.game.id as string, code: body.code as string, token: body.token as string, game: body.game };
    };
    const join = (code: string, device: object) => getPost()('join', { code, device: { name: 'Ben', team: 1, ...device } });
    const sync = (live: { id: string; token: string }, baseVersion: number, body: object) => getPost()(`${live.id}/sync`, { token: live.token, baseVersion, rules: 2, ...body });

    it('bleibt mit lauter neuen Handys bestehen, auch wenn eine Seite sie nicht mitschickt', async () => {
        const live = await create();
        expect(live.game.match.knechtRules).toBe(2);
        const { body: other } = await join(live.code, { rules: 2 });
        expect(other.game.match.knechtRules).toBe(2);
        expect((await sync(live, 1, progress(first, [miss]))).body.game.match.knechtRules).toBe(2);
    });

    it('faellt vor dem ersten Wurf fuer alle auf die alte zurueck, wenn ein aelteres Handy dazukommt', async () => {
        const live = await create();
        const { status, body } = await join(live.code, {});
        expect(status).toBe(200);
        expect('knechtRules' in body.game.match).toBe(false);
        // Das neue Handy schickt noch seine Version: im laufenden Spiel aendert sich nichts mehr
        expect('knechtRules' in (await sync(live, 1, withRules(first, [miss]))).body.game.match).toBe(false);
        // Revanche: das aeltere Handy ist noch dabei
        expect('knechtRules' in (await sync(live, 2, withRules(second, [], null))).body.game.match).toBe(false);
    });

    it('laesst ein aelteres Handy nach dem ersten Wurf nicht mehr dazu, der Stand bleibt unveraendert', async () => {
        const live = await create();
        await sync(live, 0, withRules(first, [miss]));
        expect((await join(live.code, {})).status).toBe(426);
        const { body } = await getPost()(`${live.id}/wait`, {});
        expect(body.game).toMatchObject({ version: 1, match: { knechtRules: 2 } });
        expect(body.game.devices).toHaveLength(1);
        expect((await join(live.code, { rules: 2 })).status).toBe(200);
    });

    it('die Revanche eines Spiels mit alter Reihenfolge bekommt die neue, das laufende nicht', async () => {
        const { body } = await getPost()('create', { ...progress(first, [miss]), device: { name: 'Anna' } });
        const live = { id: body.game.id, token: body.token };
        expect('knechtRules' in (await sync(live, 0, withRules(first, [miss, miss]))).body.game.match).toBe(false);
        expect((await sync(live, 1, withRules(second, [], null))).body.game.match.knechtRules).toBe(2);
    });
});

describe('Backend: Spiel speichern', () => {
    beforeEach(() => { open.docs.length = 0; league.docs.length = 0; notify.mockClear(); });
    const cases = [['offen', () => ({ ...open, create: openController.createOpenGame, update: openController.updateOpenGame, param: 'openGameId' })],
        ['Liga', () => ({ ...league, create: leagueController.createLeagueGame, update: leagueController.updateLeagueGame, param: 'leagueGameId' })]] as const;

    it.each(cases)('%s: speichert dasselbe Spiel nur einmal, mit dem letzten Stand und einem Push', async (_name, get) => {
        const { create, docs } = get();
        expect((await callHandler(create, {}, match(first))).status).toBe(201);
        const id = docs[0]._id;
        expect((await callHandler(create, {}, { ...match(first), referee: 'Rita' })).status).toBe(201);
        expect(docs).toHaveLength(1);
        expect(docs[0]).toMatchObject({ _id: id, referee: 'Rita', gameId: first });
        expect(notify).toHaveBeenCalledTimes(1);
        await callHandler(create, {}, match(second));
        expect(docs).toHaveLength(2);
    });

    it.each(cases)('%s: behaelt beim erneuten Speichern nichts, was inzwischen zurueckgenommen wurde', async (_name, get) => {
        const { create, docs } = get();
        await callHandler(create, {}, { ...match(first), events: [{ kind: 'reRack', teamIndex: 0, afterTurnIndex: 1, time: 5 }] });
        const id = docs[0]._id;
        await callHandler(create, {}, match(first));
        expect(docs).toHaveLength(1);
        expect(docs[0].events).toBeUndefined();
        expect(docs[0]._id).toBe(id);
    });

    it.each(cases)('%s: gleichzeitig gespeichert bleibt es ein Spiel', async (_name, get) => {
        const { create, docs, state } = get();
        state.race = true;
        expect((await callHandler(create, {}, match(first))).status).toBe(201);
        expect(docs).toHaveLength(1);
    });

    it.each(cases)('%s: Spiele ohne oder mit ungueltiger ID wie bisher', async (_name, get) => {
        const { create, docs } = get();
        for (const id of [undefined, undefined, 'kaputt', { $ne: null }]) expect((await callHandler(create, {}, match(id))).status).toBe(201);
        expect(docs.map(doc => doc.gameId)).toEqual([undefined, undefined, undefined, undefined]);
    });

    it.each(cases)('%s: speichert die Regelversion, ungueltige fallen weg, Bearbeiten aendert sie nicht', async (_name, get) => {
        const { create, update, docs, param } = get();
        await callHandler(create, {}, { ...match(first), knechtRules: 2 });
        await callHandler(create, {}, { ...match(second), knechtRules: 'neu' });
        await callHandler(create, {}, match());
        expect(docs.map(doc => doc.knechtRules)).toEqual([2, undefined, undefined]);
        await callHandler(update, { [param]: String(docs[0]._id) }, { referee: 'Rita', knechtRules: 1 });
        expect(docs[0]).toMatchObject({ referee: 'Rita', knechtRules: 2 });
    });

    it.each(cases)('%s: Bearbeiten aendert eine vorhandene ID nicht', async (_name, get) => {
        const { create, update, docs, param } = get();
        await callHandler(create, {}, match(first));
        await callHandler(update, { [param]: String(docs[0]._id) }, { referee: 'Rita', gameId: second });
        expect(docs[0]).toMatchObject({ referee: 'Rita', gameId: first });
    });
});
