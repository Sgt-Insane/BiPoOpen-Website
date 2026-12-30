import { createHash, randomBytes } from "node:crypto";
import {
  createLiveState,
  isBindingTaken,
  withJoinedDevice,
  type Game,
  type LiveCreate,
  type LiveDeviceBinding,
  type LiveGame,
  type LiveState,
  type streamStartSchema,
  type TeamIndex,
  type Viewer,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import type { z } from "zod";
import { ApiError } from "../errors";
import { findPlayer } from "../players/service";
import { createWaiting } from "../waiting";
import { createLiveGameView } from "./game";
import { getFreePin } from "./pin";
import { createStreams } from "./streams";

const MINUTE_MS = 60 * 1000;
// Im Ticker steht nur, was gerade laeuft. Mit dem naechsten Wurf ist ein Spiel wieder da
const TICKER_MS = 15 * MINUTE_MS;
// Danach gilt ein Spiel als verlassen
const STALE_MS = 2 * 60 * MINUTE_MS;
const KEEP_MS = 24 * 60 * MINUTE_MS;
// Traegt ein Geraet so lange ein, ist es wohl abgestuerzt: Dann darf ein anderes
const SAVING_MS = MINUTE_MS;
const MAX_DEVICES = 8;

const liveInclude = {
  devices: { orderBy: { joinedAt: "asc" } },
} satisfies Prisma.LiveGameInclude;
type LiveRow = Prisma.LiveGameGetPayload<{ include: typeof liveInclude }>;
type DeviceRow = LiveRow["devices"][number];
type Tx = Prisma.TransactionClient;

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const toJson = (value: unknown) => value as Prisma.InputJsonValue;
const isRunning = ({ status, updatedAt }: LiveRow) =>
  (status === "live" || status === "saving") &&
  updatedAt.getTime() > Date.now() - STALE_MS;
const toDate = (value: unknown) =>
  typeof value === "string" ? new Date(value) : null;
const toBinding = ({ side, position }: DeviceRow) => ({
  side: side as LiveDeviceBinding["side"],
  position,
});

// Ohne PIN und Schreibrechte: Zuschauen darf jeder
const toView = (row: LiveRow, stream: LiveGame["stream"]): LiveGame => {
  const game = row.game as unknown as Game;
  const state = row.state as unknown as LiveState;
  return {
    stream,
    id: row.id,
    version: row.version,
    savingDeviceId: row.status === "saving" ? row.savingDeviceId : null,
    endedBy: row.endedBy,
    nextId: row.nextId,
    updatedAt: row.updatedAt,
    status: (isRunning(row)
      ? row.status
      : row.status === "done"
        ? "done"
        : "aborted") as LiveGame["status"],
    // In JSON sind Zeiten Text
    game: {
      ...game,
      competition: game.competition && {
        ...game.competition,
        startsAt: toDate(game.competition.startsAt),
      },
    },
    state: { ...state, startedAt: toDate(state.startedAt) },
    devices: row.devices.map((device) => ({
      id: device.id,
      name: device.name,
      joinedAt: device.joinedAt,
      ...toBinding(device),
    })),
  };
};

const checkBinding = (
  { side, position }: LiveDeviceBinding,
  row: { game: unknown },
) => {
  if (
    side !== null &&
    position !== null &&
    !(row.game as Game).sides[side].players[position]
  )
    throw new ApiError(400, "Diesen Platz gibt es nicht");
};

export type LiveService = ReturnType<typeof createLive>;
export const createLive = (db: Db) => {
  const waiting = createWaiting();
  const streams = createStreams();
  const toLiveGame = (row: LiveRow) => toView(row, streams.get(row.id));

  const find = async (id: string) => {
    const row = await db.liveGame.findUnique({
      where: { id },
      include: liveInclude,
    });
    if (!row) throw new ApiError(404, "Dieses Live-Spiel gibt es nicht (mehr)");
    return row;
  };

  // Aendert ein Spiel, waehrend kein anderer es aendern kann. change gibt undefined zurueck, wenn alles bleibt
  type Change = (
    row: LiveRow,
    tx: Tx,
  ) => Promise<Prisma.LiveGameUpdateInput | undefined>;
  const update = async (
    where: Prisma.LiveGameWhereUniqueInput,
    change: Change,
  ) => {
    const result = await db.$transaction(async (tx) => {
      const { id } =
        (await tx.liveGame.findUnique({ where, select: { id: true } })) ?? {};
      if (!id) return null;
      await tx.$queryRaw`SELECT id FROM live_games WHERE id = ${id}::uuid FOR UPDATE`;
      const row = await tx.liveGame.findUniqueOrThrow({
        where: { id },
        include: liveInclude,
      });
      const data = await change(row, tx);
      if (!data) return { isAccepted: false, row };
      return {
        isAccepted: true,
        row: await tx.liveGame.update({
          where: { id },
          data: { ...data, version: { increment: 1 } },
          include: liveInclude,
        }),
      };
    });
    if (!result)
      throw new ApiError(404, "Dieses Live-Spiel gibt es nicht (mehr)");
    if (result.isAccepted) waiting.notify(result.row.id);
    return { isAccepted: result.isAccepted, live: toLiveGame(result.row) };
  };
  // Nur fuer Geraete, die mitmachen
  const updateAs = (
    token: string,
    id: string,
    change: (row: LiveRow, me: DeviceRow, tx: Tx) => ReturnType<Change>,
  ) =>
    update({ id }, (row, tx) => {
      const me = row.devices.find(
        ({ tokenHash }) => tokenHash === hashToken(token),
      );
      if (!me) throw new ApiError(404, "Dieses Gerät ist nicht mehr dabei");
      return change(row, me, tx);
    });

  const cleanUp = () =>
    db.liveGame.deleteMany({
      where: { updatedAt: { lt: new Date(Date.now() - KEEP_MS) } },
    });
  const createDevice = (
    name: string | null,
    { side, position }: LiveDeviceBinding,
  ) => {
    const token = randomBytes(24).toString("base64url");
    return {
      token,
      data: {
        id: crypto.randomUUID(),
        tokenHash: hashToken(token),
        name,
        side,
        position,
      },
    };
  };

  const insert = async (
    tx: Tx,
    {
      device,
      state,
      ...input
    }: Omit<LiveCreate, "device"> & Partial<Pick<LiveCreate, "device">>,
    // Aus einer Lobby oder als Revanche: Die PIN bleibt
    pin?: string | null,
    pushed?: Pick<LiveRow, "livePushedAt" | "streamPushedAt">,
  ) => {
    const code = pin ?? (await getFreePin(tx));
    const id = crypto.randomUUID();
    const game = await createLiveGameView(tx, id, input);
    if (device) checkBinding(device.binding, { game });
    const created = device && createDevice(device.name, device.binding);
    const row = await tx.liveGame.create({
      data: {
        id,
        code,
        game: toJson(game),
        state: toJson(state),
        livePushedAt: pushed?.livePushedAt,
        streamPushedAt: pushed?.streamPushedAt,
        devices: { create: created?.data ?? [] },
      },
      include: liveInclude,
    });
    return { row, code, created };
  };

  // Zuschauer und Handys am Tisch erfahren mit dem naechsten Stand vom Live-Video. updatedAt bleibt: Es ist kein Wurf
  const announceStream = async (id: string) => {
    const { updatedAt } = await find(id);
    await db.liveGame.update({
      where: { id },
      data: { version: { increment: 1 }, updatedAt },
    });
    waiting.notify(id);
  };

  // Wer filmt: zuerst das Profil des Handys, sonst das angemeldete Konto. Ohne beides bleibt es offen
  const getStreamer = async (
    name: string | null | undefined,
    user: Viewer["user"],
  ) => {
    if (name) {
      const player = await findPlayer(db, name);
      return {
        name: player?.name ?? name.replace(/\s+/g, " "),
        imageId: player?.imageId ?? null,
      };
    }
    if (!user) return null;
    const player = await db.player.findFirst({
      where: { user: { id: user.id } },
      select: { name: true, imageId: true },
    });
    return player ?? { name: user.name, imageId: null };
  };

  return {
    // Bewusst ohne PIN: Ein laufendes Spiel filmen darf jeder am Tisch
    startStream: async (
      id: string,
      { hasAudio, name, leftSide = null }: z.infer<typeof streamStartSchema>,
      user: Viewer["user"],
    ) => {
      const row = await find(id);
      if (!isRunning(row))
        throw new ApiError(404, "Das Spiel läuft nicht mehr");
      const streamer = await getStreamer(name, user);
      const { token } = streams.start(id, { hasAudio, streamer, leftSide });
      await announceStream(id);
      return { token, live: toLiveGame(row) };
    },
    stopStream: async (id: string, token: string) => {
      streams.stop(id, token);
      await announceStream(id);
    },
    // Die Kamera steht jetzt anders: Alle Zuschauer sehen das Spielfeld sofort passend zum Bild
    setStreamSide: async (
      id: string,
      token: string,
      leftSide: TeamIndex | null,
    ) => {
      streams.setLeftSide(id, token, leftSide);
      await announceStream(id);
    },
    // Ohne neue Version: Sonst muessten die Handys am Tisch ihre Wuerfe bei jedem Zuschauer neu einsortieren
    setViewerCount: (id: string, token: string, viewerCount: number) => {
      streams.setViewerCount(id, token, viewerCount);
      waiting.notify(id);
    },
    streams,
    create: async (input: LiveCreate) => {
      await cleanUp();
      const { row, code, created } = await insert(db, input);
      return {
        live: toLiveGame(row),
        code,
        token: created!.token,
        deviceId: created!.data.id,
      };
    },
    // Eingetragen und gleich weiter: dieselben Teams und Handys. Das erste Handy legt das neue Spiel an, die anderen kommen nach
    rematch: async (id: string, token: string) => {
      const tokenHash = hashToken(token);
      const { next, deviceId, isNew } = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM live_games WHERE id = ${id}::uuid FOR UPDATE`;
        const old = await tx.liveGame.findUnique({
          where: { id },
          include: liveInclude,
        });
        const me = await tx.liveDevice.findUnique({ where: { tokenHash } });
        if (
          !old ||
          !me ||
          (me.liveGameId !== id && me.liveGameId !== old.nextId)
        )
          throw new ApiError(404, "Dieses Gerät ist nicht mehr dabei");
        if (old.nextId)
          return {
            next: await tx.liveGame.findUniqueOrThrow({
              where: { id: old.nextId },
              include: liveInclude,
            }),
            deviceId: me.id,
            isNew: false,
          };
        if (old.status !== "saving" || old.savingDeviceId !== me.id)
          throw new ApiError(409, "Das Spiel ist noch nicht eingetragen");
        const { stage, matchupId, location, sides } =
          old.game as unknown as Game;
        const input = {
          stageId: stage?.id,
          matchupId,
          location,
          state: createLiveState((old.state as unknown as LiveState).cupColors),
          sides: sides.map(({ team, players }) => ({
            teamId: team?.id,
            players: players.map(({ player }) => ({ name: player!.name })),
          })) as LiveCreate["sides"],
        };
        await tx.liveGame.update({ where: { id }, data: { code: null } });
        const { row } = await insert(tx, input, old.code, old);
        await tx.liveDevice.updateMany({
          where: { liveGameId: id },
          data: { liveGameId: row.id },
        });
        await tx.liveGame.update({
          where: { id },
          data: {
            status: "done",
            savingDeviceId: null,
            endedBy: me.name,
            nextId: row.id,
            version: { increment: 1 },
          },
        });
        return {
          next: await tx.liveGame.findUniqueOrThrow({
            where: { id: row.id },
            include: liveInclude,
          }),
          deviceId: me.id,
          isNew: true,
        };
      });
      if (isNew) waiting.notify(id);
      return { live: toLiveGame(next), code: next.code!, token, deviceId };
    },
    // Vor dem ersten Wurf zurueck in die Lobby. Nach der Transaktion muss notify folgen
    abortUnstarted: async (tx: Tx, id: string, endedBy: string) => {
      const row = await tx.liveGame.findUnique({ where: { id } });
      if ((row?.state as unknown as LiveState | undefined)?.actions.length)
        throw new ApiError(409, "Das Spiel läuft schon");
      await tx.liveGame.updateMany({
        where: { id, status: "live" },
        // Die Lobby gibt ihre PIN dem naechsten Spiel
        data: {
          status: "aborted",
          endedBy,
          code: null,
          version: { increment: 1 },
        },
      });
    },
    notify: waiting.notify,
    // Aus einer Lobby: Die Handys treten danach selbst bei
    createEmpty: async (
      tx: Tx,
      input: Omit<LiveCreate, "device">,
      pin: string,
    ) => (await insert(tx, input, pin)).row.id,
    // PIN eines laufenden Spiels, null wenn es vorbei ist
    getRunning: async (tx: Tx, id: string) => {
      const row = await tx.liveGame.findUnique({
        where: { id },
        include: liveInclude,
      });
      return row?.code && isRunning(row)
        ? { code: row.code, game: toLiveGame(row).game }
        : null;
    },
    // Erst ab dem Anwurf: Vorher stehen Spieler noch bei "Wer faengt an?"
    list: async () => {
      const rows = await db.liveGame.findMany({
        where: {
          status: "live",
          updatedAt: { gt: new Date(Date.now() - TICKER_MS) },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: liveInclude,
      });
      return rows
        .map(toLiveGame)
        .filter(({ state }) => state.startSide !== null);
    },
    // since: wartet, bis es einen neueren Stand gibt. null = in der Zeit ist nichts passiert
    // viewerCount: wartet zusaetzlich auf eine andere Zahl an Zuschauern des Live-Videos
    read: (id: string, since?: number, viewerCount?: number) =>
      waiting.waitFor(id, async () => {
        const row = await find(id);
        const hasNewCount =
          viewerCount !== undefined &&
          viewerCount !== (streams.get(id)?.viewerCount ?? 0);
        if (row.version !== since || hasNewCount) return toLiveGame(row);
        return isRunning(row) ? undefined : null;
      }),
    // Zur PIN: Teams und belegte Plaetze, bevor man beitritt
    peek: async (code: string) => {
      const row = await db.liveGame.findUnique({
        where: { code },
        include: liveInclude,
      });
      if (!row || !isRunning(row))
        throw new ApiError(404, "Zu dieser PIN läuft gerade kein Spiel");
      return toLiveGame(row);
    },
    join: async (
      code: string,
      name: string | null,
      binding: LiveDeviceBinding,
    ) => {
      const { token, data } = createDevice(name, binding);
      const { live } = await update({ code }, async (row, tx) => {
        if (!isRunning(row))
          throw new ApiError(404, "Zu dieser PIN läuft gerade kein Spiel");
        checkBinding(binding, row);
        const devices = row.devices.map((device) => ({
          id: device.id,
          ...toBinding(device),
        }));
        if (devices.length >= MAX_DEVICES)
          throw new ApiError(409, "Es sind schon genug Handys dabei");
        if (isBindingTaken(devices, binding))
          throw new ApiError(409, "Dafür trägt schon ein anderes Handy ein");
        for (const { id, side, position } of withJoinedDevice(devices, {
          id: data.id,
          ...binding,
        }))
          if (id !== data.id)
            await tx.liveDevice.update({
              where: { id },
              data: { side, position },
            });
        return { devices: { create: data } };
      });
      return { live, code, token, deviceId: data.id };
    },
    bind: (id: string, token: string, binding: LiveDeviceBinding) =>
      updateAs(token, id, async ({ devices, game }, me) => {
        checkBinding(binding, { game });
        if (
          isBindingTaken(
            devices.map((device) => ({ id: device.id, ...toBinding(device) })),
            binding,
            me.id,
          )
        )
          throw new ApiError(409, "Dafür trägt schon ein anderes Handy ein");
        return {
          devices: {
            update: {
              where: { id: me.id },
              data: { side: binding.side, position: binding.position },
            },
          },
        };
      }),
    // Selbst aussteigen oder ein anderes Geraet trennen (z.B. Akku leer). Ohne Geraet steht das Spiel auf Pause
    removeDevice: (id: string, token: string, deviceId: string) =>
      updateAs(token, id, async ({ devices, state }) => {
        const leaving = devices.find((device) => device.id === deviceId);
        if (!leaving) return undefined;
        const paused = {
          ...(state as unknown as LiveState),
          isPaused: true,
          pausedBy: leaving.name,
          readyDeviceIds: [],
        };
        return {
          devices: { delete: { id: deviceId } },
          ...(devices.length === 1 && { state: toJson(paused) }),
        };
      }),
    // Neuer Stand eines Geraets, nur auf Grundlage des aktuellen. Sonst muss es seine Wuerfe erst einsortieren
    sync: (id: string, token: string, version: number, state: LiveState) =>
      updateAs(token, id, async (row) =>
        row.status === "live" && row.version === version
          ? {
              // Alle Handys rechnen den Spielstand selbst aus: Die Regelversion bleibt das ganze Spiel gleich
              state: toJson({
                ...state,
                rules: (row.state as unknown as LiveState).rules,
              }),
              updatedAt: new Date(),
            }
          : undefined,
      ),
    // Eintragen beansprucht genau ein Geraet ("saving"), danach ist das Spiel fertig ("done") oder wieder frei ("live")
    setStatus: (id: string, token: string, status: LiveGame["status"]) =>
      updateAs(token, id, async (row, me) => {
        const isMine = row.status === "saving" && row.savingDeviceId === me.id;
        const isStuck =
          row.status === "saving" &&
          row.updatedAt.getTime() < Date.now() - SAVING_MS;
        const isAllowed = {
          saving: row.status === "live" || isStuck,
          live: isMine,
          done: row.status === "live" || isMine,
          aborted: row.status === "live" || isMine || isStuck,
        }[status];
        return isAllowed
          ? {
              status,
              savingDeviceId: status === "saving" ? me.id : null,
              ...((status === "done" || status === "aborted") && {
                endedBy: me.name,
              }),
            }
          : undefined;
      }),
  };
};
