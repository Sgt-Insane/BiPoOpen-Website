import {
  changeEmailSchema,
  changePasswordSchema,
  emailCheckSchema,
  loginSchema,
  playerChoiceSchema,
  registerSchema,
  viewerSchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia, type Context } from "elysia";
import { z } from "zod";
import type { Accounts } from "../accounts/service";
import { createLimit, getAddress, MINUTE } from "../limit";
import type { Stats } from "../stats/store";
import { createAccountService } from "./account";
import { authPlugin, getSessionToken, SESSION_COOKIE } from "./plugin";
import {
  createSession,
  getViewer,
  GUEST,
  login,
  logout,
  SESSION_SECONDS,
} from "./sessions";

type Headers = Record<string, string | undefined>;
type Cookies = Context["cookie"];

export const authRoutes = (db: Db, stats: Stats, accounts: Accounts) => {
  const account = createAccountService(db);
  // Gegen das Durchprobieren von Passwoertern
  const loginLimit = createLimit("Zu viele Versuche", [
    { max: 10, windowMs: 15 * MINUTE },
  ]);
  const passwordLimit = createLimit("Zu viele Versuche", [
    { max: 30, windowMs: 10 * MINUTE },
  ]);
  // Auf einer Feier melden sich vielleicht viele ueber denselben Anschluss an
  const registerLimit = createLimit("Zu viele neue Konten", [
    { max: 10, windowMs: 10 * MINUTE },
    { max: 40, windowMs: 24 * 60 * MINUTE },
  ]);
  const requestLimit = createLimit("Zu viele Anfragen", [
    { max: 5, windowMs: 60 * MINUTE },
  ]);

  const setSession = (cookie: Cookies, headers: Headers, token: string) => {
    cookie[SESSION_COOKIE]!.set({
      value: token,
      path: "/",
      httpOnly: true,
      sameSite: "lax", // andere Seiten koennen so keine Aenderungen im Namen des Kontos ausloesen
      secure: headers["x-forwarded-proto"] === "https", // setzt nginx
      maxAge: SESSION_SECONDS,
    });
    return getViewer(db, token);
  };
  const clearSession = (cookie: Cookies) => {
    cookie[SESSION_COOKIE]!.set({ value: "", path: "/", maxAge: 0 });
    return GUEST;
  };
  const reload = (cookie: Cookies) => getViewer(db, getSessionToken(cookie));

  return (
    new Elysia({ prefix: "/auth" })
      .use(authPlugin(db))
      .get("/me", ({ viewer }) => viewer, {
        permission: null,
        response: viewerSchema,
      })
      .post(
        "/login",
        async ({ body, cookie, headers }) => {
          const address = getAddress(headers);
          loginLimit.take(address);
          const token = await login(db, body.email, body.password);
          loginLimit.reset(address);
          return setSession(cookie, headers, token);
        },
        { body: loginSchema, response: viewerSchema },
      )
      .post(
        "/logout",
        async ({ cookie }) => {
          const token = getSessionToken(cookie);
          if (token) await logout(db, token);
          return clearSession(cookie);
        },
        { response: viewerSchema },
      )

      // ─── Konto erstellen ───
      // Schon vor "Wer bist du?" sagen, dass es die Adresse gibt
      .post(
        "/register/check",
        async ({ body, headers }) => {
          passwordLimit.take(getAddress(headers));
          await account.checkEmail(body.email);
          return { ok: true };
        },
        { body: emailCheckSchema, response: z.object({ ok: z.boolean() }) },
      )
      // Das Konto gilt sofort, bis ein Super-Admin es bestaetigt oder ablehnt
      .post(
        "/register",
        async ({ viewer, body, cookie, headers }) => {
          const userId = await registerLimit.run(
            { viewer, headers },
            async () => {
              await account.checkEmail(body.email);
              return accounts.create(body);
            },
          );
          return setSession(cookie, headers, await createSession(db, userId));
        },
        { permission: null, body: registerSchema, response: viewerSchema },
      )
      .get(
        "/taken-players",
        async () => ({ playerIds: await accounts.getTakenPlayerIds() }),
        { response: z.object({ playerIds: z.array(z.uuid()) }) },
      )

      // ─── Eigenes Konto ───
      .put(
        "/password",
        async ({ user, body, cookie, headers }) => {
          passwordLimit.take(getAddress(headers));
          await account.changePassword(
            user,
            getSessionToken(cookie)!,
            body.password,
            body.currentPassword,
          );
          return reload(cookie);
        },
        {
          signedIn: "newPassword",
          body: changePasswordSchema,
          response: viewerSchema,
        },
      )
      .put(
        "/email",
        async ({ user, body, cookie, headers }) => {
          passwordLimit.take(getAddress(headers));
          await account.changeEmail(user, body.email, body.currentPassword);
          return reload(cookie);
        },
        { signedIn: true, body: changeEmailSchema, response: viewerSchema },
      )
      .delete(
        "/account",
        async ({ user, cookie }) => {
          await account.remove(user);
          return clearSession(cookie);
        },
        { signedIn: true, response: viewerSchema },
      )
      // Anderen Spieler waehlen, solange noch keiner bestaetigt ist
      .put(
        "/player",
        async ({ viewer, user, body, cookie, headers }) => {
          await requestLimit.run({ viewer, headers }, () =>
            accounts.requestPlayer(
              user.id,
              body,
              viewer.permissions.includes("account.manage"),
            ),
          );
          stats.invalidate(); // vielleicht ein neuer Spieler
          return reload(cookie);
        },
        { signedIn: true, body: playerChoiceSchema, response: viewerSchema },
      )
  );
};
