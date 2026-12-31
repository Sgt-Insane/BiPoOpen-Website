import {
  accountSchema,
  accountUpdateSchema,
  playerChoiceSchema,
  playerRequestSchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import type { Stats } from "../stats/store";
import type { Accounts } from "./service";

const params = z.object({ id: z.uuid() });
const done = z.object({ ok: z.boolean() });

// Nur Super-Admins: Wer ist welcher Spieler, und wer darf was?
export const accountRoutes = (db: Db, stats: Stats, accounts: Accounts) =>
  new Elysia({ prefix: "/manage" })
    .use(authPlugin(db))
    .get("/player-requests", () => accounts.listRequests(), {
      permission: "account.manage",
      response: z.array(playerRequestSchema),
    })
    .post(
      "/player-requests/:id/accept",
      async ({ params }) => {
        await accounts.acceptRequest(params.id);
        stats.invalidate(); // vielleicht ein neuer Spieler
        return { ok: true };
      },
      { permission: "account.manage", params, response: done },
    )
    .post(
      "/player-requests/:id/reject",
      async ({ params }) => {
        await accounts.rejectRequest(params.id);
        return { ok: true };
      },
      { permission: "account.manage", params, response: done },
    )
    .get("/accounts", () => accounts.listAccounts(), {
      permission: "account.manage",
      response: z.array(accountSchema),
    })
    .patch(
      "/accounts/:id",
      async ({ params, body }) => {
        await accounts.updateAccount(params.id, body);
        return { ok: true };
      },
      {
        permission: "account.manage",
        params,
        body: accountUpdateSchema,
        response: done,
      },
    )
    .put(
      "/accounts/:id/player",
      async ({ params, body }) => {
        await accounts.setPlayer(params.id, body);
        stats.invalidate();
        return { ok: true };
      },
      {
        permission: "account.manage",
        params,
        body: playerChoiceSchema,
        response: done,
      },
    )
    // Das Einmal-Passwort gibt es nur in dieser Antwort
    .post(
      "/accounts/:id/reset-password",
      async ({ params }) => ({
        password: await accounts.resetPassword(params.id),
      }),
      {
        permission: "account.manage",
        params,
        response: z.object({ password: z.string() }),
      },
    )
    .delete(
      "/accounts/:id",
      async ({ params }) => {
        await accounts.removeAccount(params.id);
        return { ok: true };
      },
      { permission: "account.manage", params, response: done },
    );
