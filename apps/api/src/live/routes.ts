import {
  LIVE_TOKEN_HEADER,
  PUSH_ENDPOINT_HEADER,
  liveBindingSchema,
  pinSchema,
  liveCreateSchema,
  liveDeviceInputSchema,
  liveGameSchema,
  liveSyncSchema,
  streamDescriptionSchema,
  streamSideSchema,
  streamStartSchema,
  streamViewersSchema,
  type LiveGame,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { createLimit, getAddress, MINUTE } from "../limit";
import type { LivePush } from "./push";
import type { LiveService } from "./service";

const params = z.object({ id: z.uuid() });
const joinedSchema = z.object({
  live: liveGameSchema,
  code: z.string(),
  token: z.string(),
  deviceId: z.uuid(),
});
// isAccepted false: Ein anderes Geraet war schneller, live ist dessen Stand
const changedSchema = z.object({
  isAccepted: z.boolean(),
  live: liveGameSchema,
});

// Laufende Spiele des BiPo Knecht. Zuschauen darf jeder, eintragen nur ein Geraet mit Schreibrecht (Token)
export const liveRoutes = (db: Db, live: LiveService, push: LivePush) => {
  const createLimiter = createLimit("Zu viele Live-Spiele auf einmal", [
    { max: 5, windowMs: MINUTE },
    { max: 40, windowMs: 60 * MINUTE },
  ]);
  // Codes sind kurz: Ausprobieren soll nicht gehen
  const codeLimiter = createLimit("Zu viele Versuche", [
    { max: 30, windowMs: MINUTE },
  ]);
  // Auf einer Feier schauen viele Handys ueber dieselbe Adresse zu
  const streamLimiter = createLimit("Zu viele Versuche beim Live-Video", [
    { max: 60, windowMs: MINUTE },
  ]);
  const viewerParams = params.extend({ viewerId: z.uuid() });
  type Headers = Record<string, string | undefined>;
  const getToken = (headers: Headers) => headers[LIVE_TOKEN_HEADER] ?? "";
  // Nebenbei: Weder ein Wurf noch das Live-Video wartet auf die Push-Dienste
  const notify = (
    category: Parameters<LivePush>[0],
    game: LiveGame,
    headers: Headers,
  ) =>
    void push(category, game, headers[PUSH_ENDPOINT_HEADER]).catch(
      console.error,
    );
  const notifyFirstThrow = (game: LiveGame, headers: Headers) => {
    if (game.state.actions.some(({ type }) => type === "throw"))
      notify("liveGames", game, headers);
  };
  return (
    new Elysia({ prefix: "/live" })
      .use(authPlugin(db))
      .get("/", () => live.list(), {
        permission: null,
        response: z.array(liveGameSchema),
      })
      .get(
        "/:id",
        async ({ params, query }) => ({
          live: await live.read(params.id, query.since, query.viewerCount),
        }),
        {
          permission: null,
          params,
          query: z.object({
            since: z.coerce.number().int().optional(),
            viewerCount: z.coerce.number().int().optional(),
          }),
          response: z.object({ live: liveGameSchema.nullable() }),
        },
      )
      .post(
        "/",
        async ({ body, viewer, headers }) => {
          const created = await createLimiter.run({ viewer, headers }, () =>
            live.create(body),
          );
          notifyFirstThrow(created.live, headers);
          return created;
        },
        {
          permission: "game.create",
          body: liveCreateSchema,
          response: joinedSchema,
        },
      )
      .post(
        "/peek",
        ({ body, headers }) => {
          codeLimiter.take(getAddress(headers));
          return live.peek(body.code);
        },
        {
          permission: null,
          body: z.object({ code: pinSchema }),
          response: liveGameSchema,
        },
      )
      .post(
        "/join",
        ({ body, headers }) => {
          codeLimiter.take(getAddress(headers));
          return live.join(body.code, body.device.name, body.device.binding);
        },
        {
          permission: "game.create",
          body: z.object({
            code: pinSchema,
            device: liveDeviceInputSchema,
          }),
          response: joinedSchema,
        },
      )
      .post(
        "/:id/rematch",
        ({ params, headers }) => live.rematch(params.id, getToken(headers)),
        { permission: "game.create", params, response: joinedSchema },
      )
      .put(
        "/:id",
        async ({ params, body, headers }) => {
          const changed = await live.sync(
            params.id,
            getToken(headers),
            body.version,
            body.state,
          );
          if (changed.isAccepted) notifyFirstThrow(changed.live, headers);
          return changed;
        },
        {
          permission: null,
          params,
          body: liveSyncSchema,
          response: changedSchema,
        },
      )
      .put(
        "/:id/device",
        ({ params, body, headers }) =>
          live.bind(params.id, getToken(headers), body),
        {
          permission: null,
          params,
          body: liveBindingSchema,
          response: changedSchema,
        },
      )
      .delete(
        "/:id/devices/:deviceId",
        ({ params, headers }) =>
          live.removeDevice(params.id, getToken(headers), params.deviceId),
        {
          permission: null,
          params: params.extend({ deviceId: z.uuid() }),
          response: changedSchema,
        },
      )
      .post(
        "/:id/stream",
        async ({ params, body, viewer, headers }) => {
          streamLimiter.take(getAddress(headers));
          const started = await live.startStream(params.id, body, viewer.user);
          notify("livestreams", started.live, headers);
          return { token: started.token };
        },
        {
          permission: "stream.start",
          params,
          body: streamStartSchema,
          response: z.object({ token: z.string() }),
        },
      )
      .delete(
        "/:id/stream",
        async ({ params, headers }) => {
          await live.stopStream(params.id, getToken(headers));
          return { isStopped: true };
        },
        {
          permission: null,
          params,
          response: z.object({ isStopped: z.boolean() }),
        },
      )
      .put(
        "/:id/stream",
        ({ params, body, headers }) => {
          live.setViewerCount(params.id, getToken(headers), body.viewerCount);
          return { isSaved: true };
        },
        {
          permission: null,
          params,
          body: streamViewersSchema,
          response: z.object({ isSaved: z.boolean() }),
        },
      )
      .put(
        "/:id/stream/side",
        async ({ params, body, headers }) => {
          await live.setStreamSide(params.id, getToken(headers), body.leftSide);
          return { isSaved: true };
        },
        {
          permission: null,
          params,
          body: streamSideSchema,
          response: z.object({ isSaved: z.boolean() }),
        },
      )
      // Kamera-Handy: neue Zuschauer abholen und ihnen antworten. null = kein Platz mehr
      .post(
        "/:id/stream/poll",
        ({ params, headers }) =>
          live.streams.poll(params.id, getToken(headers)),
        {
          permission: null,
          params,
          response: z.object({
            viewers: z.array(z.object({ id: z.uuid(), offer: z.string() })),
          }),
        },
      )
      .put(
        "/:id/stream/viewers/:viewerId",
        ({ params, body, headers }) => {
          live.streams.answer(
            params.id,
            getToken(headers),
            params.viewerId,
            body.answer,
          );
          return { isAnswered: true };
        },
        {
          permission: null,
          params: viewerParams,
          body: z.object({ answer: streamDescriptionSchema.nullable() }),
          response: z.object({ isAnswered: z.boolean() }),
        },
      )
      .post(
        "/:id/stream/viewers",
        ({ params, body, headers }) => {
          streamLimiter.take(getAddress(headers));
          return live.streams.join(params.id, body.offer);
        },
        {
          permission: null,
          params,
          body: z.object({ offer: streamDescriptionSchema }),
          response: z.object({ viewerId: z.uuid() }),
        },
      )
      .get(
        "/:id/stream/viewers/:viewerId",
        ({ params }) => live.streams.getAnswer(params.id, params.viewerId),
        {
          permission: null,
          params: viewerParams,
          response: z.object({ answer: z.string().nullable() }),
        },
      )
      .put(
        "/:id/status",
        ({ params, body, headers }) =>
          live.setStatus(params.id, getToken(headers), body.status),
        {
          permission: null,
          params,
          body: liveGameSchema.pick({ status: true }),
          response: changedSchema,
        },
      )
  );
};
