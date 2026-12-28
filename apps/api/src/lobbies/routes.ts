import {
  LOBBY_DEVICE_HEADER,
  lobbyCodeSchema,
  lobbyDeviceSchema,
  lobbyGuestSchema,
  lobbyKindSchema,
  lobbyNameSchema,
  lobbyReadySchema,
  lobbySchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";
import { createLimit, getAddress, MINUTE } from "../limit";
import type { LiveService } from "../live/service";
import type { Stats } from "../stats/store";
import { createLobbies } from "./service";

const params = z.object({ code: lobbyCodeSchema });

// Jede Anfrage traegt die Kennung des Handys. Eine Lobby sieht nur, wer dabei ist
export const lobbyRoutes = (db: Db, stats: Stats, live: LiveService) => {
  const lobbies = createLobbies(db, stats, live);
  const createLimiter = createLimit("Zu viele Lobbys auf einmal", [
    { max: 10, windowMs: MINUTE },
    { max: 60, windowMs: 60 * MINUTE },
  ]);
  // PINs sind kurz: Ausprobieren soll nicht gehen
  const codeLimiter = createLimit("Zu viele Versuche", [
    { max: 30, windowMs: MINUTE },
  ]);
  const getDevice = (headers: Record<string, string | undefined>) => {
    const { data } = lobbyDeviceSchema.safeParse(headers[LOBBY_DEVICE_HEADER]);
    if (!data) throw new ApiError(400, "Die Kennung des Handys fehlt");
    return data;
  };
  const member = {
    permission: "game.create",
    params,
    response: lobbySchema,
  } as const;
  return (
    new Elysia({ prefix: "/lobbies" })
      .use(authPlugin(db))
      .post(
        "/",
        ({ body, viewer, headers }) =>
          createLimiter.run({ viewer, headers }, () =>
            lobbies.create({ deviceId: getDevice(headers), name: body.name }),
          ),
        {
          permission: "game.create",
          body: lobbyNameSchema,
          response: lobbySchema,
        },
      )
      // Wartet kurz auf den zweiten Stoss
      .post(
        "/bump",
        async ({ body, headers }) => {
          codeLimiter.take(getAddress(headers));
          return {
            lobby:
              (await lobbies.bump({
                deviceId: getDevice(headers),
                name: body.name,
              })) || null,
          };
        },
        {
          permission: "game.create",
          body: lobbyNameSchema,
          response: z.object({ lobby: lobbySchema.nullable() }),
        },
      )
      .get(
        "/:code",
        async ({ params, query, headers }) => ({
          lobby: await lobbies.read(
            params.code,
            getDevice(headers),
            query.since,
          ),
        }),
        {
          permission: "game.create",
          params,
          query: z.object({ since: z.coerce.number().int().optional() }),
          response: z.object({ lobby: lobbySchema.nullable() }),
        },
      )
      .post(
        "/:code/join",
        ({ params, body, headers }) => {
          codeLimiter.take(getAddress(headers));
          return lobbies.join(params.code, {
            deviceId: getDevice(headers),
            name: body.name,
          });
        },
        { ...member, body: lobbyNameSchema },
      )
      .post(
        "/:code/leave",
        async ({ params, headers }) => {
          await lobbies.leave(params.code, getDevice(headers));
          return { ok: true };
        },
        {
          permission: "game.create",
          params,
          response: z.object({ ok: z.boolean() }),
        },
      )
      .post(
        "/:code/reopen",
        ({ params, headers }) =>
          lobbies.reopen(params.code, getDevice(headers)),
        member,
      )
      .post(
        "/:code/players",
        ({ params, body, headers }) =>
          lobbies.addGuest(
            params.code,
            getDevice(headers),
            body.name,
            body.side,
          ),
        { ...member, body: lobbyGuestSchema },
      )
      .delete(
        "/:code/players/:playerId",
        ({ params, headers }) =>
          lobbies.removePlayer(
            params.code,
            getDevice(headers),
            params.playerId,
          ),
        { ...member, params: params.extend({ playerId: z.uuid() }) },
      )
      .post(
        "/:code/swap",
        ({ params, headers }) => lobbies.swap(params.code, getDevice(headers)),
        member,
      )
      .put(
        "/:code/kind",
        ({ params, body, headers }) =>
          lobbies.setKind(params.code, getDevice(headers), body.kind),
        { ...member, body: z.object({ kind: lobbyKindSchema }) },
      )
      .put(
        "/:code/ready",
        ({ params, body, headers }) =>
          lobbies.setReady(
            params.code,
            getDevice(headers),
            body.isReady,
            body.location,
          ),
        { ...member, body: lobbyReadySchema },
      )
  );
};
