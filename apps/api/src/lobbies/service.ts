import {
  createLiveState,
  getPlayerKey,
  MAX_LOBBY_SIDE,
  type LiveCreate,
  type Lobby,
  type LobbyKind,
  type LocationInput,
  type Pair,
} from "@bipo/shared";
import { Prisma, type Db } from "@bipo/db";
import { ApiError } from "../errors";
import { getFreePin } from "../live/pin";
import type { LiveService } from "../live/service";
import { findPlayer } from "../players/service";
import type { Stats, StatsData } from "../stats/store";
import { createWaiting } from "../waiting";
import { getLobbyOptions } from "./options";

const KEEP_MS = 3 * 60 * 60 * 1000;
// So weit duerfen zwei Stoesse beim Server auseinander ankommen
const BUMP_WINDOW_MS = 2000;

const lobbyInclude = {
  players: { orderBy: [{ joinedAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.LobbyInclude;
type LobbyRow = Prisma.LobbyGetPayload<{ include: typeof lobbyInclude }>;
type PlayerRow = LobbyRow["players"][number];
type Side = 0 | 1;
type Tx = Prisma.TransactionClient;
type Device = { deviceId: string; name: string };

const NOT_FOUND = "Diese Lobby gibt es nicht (mehr)";
const getSide = ({ players }: LobbyRow, side: number) =>
  players.filter((player) => player.side === side);
const getNames = (lobby: LobbyRow) =>
  [0, 1].map((side) => getSide(lobby, side).map(({ name }) => name)) as Pair<
    string[]
  >;
// Das aelteste Handy. Kennungen (uuid 7) sind nach der Zeit sortiert
const getHost = ({ players }: LobbyRow) =>
  players
    .filter(({ deviceId }) => deviceId)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
const hasName = (name: string) => (player: PlayerRow) =>
  getPlayerKey(player.name) === getPlayerKey(name);

export const createLobbies = (db: Db, stats: Stats, live: LiveService) => {
  const waiting = createWaiting();

  const toLobby = async (
    lobby: LobbyRow,
    deviceId: string,
    data: StatsData,
  ): Promise<Lobby> => {
    const me = lobby.players.find((player) => player.deviceId === deviceId);
    const running = lobby.liveGameId
      ? await live.getRunning(db, lobby.liveGameId)
      : null;
    if (lobby.liveGameId && !running)
      throw new ApiError(404, "Dieses Spiel ist schon vorbei");
    // Allein auf der Seite: Dieses Handy traegt fuer das ganze Team ein. In Teams steht die Reihenfolge der Spieler fest
    const isAlone =
      me &&
      getSide(lobby, me.side).filter((player) => player.deviceId).length === 1;
    const position =
      me && running && !isAlone
        ? running.game.sides[me.side as Side].players.findIndex(
            ({ player }) => player && hasName(player.name)(me),
          )
        : -1;
    const images = new Map(
      [...data.players.values()].map((player) => [
        getPlayerKey(player.name),
        player.imageId,
      ]),
    );
    return {
      code: lobby.code,
      version: lobby.version,
      kind: lobby.gameKind as LobbyKind,
      myId: me?.id ?? null,
      isHost: !!me && getHost(lobby)?.id === me.id,
      players: lobby.players.map(({ id, name, side, isReady, deviceId }) => ({
        id,
        name,
        side: side as Side,
        isReady,
        hasPhone: !!deviceId,
        imageId: images.get(getPlayerKey(name)) ?? null,
      })),
      options: getLobbyOptions(data, getNames(lobby)).map(
        ({ kind, title, detail }) => ({ kind, title, detail }),
      ),
      live: running && {
        id: lobby.liveGameId!,
        code: running.code,
        side: me?.side ?? null,
        position: position < 0 ? null : position,
      },
    };
  };

  const start = async (tx: Tx, lobby: LobbyRow, data: StatsData) => {
    const { stageId, matchupId, teamIds } = getLobbyOptions(
      data,
      getNames(lobby),
    ).find(({ kind }) => kind === lobby.gameKind)!;
    const sides = getNames(lobby).map((names, side) => ({
      teamId: teamIds?.[side],
      players: names.map((name) => ({ name })),
    })) as LiveCreate["sides"];
    return live.createEmpty(
      tx,
      {
        stageId,
        matchupId,
        sides,
        location: lobby.location as LocationInput | null,
        state: createLiveState(),
      },
      lobby.code,
    );
  };

  // Aendert eine Lobby, waehrend kein anderer es kann. Danach gilt fuer jede Aenderung: Passt die Spielart nicht mehr,
  // wird offen gespielt, und sind alle bereit, geht es los
  const update = async (
    code: string,
    deviceId: string,
    change: (lobby: LobbyRow, tx: Tx) => Promise<unknown>,
  ) => {
    const data = await stats.get();
    const lobby = await db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM lobbies WHERE code = ${code} FOR UPDATE`;
      if (!locked) throw new ApiError(404, NOT_FOUND);
      const load = () =>
        tx.lobby.findUniqueOrThrow({
          where: { id: locked.id },
          include: lobbyInclude,
        });
      const before = await load();
      // Laeuft schon: Hier aendert sich nichts mehr
      if (before.liveGameId) return before;
      await change(before, tx);
      const next = await load();
      if (!getHost(next)) {
        await tx.lobby.delete({ where: { id: next.id } });
        return null;
      }
      next.gameKind = getLobbyOptions(data, getNames(next)).some(
        ({ kind }) => kind === next.gameKind,
      )
        ? next.gameKind
        : "open";
      const isStarting =
        [0, 1].every((side) => getSide(next, side).length) &&
        next.players.every((player) => !player.deviceId || player.isReady);
      return tx.lobby.update({
        where: { id: next.id },
        data: {
          gameKind: next.gameKind,
          liveGameId: isStarting ? await start(tx, next, data) : null,
          version: { increment: 1 },
        },
        include: lobbyInclude,
      });
    });
    waiting.notify(code);
    return lobby && toLobby(lobby, deviceId, data);
  };
  // Nur fuer Handys, die dabei sind
  const updateAs = async (
    code: string,
    deviceId: string,
    change: (lobby: LobbyRow, me: PlayerRow, tx: Tx) => Promise<unknown>,
  ) =>
    (await update(code, deviceId, (lobby, tx) => {
      const me = lobby.players.find((player) => player.deviceId === deviceId);
      if (!me) throw new ApiError(404, "Du bist nicht mehr in dieser Lobby");
      return change(lobby, me, tx);
    }))!;
  // Andere Spieler, andere Spielart: Alle muessen nochmal bestaetigen
  const unready = (tx: Tx, { id }: LobbyRow) =>
    tx.lobbyPlayer.updateMany({
      where: { lobbyId: id },
      data: { isReady: false },
    });

  // Bekannte Spieler stehen mit ihrem richtigen Namen da, auch wenn er anders eingetippt wurde
  const getName = async (name: string) =>
    (await findPlayer(db, name))?.name ?? name.trim().replace(/\s+/g, " ");

  const leave = async (code: string, deviceId: string) => {
    await updateAs(code, deviceId, async (lobby, me, tx) => {
      await tx.lobbyPlayer.delete({ where: { id: me.id } });
      await unready(tx, lobby);
    });
  };
  // Ein Handy ist in hoechstens einer Lobby
  const findOwnCode = async (deviceId: string) =>
    (
      await db.lobbyPlayer.findFirst({
        where: { deviceId, lobby: { liveGameId: null } },
        include: { lobby: true },
      })
    )?.lobby.code;
  const leaveOther = async (deviceId: string, code?: string) => {
    const own = await findOwnCode(deviceId);
    if (own && own !== code) await leave(own, deviceId);
  };

  const create = async (devices: Device[]) => {
    await db.lobby.deleteMany({
      where: { updatedAt: { lt: new Date(Date.now() - KEEP_MS) } },
    });
    for (const { deviceId } of devices) await leaveOther(deviceId);
    const names = await Promise.all(devices.map(({ name }) => getName(name)));
    for (;;) {
      const code = await getFreePin(db);
      try {
        await db.lobby.create({
          data: {
            code,
            players: {
              create: devices.map(({ deviceId }, side) => ({
                deviceId,
                name: names[side]!,
                side,
              })),
            },
          },
        });
        return code;
      } catch (error) {
        // Inzwischen vergeben: naechster Versuch
        if (!(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ))
          throw error;
      }
    }
  };

  const join = async (code: string, { deviceId, name }: Device) => {
    const playerName = await getName(name);
    const lobby = await update(code, deviceId, async (lobby, tx) => {
      const me = lobby.players.find((player) => player.deviceId === deviceId);
      const same = lobby.players.find(
        (player) => player.id !== me?.id && hasName(playerName)(player),
      );
      if (same?.deviceId)
        throw new ApiError(
          409,
          `${playerName} ist schon mit einem anderen Handy dabei`,
        );
      if (me && me.name === playerName) return;
      await unready(tx, lobby);
      // Stand bisher ohne Handy drin: uebernimmt den Platz
      if (same && !me)
        return tx.lobbyPlayer.update({
          where: { id: same.id },
          data: { deviceId },
        });
      if (me)
        return tx.lobbyPlayer.update({
          where: { id: me.id },
          data: { name: playerName },
        });
      const [first, second] = [
        getSide(lobby, 0).length,
        getSide(lobby, 1).length,
      ] as const;
      if (Math.min(first, second) >= MAX_LOBBY_SIDE)
        throw new ApiError(409, "Die Lobby ist schon voll");
      return tx.lobbyPlayer.create({
        data: {
          lobbyId: lobby.id,
          deviceId,
          name: playerName,
          side: second < first ? 1 : 0,
        },
      });
    });
    await leaveOther(deviceId, code);
    return lobby!;
  };

  const find = async (code: string, deviceId: string) => {
    const lobby = await db.lobby.findUnique({
      where: { code },
      include: lobbyInclude,
    });
    if (!lobby?.players.some((player) => player.deviceId === deviceId))
      throw new ApiError(404, NOT_FOUND);
    return lobby;
  };

  // ─── Anstossen: Der spaetere von zwei Stoessen ordnet zu, der fruehere wartet ───
  type Bump = Device & {
    finish: (code: string | null) => void;
    fail: (error: unknown) => void;
  };
  const bumps = new Map<string, Bump>();
  const connect = async (first: Device, second: Device) => {
    // Wer schon in einer Lobby ist, holt den anderen dazu
    const firstCode = await findOwnCode(first.deviceId);
    const code = firstCode ?? (await findOwnCode(second.deviceId));
    if (!code) return create([first, second]);
    await join(code, firstCode ? second : first);
    return code;
  };
  const bump = async (device: Device) => {
    // Ein neuer Stoss desselben Handys ersetzt den alten
    bumps.get(device.deviceId)?.finish(null);
    const other = [...bumps.values()].at(-1);
    if (!other)
      return new Promise<string | null>((resolve, reject) => {
        const timer = setTimeout(() => entry.finish(null), BUMP_WINDOW_MS);
        const settle =
          <T>(done: (value: T) => void) =>
          (value: T) => {
            clearTimeout(timer);
            if (bumps.get(device.deviceId) === entry)
              bumps.delete(device.deviceId);
            done(value);
          };
        const entry: Bump = {
          ...device,
          finish: settle(resolve),
          fail: settle(reject),
        };
        bumps.set(device.deviceId, entry);
      });
    // Gleich herausnehmen, damit ihn kein Dritter mehr bekommt
    bumps.delete(other.deviceId);
    try {
      const code = await connect(other, device);
      other.finish(code);
      return code;
    } catch (error) {
      other.fail(error);
      throw error;
    }
  };

  const read = async (code: string, deviceId: string) =>
    toLobby(await find(code, deviceId), deviceId, await stats.get());
  return {
    join,
    leave,
    create: async (device: Device) =>
      read(await create([device]), device.deviceId),
    // null: niemand hat gleichzeitig angestossen
    bump: async (device: Device) => {
      const code = await bump(device);
      return code && read(code, device.deviceId);
    },
    // since: wartet, bis es einen neueren Stand gibt. null = in der Zeit ist nichts passiert
    read: (code: string, deviceId: string, since?: number) =>
      waiting.waitFor(code, async () => {
        const lobby = await find(code, deviceId);
        return lobby.version === since
          ? undefined
          : toLobby(lobby, deviceId, await stats.get());
      }),
    // Doch noch nicht losgespielt: Alle kommen aus dem Knecht zurueck
    reopen: async (code: string, deviceId: string) => {
      const lobby = await find(code, deviceId);
      const { liveGameId } = lobby;
      if (liveGameId) {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM lobbies WHERE id = ${lobby.id}::uuid FOR UPDATE`;
          await live.abortUnstarted(
            tx,
            liveGameId,
            lobby.players.find((player) => player.deviceId === deviceId)!.name,
          );
          // Nur beim ersten Handy, das zurueckgeht
          const { count } = await tx.lobby.updateMany({
            where: { id: lobby.id, liveGameId },
            data: { liveGameId: null, version: { increment: 1 } },
          });
          if (count) await unready(tx, lobby);
        });
        waiting.notify(code);
        live.notify(liveGameId);
      }
      return read(code, deviceId);
    },
    addGuest: async (
      code: string,
      deviceId: string,
      name: string,
      side: Side,
    ) => {
      const playerName = await getName(name);
      return updateAs(code, deviceId, async (lobby, _me, tx) => {
        if (lobby.players.some(hasName(playerName)))
          throw new ApiError(409, `${playerName} ist schon dabei`);
        if (getSide(lobby, side).length >= MAX_LOBBY_SIDE)
          throw new ApiError(409, "Das Team ist schon voll");
        await unready(tx, lobby);
        await tx.lobbyPlayer.create({
          data: { lobbyId: lobby.id, name: playerName, side },
        });
      });
    },
    // Spieler ohne Handy darf jeder entfernen, die anderen nur, wer die Lobby leitet (z.B. Akku leer)
    removePlayer: (code: string, deviceId: string, playerId: string) =>
      updateAs(code, deviceId, async (lobby, me, tx) => {
        const player = lobby.players.find(({ id }) => id === playerId);
        if (!player || player.id === me.id) return;
        if (player.deviceId && getHost(lobby)?.id !== me.id)
          throw new ApiError(403, "Das darf nur, wer die Lobby eröffnet hat");
        await tx.lobbyPlayer.delete({ where: { id: player.id } });
        await unready(tx, lobby);
      }),
    // Zu zweit tauschen beide die Seiten, sonst wechselt man selbst ins andere Team
    swap: (code: string, deviceId: string) =>
      updateAs(code, deviceId, async (lobby, me, tx) => {
        const isDuel = [0, 1].every(
          (side) => getSide(lobby, side).length === 1,
        );
        if (!isDuel && getSide(lobby, 1 - me.side).length >= MAX_LOBBY_SIDE)
          throw new ApiError(409, "Das andere Team ist schon voll");
        await unready(tx, lobby);
        for (const { id, side } of isDuel ? lobby.players : [me])
          await tx.lobbyPlayer.update({
            where: { id },
            data: { side: 1 - side, joinedAt: new Date() },
          });
      }),
    setKind: (code: string, deviceId: string, gameKind: LobbyKind) =>
      updateAs(code, deviceId, async (lobby, _me, tx) => {
        await unready(tx, lobby);
        await tx.lobby.update({ where: { id: lobby.id }, data: { gameKind } });
      }),
    setReady: (
      code: string,
      deviceId: string,
      isReady: boolean,
      location?: LocationInput | null,
    ) =>
      updateAs(code, deviceId, async (lobby, me, tx) => {
        await tx.lobbyPlayer.update({
          where: { id: me.id },
          data: { isReady },
        });
        if (isReady && getHost(lobby)?.id === me.id)
          await tx.lobby.update({
            where: { id: lobby.id },
            data: { location: location ?? Prisma.DbNull },
          });
      }),
  };
};
