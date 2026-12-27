import { createHash, randomBytes } from 'node:crypto';
import { isBindingTaken, LIVE_CODE_CHARS, LIVE_CODE_LENGTH, withJoinedDevice, type Game, type LiveCreate, type LiveDeviceBinding, type LiveGame, type LiveState } from '@bipo/shared';
import type { Db, Prisma } from '@bipo/db';
import { ApiError } from '../errors';
import { createLiveGameView } from './game';

const MINUTE_MS = 60 * 1000;
// Im Ticker steht nur, was gerade laeuft. Mit dem naechsten Wurf ist ein Spiel wieder da
const TICKER_MS = 15 * MINUTE_MS;
// Danach gilt ein Spiel als verlassen
const STALE_MS = 2 * 60 * MINUTE_MS;
const KEEP_MS = 24 * 60 * MINUTE_MS;
// Traegt ein Geraet so lange ein, ist es wohl abgestuerzt: Dann darf ein anderes
const SAVING_MS = MINUTE_MS;
const MAX_WAIT_MS = 25_000;
const MAX_DEVICES = 8;

const liveInclude = { devices: { orderBy: { joinedAt: 'asc' } } } satisfies Prisma.LiveGameInclude;
type LiveRow = Prisma.LiveGameGetPayload<{ include: typeof liveInclude }>;
type DeviceRow = LiveRow['devices'][number];
type Tx = Prisma.TransactionClient;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const toJson = (value: unknown) => value as Prisma.InputJsonValue;
const isRunning = ({ status, updatedAt }: LiveRow) => (status === 'live' || status === 'saving') && updatedAt.getTime() > Date.now() - STALE_MS;
const toDate = (value: unknown) => (typeof value === 'string' ? new Date(value) : null);
const toBinding = ({ side, position }: DeviceRow) => ({ side: side as LiveDeviceBinding['side'], position });

// Ohne Code und Schreibrechte: Zuschauen darf jeder
const toLiveGame = (row: LiveRow): LiveGame => {
    const game = row.game as unknown as Game;
    const state = row.state as unknown as LiveState;
    return {
        id: row.id, version: row.version, savingDeviceId: row.status === 'saving' ? row.savingDeviceId : null, endedBy: row.endedBy, updatedAt: row.updatedAt,
        status: (isRunning(row) ? row.status : row.status === 'done' ? 'done' : 'aborted') as LiveGame['status'],
        // In JSON sind Zeiten Text
        game: { ...game, competition: game.competition && { ...game.competition, startsAt: toDate(game.competition.startsAt) } },
        state: { ...state, startedAt: toDate(state.startedAt) },
        devices: row.devices.map(device => ({ id: device.id, name: device.name, joinedAt: device.joinedAt, ...toBinding(device) })),
    };
};

const checkBinding = ({ side, position }: LiveDeviceBinding, row: { game: unknown }) => {
    if (side !== null && position !== null && !(row.game as Game).sides[side].players[position]) throw new ApiError(400, 'Diesen Platz gibt es nicht');
};

