import type { Plugin } from 'vite';
import crypto from 'crypto';
import { cleanKnechtRules, isBindingTaken, knowsRules, rulesForNewGame, withJoinedDevice, withKnechtRules } from './src/components/frontend/biPoKnecht/liveDevices';
import { isGameId } from './src/util/gameId';

// Nur fuer den lokalen Entwicklungsserver (Demo-Modus): Live-Spiele im Arbeitsspeicher statt in der echten Datenbank.
// Gleiche Endpunkte wie das Backend (/live/...), erreichbar unter /__live/... - alle Handys im WLAN oder ueber
// den Tunnel teilen sich so dasselbe Live-Spiel. Nach einem Neustart des Dev-Servers ist alles weg.

type Device = { id: string; token: string; name: string | null; team: number | null; player: number | null; joinedAt: number; rules?: number };
type Match = { gameId?: string; knechtRules?: number; team1?: { players?: unknown[] }; team2?: { players?: unknown[] } };
type LiveGame = {
    id: string; gameId: string; code: string; match: Match; startTeamIndex: number | null; startedAt: number | null;
    actions: unknown[]; version: number; status: 'live' | 'saving' | 'done' | 'aborted'; createdAt: number; updatedAt: number;
    devices: Device[]; savingBy: string | null; endedBy: string | null; paused?: boolean; pausedBy?: string | null; pauseReady?: string[];
    stream?: { id: string; token: string; audio: boolean; startedAt: number; seenAt: number } | null;
};
// Zuschauer beim Verbindungsaufbau zum Livestream (wie models/LiveViewer.ts im Backend)
type Viewer = { id: string; streamId: string; offer: string; taken: boolean; answer: string | null; rejected: boolean };
const viewers = new Map<string, Viewer>();
const STREAM_ALIVE_MS = 30 * 1000;
const waitFor = async <T>(load: () => T | null | undefined, wait: unknown): Promise<T | null> => {
    const deadline = Date.now() + Math.max(0, Math.min(Number(wait ?? 0) || 0, 8000));
    while (true) {
        const result = load();
        if (result || Date.now() + 100 > deadline) return result ?? null;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
};

const STALE_MS = 2 * 60 * 60 * 1000;
// Wie das Backend: im Ticker nur, was sich in den letzten 15 Minuten geaendert hat (pausierte als pausiert)
const TICKER_MS = 15 * 60 * 1000;
const MAX_DEVICES = 8;
const isInTicker = (game: LiveGame) => game.status === 'live' && isFresh(game) && game.updatedAt > Date.now() - TICKER_MS;
const games = new Map<string, LiveGame>();

const randomCode = () => String(crypto.randomInt(1000, 10000));
const randomToken = () => crypto.randomBytes(18).toString('hex');
const randomId = () => crypto.randomBytes(6).toString('hex');
const isFresh = (game: LiveGame) => (game.status === 'live' || game.status === 'saving') && game.updatedAt > Date.now() - STALE_MS;
// Wie das Backend: aus einer Lobby gestartet, behaelt das Spiel deren PIN (Lobbys kennt dieser Server nicht)
const uniqueCode = (lobbyCode?: unknown) => {
    const isUsed = (code: string) => [...games.values()].some(game => game.code === code && isFresh(game));
    if (typeof lobbyCode === 'string' && /^\d{4}$/.test(lobbyCode) && !isUsed(lobbyCode)) return lobbyCode;
    let code = randomCode();
    while (isUsed(code)) code = randomCode();
    return code;
};
// Wie das Backend: ohne Code und Schreibrechte
const isValidActions = (actions: any) => Array.isArray(actions)
    && actions.every(action => !!action && typeof action === 'object' && [undefined, 'server', 'local'].includes(action.clock));
// Wie util/gameId.ts im Backend: die ID vom Handy, sonst die bisherige, bei einer Revanche ohne ID eine neue
const resolveGameId = (raw: unknown, current?: LiveGame, next?: { actions?: unknown[]; startTeamIndex?: number | null }) => {
    if (isGameId(raw)) return raw.toLowerCase();
    const isRematch = !!current?.actions.length && !next?.actions?.length && next?.startTeamIndex === null;
    return current && !isRematch ? current.gameId : crypto.randomUUID();
};
const toPublic = ({ code: _code, devices, stream, ...game }: LiveGame) => ({
    ...game,
    stream: stream && stream.seenAt > Date.now() - STREAM_ALIVE_MS ? { id: stream.id, audio: stream.audio, startedAt: stream.startedAt, gameId: game.gameId } : null,
    devices: devices.map(({ token: _token, ...device }) => device),
});
const deviceOf = (game: LiveGame, token: unknown) => typeof token === 'string' && token ? game.devices.find(device => device.token === token) : undefined;
const findByCode = (code: string) => [...games.values()].find(item => item.code === code && isFresh(item));
const cleanName = (name: unknown) => typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : null;

const readBinding = (body: any, match: Match) => {
    const team = body?.team ?? null;
    const player = body?.player ?? null;
    if (team === null) return player === null ? { team: null, player: null } : null;
    if (team !== 0 && team !== 1) return null;
    const count = (team === 0 ? match.team1 : match.team2)?.players?.length ?? 0;
    if (player !== null && (!Number.isInteger(player) || player < 0 || player >= count)) return null;
    return { team: team as number, player: player as number | null };
};

const readBody = (req: import('http').IncomingMessage) => new Promise<any>((resolve) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); } });
});

