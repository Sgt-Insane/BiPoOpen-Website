import {
  pushEndpointSchema,
  pushKeySchema,
  pushSettingsSchema,
  pushSubscribeSchema,
  type PushMessage,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";
import { createLimit, MINUTE } from "../limit";
import type { Push } from "./service";

const done = z.object({ ok: z.boolean() });

const TEST_MESSAGE: PushMessage = {
  title: "🍺 Mia & Jonte gewinnen 10 : 9",
  body: "Das ist ein Test. So sehen neue Ergebnisse aus.",
  url: "/Benachrichtigungen",
  image: "/metaImage.jpg",
  tag: "test",
  actions: [
    { action: "settings", title: "Einstellungen", url: "/Benachrichtigungen" },
  ],
};

// Die Adresse beim Push-Dienst (endpoint) kennt nur das Geraet selbst, sie ist zugleich der Schluessel zu seinen Einstellungen
export const pushRoutes = (db: Db, push: Push) => {
  const saveLimit = createLimit("Zu viele Änderungen auf einmal", [
    { max: 60, windowMs: MINUTE },
    { max: 400, windowMs: 60 * MINUTE },
  ]);
  const testLimit = createLimit("Zu viele Tests auf einmal", [
    { max: 5, windowMs: MINUTE },
  ]);
  return new Elysia({ prefix: "/push" })
    .use(authPlugin(db))
    .get("/key", () => ({ publicKey: push.publicKey }), {
      permission: null,
      response: pushKeySchema,
    })
    .put(
      "/subscription",
      ({ body, viewer, headers }) => {
        if (!push.publicKey)
          throw new ApiError(
            503,
            "Benachrichtigungen sind gerade nicht möglich",
          );
        return saveLimit.run({ viewer, headers }, () =>
          push.save(body, viewer.user?.id),
        );
      },
      {
        permission: null,
        body: pushSubscribeSchema,
        response: pushSettingsSchema,
      },
    )
    .post(
      "/unsubscribe",
      async ({ body }) => {
        await push.remove(body.endpoint);
        return { ok: true };
      },
      { permission: null, body: pushEndpointSchema, response: done },
    )
    .post(
      "/test",
      async ({ body, viewer, headers }) => {
        await testLimit.run({ viewer, headers }, () =>
          push.sendTest(body.endpoint, TEST_MESSAGE),
        );
        return { ok: true };
      },
      { permission: null, body: pushEndpointSchema, response: done },
    );
};