export const createLive = (db: Db) => {
    // Wer auf eine Aenderung wartet. Im Arbeitsspeicher, weil es nur einen API-Container gibt
    const waiting = new Map<string, Set<() => void>>();
    const notify = (id: string) => waiting.get(id)?.forEach(wake => wake());

    const find = async (id: string) => {
        const row = await db.liveGame.findUnique({ where: { id }, include: liveInclude });
        if (!row) throw new ApiError(404, 'Dieses Live-Spiel gibt es nicht (mehr)');
        return row;
    };

    // Aendert ein Spiel, waehrend kein anderer es aendern kann. change gibt undefined zurueck, wenn alles bleibt
    type Change = (row: LiveRow, tx: Tx) => Promise<Prisma.LiveGameUpdateInput | undefined>;
    const update = async (where: Prisma.LiveGameWhereUniqueInput, change: Change) => {
        const result = await db.$transaction(async (tx) => {
            const { id } = await tx.liveGame.findUnique({ where, select: { id: true } }) ?? {};
            if (!id) return null;
            await tx.$queryRaw`SELECT id FROM live_games WHERE id = ${id}::uuid FOR UPDATE`;
            const row = await tx.liveGame.findUniqueOrThrow({ where: { id }, include: liveInclude });
            const data = await change(row, tx);
            if (!data) return { isAccepted: false, row };
            return { isAccepted: true, row: await tx.liveGame.update({ where: { id }, data: { ...data, version: { increment: 1 } }, include: liveInclude }) };
        });
        if (!result) throw new ApiError(404, 'Dieses Live-Spiel gibt es nicht (mehr)');
        if (result.isAccepted) notify(result.row.id);
        return { isAccepted: result.isAccepted, live: toLiveGame(result.row) };
    };
    // Nur fuer Geraete, die mitmachen
    const updateAs = (token: string, id: string, change: (row: LiveRow, me: DeviceRow, tx: Tx) => ReturnType<Change>) => update({ id }, (row, tx) => {
        const me = row.devices.find(({ tokenHash }) => tokenHash === hashToken(token));
        if (!me) throw new ApiError(404, 'Dieses Gerät ist nicht mehr dabei');
        return change(row, me, tx);
    });

    const cleanUp = () => db.liveGame.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - KEEP_MS) } } });
    const createDevice = (name: string | null, { side, position }: LiveDeviceBinding) => {
        const token = randomBytes(24).toString('base64url');
        return { token, data: { id: crypto.randomUUID(), tokenHash: hashToken(token), name, side, position } };
    };
    const getFreeCode = async () => {
        for (;;) {
            const code = Array.from(randomBytes(LIVE_CODE_LENGTH), byte => LIVE_CODE_CHARS[byte % LIVE_CODE_CHARS.length]).join('');
            if (!await db.liveGame.count({ where: { code } })) return code;
        }
    };

    return {
        create: async (input: LiveCreate) => {
            await cleanUp();
            const id = crypto.randomUUID();
            const game = await createLiveGameView(db, id, input);
            checkBinding(input.device.binding, { game });
            const { token, data } = createDevice(input.device.name, input.device.binding);
            const code = await getFreeCode();
            const row = await db.liveGame.create({ data: { id, code, game: toJson(game), state: toJson(input.state), devices: { create: data } }, include: liveInclude });
            return { live: toLiveGame(row), code, token, deviceId: data.id };
        },
        // Erst ab dem Anwurf: Vorher stehen Spieler noch bei "Wer faengt an?"
        list: async () => {
            const rows = await db.liveGame.findMany({ where: { status: 'live', updatedAt: { gt: new Date(Date.now() - TICKER_MS) } }, orderBy: { createdAt: 'desc' }, take: 20, include: liveInclude });
            return rows.map(toLiveGame).filter(({ state }) => state.startSide !== null);
        },
        // since: wartet, bis es einen neueren Stand gibt. null = in der Zeit ist nichts passiert
        read: async (id: string, since?: number) => {
            const wakers = waiting.get(id) ?? new Set();
            let wake = () => {};
            const change = new Promise<void>((resolve) => { wake = resolve; });
            // Schon vor dem Lesen anmelden, sonst geht eine Aenderung dazwischen verloren
            waiting.set(id, wakers.add(wake));
            const timer = setTimeout(wake, MAX_WAIT_MS);
            try {
                const row = await find(id);
                if (row.version !== since) return toLiveGame(row);
                if (!isRunning(row)) return null;
                await change;
                const changed = await find(id);
                return changed.version === since ? null : toLiveGame(changed);
            } finally {
                clearTimeout(timer);
                wakers.delete(wake);
                if (!wakers.size) waiting.delete(id);
            }
        },
        // Zum Code: Teams und belegte Plaetze, bevor man beitritt
        peek: async (code: string) => {
            const row = await db.liveGame.findUnique({ where: { code }, include: liveInclude });
            if (!row || !isRunning(row)) throw new ApiError(404, 'Zu diesem Code läuft gerade kein Spiel');
            return toLiveGame(row);
        },
        join: async (code: string, name: string | null, binding: LiveDeviceBinding) => {
            const { token, data } = createDevice(name, binding);
            const { live } = await update({ code }, async (row, tx) => {
                if (!isRunning(row)) throw new ApiError(404, 'Zu diesem Code läuft gerade kein Spiel');
                checkBinding(binding, row);
                const devices = row.devices.map(device => ({ id: device.id, ...toBinding(device) }));
                if (devices.length >= MAX_DEVICES) throw new ApiError(409, 'Es sind schon genug Handys dabei');
                if (isBindingTaken(devices, binding)) throw new ApiError(409, 'Dafür trägt schon ein anderes Handy ein');
                for (const { id, side, position } of withJoinedDevice(devices, { id: data.id, ...binding }))
                    if (id !== data.id) await tx.liveDevice.update({ where: { id }, data: { side, position } });
                return { devices: { create: data } };
            });
            return { live, code, token, deviceId: data.id };
        },
        bind: (id: string, token: string, binding: LiveDeviceBinding) => updateAs(token, id, async ({ devices, game }, me) => {
            checkBinding(binding, { game });
            if (isBindingTaken(devices.map(device => ({ id: device.id, ...toBinding(device) })), binding, me.id)) throw new ApiError(409, 'Dafür trägt schon ein anderes Handy ein');
            return { devices: { update: { where: { id: me.id }, data: { side: binding.side, position: binding.position } } } };
        }),
        // Selbst aussteigen oder ein anderes Geraet trennen (z.B. Akku leer). Ohne Geraet steht das Spiel auf Pause
        removeDevice: (id: string, token: string, deviceId: string) => updateAs(token, id, async ({ devices, state }) => {
            const leaving = devices.find(device => device.id === deviceId);
            if (!leaving) return undefined;
            const paused = { ...state as unknown as LiveState, isPaused: true, pausedBy: leaving.name, readyDeviceIds: [] };
            return { devices: { delete: { id: deviceId } }, ...devices.length === 1 && { state: toJson(paused) } };
        }),
        // Neuer Stand eines Geraets, nur auf Grundlage des aktuellen. Sonst muss es seine Wuerfe erst einsortieren
        sync: (id: string, token: string, version: number, state: LiveState) => updateAs(token, id, async row =>
            (row.status === 'live' && row.version === version ? { state: toJson(state), updatedAt: new Date() } : undefined)),
        // Eintragen beansprucht genau ein Geraet ("saving"), danach ist das Spiel fertig ("done") oder wieder frei ("live")
        setStatus: (id: string, token: string, status: LiveGame['status']) => updateAs(token, id, async (row, me) => {
            const isMine = row.status === 'saving' && row.savingDeviceId === me.id;
            const isStuck = row.status === 'saving' && row.updatedAt.getTime() < Date.now() - SAVING_MS;
            const isAllowed = { saving: row.status === 'live' || isStuck, live: isMine, done: row.status === 'live' || isMine, aborted: row.status === 'live' || isMine || isStuck }[status];
            return isAllowed ? { status, savingDeviceId: status === 'saving' ? me.id : null, ...(status === 'done' || status === 'aborted') && { endedBy: me.name } } : undefined;
        }),
    };
};