export const devLiveServer = (): Plugin => ({
    name: 'bipo-dev-live',
    apply: 'serve',
    configureServer(server) {
        server.middlewares.use('/__live', async (req, res) => {
            const send = (status: number, body: unknown) => {
                res.statusCode = status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(body));
            };
            const url = (req.url ?? '/').split('?')[0];
            const parts = url.split('/').filter(Boolean);
            const body = req.method === 'POST' ? await readBody(req) : {};
            const touch = (game: LiveGame) => { game.version++; game.updatedAt = Date.now(); };

            if (req.method === 'GET' && parts[0] === 'list')
                return send(200, { games: [...games.values()].filter(isInTicker).sort((a, b) => b.updatedAt - a.updatedAt).map(toPublic) });

            // Serverzeit fuer die gemeinsame Uhr (serverClock.ts)
            if (req.method === 'POST' && parts[0] === 'time') return send(200, { now: Date.now() });

            if (req.method === 'POST' && parts[0] === 'create') {
                if (!body?.match || !isValidActions(body.actions)) return send(400, { message: 'invalid game' });
                const now = Date.now();
                const device: Device = { id: randomId(), token: randomToken(), name: cleanName(body.device?.name), ...(readBinding(body.device, body.match) ?? { team: null, player: null }), joinedAt: now, rules: cleanKnechtRules(body.device?.rules) };
                const gameId = resolveGameId(body.match.gameId);
                const game: LiveGame = {
                    id: crypto.randomBytes(12).toString('hex'), code: uniqueCode(body.lobbyCode),
                    gameId, match: withKnechtRules({ ...body.match, gameId }, rulesForNewGame(body.match.knechtRules, [device])), startTeamIndex: body.startTeamIndex ?? null, startedAt: body.startedAt ?? null,
                    actions: body.actions, version: 0, status: 'live', createdAt: now, updatedAt: now,
                    devices: [device], savingBy: null, endedBy: null,
                };
                games.set(game.id, game);
                return send(201, { game: toPublic(game), code: game.code, token: device.token, deviceId: device.id });
            }

            if (req.method === 'POST' && parts[0] === 'peek') {
                const game = findByCode(String(body?.code ?? '').trim().toUpperCase());
                if (!game) return send(404, { message: 'not found' });
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && parts[0] === 'join') {
                const game = findByCode(String(body?.code ?? '').trim().toUpperCase());
                if (!game) return send(404, { message: 'not found' });
                const binding = readBinding(body?.device, game.match);
                if (!binding || binding.team === null) return send(400, { message: 'invalid binding' });
                if (game.devices.length >= MAX_DEVICES) return send(409, { message: 'full' });
                if (isBindingTaken(game.devices, binding)) return send(409, { message: 'taken' });
                const device: Device = { id: randomId(), token: randomToken(), name: cleanName(body.device?.name), ...binding, joinedAt: Date.now(), rules: cleanKnechtRules(body.device?.rules) };
                // Wie das Backend: aeltere Seite vor dem ersten Wurf -> alle nach der alten Reihenfolge, danach nicht mehr dazu
                if (!knowsRules(device, game.match.knechtRules)) {
                    if (game.actions.length) return send(426, { message: 'outdated' });
                    game.match = withKnechtRules(game.match, undefined);
                }
                game.devices = withJoinedDevice(game.devices, device);
                touch(game);
                return send(200, { game: toPublic(game), code: game.code, token: device.token, deviceId: device.id });
            }

            const game = games.get(parts[0] ?? '');
            if (!game) return send(404, { message: 'not found' });

            if (req.method === 'GET' && parts.length === 1) return send(200, { game: toPublic(game) });

            // Long-Polling wie im Backend: antworten, sobald sich die Version aendert, sonst nach wait ms "unveraendert"
            if (req.method === 'POST' && parts[1] === 'wait') {
                const since = typeof body?.since === 'number' ? body.since : null;
                const deadline = Date.now() + Math.max(0, Math.min(Number(body?.wait ?? 0) || 0, 8000));
                let closed = false;
                res.on('close', () => { closed = true; });
                while (since !== null && game.version === since && Date.now() + 100 <= deadline && !closed) await new Promise(resolve => setTimeout(resolve, 100));
                if (closed) return;
                return send(200, since !== null && game.version === since ? { unchanged: true, version: since } : { game: toPublic(game) });
            }

            // Livestream (wie controllers/LiveStream.ts im Backend)
            if (req.method === 'POST' && parts[1] === 'stream') {
                const stream = game.stream;
                const isOwner = !!stream && stream.token === body?.token;
                if (parts[2] === 'start') {
                    if (game.status !== 'live' && game.status !== 'saving') return send(404, { message: 'not found' });
                    game.stream = { id: randomId(), token: randomToken(), audio: !!body.audio, startedAt: Date.now(), seenAt: Date.now() };
                    game.version++;
                    return send(201, { streamId: game.stream.id, token: game.stream.token, gameId: game.gameId });
                }
                if (parts[2] === 'join') {
                    if (!stream || stream.seenAt < Date.now() - STREAM_ALIVE_MS) return send(404, { message: 'ended' });
                    const viewer: Viewer = { id: randomId(), streamId: stream.id, offer: String(body?.offer), taken: false, answer: null, rejected: false };
                    viewers.set(viewer.id, viewer);
                    return send(201, { viewerId: viewer.id });
                }
                if (parts[2] === 'answered') {
                    const viewer = await waitFor(() => [viewers.get(String(body?.viewerId))].find(entry => entry?.answer || entry?.rejected), body?.wait);
                    return viewer?.rejected ? send(409, { message: 'full' }) : send(200, { answer: viewer?.answer ?? null });
                }
                if (!isOwner) return send(404, { message: 'not found' });
                if (parts[2] === 'stop') {
                    game.stream = null;
                    game.version++;
                    return send(200, {});
                }
                if (parts[2] === 'answer') {
                    const viewer = viewers.get(String(body?.viewerId));
                    if (viewer) Object.assign(viewer, { answer: body.answer ?? null, rejected: !body.answer });
                    return send(200, {});
                }
                if (parts[2] === 'poll') {
                    stream.seenAt = Date.now();
                    const waiting = await waitFor(() => {
                        const list = [...viewers.values()].filter(viewer => viewer.streamId === stream.id && !viewer.taken);
                        return list.length ? list : null;
                    }, body?.wait) ?? [];
                    waiting.forEach(viewer => { viewer.taken = true; });
                    return send(200, { viewers: waiting.map(({ id, offer }) => ({ id, offer })) });
                }
            }

            const me = deviceOf(game, body?.token);
            if (!me) return send(404, { message: 'not found' });

            if (req.method === 'POST' && parts[1] === 'sync') {
                if (body.baseVersion !== game.version || game.status !== 'live') return send(409, { game: toPublic(game) });
                if (!isValidActions(body.actions)) return send(400, { message: 'invalid payload' });
                if (body.match?.team1?.players && body.match?.team2?.players) {
                    const gameId = resolveGameId(body.match.gameId, game, body);
                    if (cleanKnechtRules(body.rules)) me.rules = body.rules;
                    // Die Regelversion bleibt das ganze Spiel gleich, nur die Revanche darf eine andere haben
                    const rules = gameId === game.gameId ? game.match.knechtRules : rulesForNewGame(body.match.knechtRules, game.devices);
                    game.gameId = gameId;
                    game.match = withKnechtRules({ ...body.match, gameId }, rules);
                }
                game.actions = body.actions;
                if (body.startTeamIndex !== undefined) game.startTeamIndex = body.startTeamIndex;
                if (typeof body.paused === 'boolean') game.paused = body.paused;
                if (typeof body.pausedBy === 'string' || body.pausedBy === null) game.pausedBy = body.pausedBy;
                if (Array.isArray(body.pauseReady)) game.pauseReady = body.pauseReady.filter((id: unknown) => typeof id === 'string').slice(0, MAX_DEVICES);
                if (typeof body.startedAt === 'number') game.startedAt = body.startedAt;
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && parts[1] === 'bind') {
                const binding = readBinding(body, game.match);
                if (!isFresh(game) || !binding) return send(400, { message: 'invalid binding' });
                if (isBindingTaken(game.devices, binding, me.id)) return send(409, { message: 'taken' });
                Object.assign(me, binding);
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && (parts[1] === 'leave' || parts[1] === 'kick')) {
                const target = parts[1] === 'leave' ? me.id : game.devices.find(device => device.id === body?.deviceId)?.id;
                if (!target) return send(404, { message: 'not found' });
                game.devices = game.devices.filter(device => device.id !== target);
                // Letztes Handy weg: Spiel pausiert (Ticker zeigt es 15 Minuten als pausiert, nach 2 h ist es weg)
                if (!game.devices.length) Object.assign(game, { paused: true, pausedBy: me.name, pauseReady: [] });
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && parts[1] === 'claim') {
                if (game.status !== 'live' && !(game.status === 'saving' && game.savingBy === me.id)) return send(409, { game: toPublic(game) });
                Object.assign(game, { status: 'saving', savingBy: me.id });
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && parts[1] === 'release') {
                if (game.status !== 'saving' || game.savingBy !== me.id) return send(409, { game: toPublic(game) });
                Object.assign(game, { status: 'live', savingBy: null });
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            if (req.method === 'POST' && parts[1] === 'finish') {
                Object.assign(game, { status: body.status === 'done' ? 'done' : 'aborted', endedBy: me.name, savingBy: null });
                touch(game);
                return send(200, { game: toPublic(game) });
            }

            send(404, { message: 'not found' });
        });
    },
});
