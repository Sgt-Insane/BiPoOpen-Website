import { testData } from "@bipo/db/testing";
import type { PlayerChoice, PushMessage } from "@bipo/shared";
import { treaty } from "@elysiajs/eden";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { App } from "../src/app";
import { DEFAULT_ADMIN_EMAIL, setupAdmin } from "../src/tasks/setup";
import {
  ADMIN_EMAIL,
  PASSWORD as ADMIN_PASSWORD,
  startApi,
  type Api,
} from "./server";

const pushes: { endpoint: string; message: PushMessage }[] = [];
// Jede Passwortpruefung ist absichtlich langsam
vi.setConfig({ testTimeout: 20_000 });
let api: Api;
beforeAll(async () => {
  api = await startApi(testData, async ({ endpoint }, message) => {
    pushes.push({ endpoint, message });
    return true;
  });
});
afterAll(() => api.stop());

const PASSWORD = "sehr geheim";
const getClient = (response: Response) => {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("bipo_session="))!
    .split(";")[0]!;
  // In einem Objekt: await haelt den Client selbst fuer ein Promise
  return {
    client: treaty<App>(api.baseUrl, {
      headers: () => ({ cookie, "x-real-ip": crypto.randomUUID() }),
    }).api,
  };
};
const sendRegistration = (email: string, player: PlayerChoice) =>
  api.guest.auth.register.post({
    email,
    password: PASSWORD,
    hasAcceptedPrivacy: true,
    player,
  });
const register = async (
  email: string,
  player: PlayerChoice = { name: `Neu ${email}` },
) => {
  const { response, data } = await sendRegistration(email, player);
  return { ...getClient(response), user: data!.user! };
};
const login = (email: string, password = PASSWORD) =>
  api.guest.auth.login.post({ email, password });
const getUser = async (client: Api["guest"]) =>
  (await client.auth.me.get()).data!.user;
const answer = (userId: string) =>
  api.admin.manage["player-requests"]({ id: userId });

it("meldet nach dem Registrieren sofort an, auch ohne Bestaetigung", async () => {
  const email = "neu@example.com";
  const { client } = await register("Neu@Example.com ", { name: "Ganz  Neu" });
  expect(await getUser(client)).toMatchObject({
    email,
    name: "Ganz Neu",
    player: null,
    isPending: true,
    roles: [],
  });
  expect((await login("NEU@example.com")).status).toBe(200);
  // Den Spieler gibt es erst nach der Bestaetigung
  expect(await api.db.player.count({ where: { name: "Ganz Neu" } })).toBe(0);
  expect((await sendRegistration(email, { name: "X" })).error?.status).toBe(
    409,
  );
  expect(
    (await api.guest.auth.register.check.post({ email })).error?.status,
  ).toBe(409);
  // Ohne gueltigen Spieler entsteht kein Konto
  const missing = { playerId: crypto.randomUUID() };
  expect(
    (await sendRegistration("ohne@example.com", missing)).error?.status,
  ).toBe(404);
  expect(
    await api.db.user.count({ where: { email: "ohne@example.com" } }),
  ).toBe(0);
});

it("bestaetigt und lehnt ab, Bescheid bekommen nur Super-Admins", async () => {
  const player = await api.db.player.findFirstOrThrow();
  const device = (name: string) => ({
    subscription: {
      endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
      keys: { p256dh: "BPk", auth: "aGk" },
    },
  });
  const { client: admin, user: adminUser } = await register("nur@example.com");
  await api.admin.manage
    .accounts({ id: adminUser.id })
    .patch({ roles: ["admin"] });
  await api.admin.push.subscription.put(device("super"));
  await admin.push.subscription.put(device("admin"));
  await api.guest.push.subscription.put(device("gast"));
  pushes.length = 0;

  const first = await register("eins@example.com", { playerId: player.id });
  expect(first.user).toMatchObject({
    name: player.name,
    player: { id: player.id },
    isPending: true,
  });
  await vi.waitFor(() => expect(pushes).toHaveLength(1));
  expect(pushes[0]!.endpoint).toContain("super");
  expect(pushes[0]!.message.body).toContain(player.name);

  // Zwei duerfen dasselbe behaupten, der Super-Admin entscheidet
  const second = await register("zwei@example.com", { playerId: player.id });
  expect((await admin.manage["player-requests"].get()).error?.status).toBe(403);
  expect((await answer(first.user.id).accept.post()).status).toBe(200);
  expect(await getUser(first.client)).toMatchObject({
    player: { id: player.id },
    isPending: false,
  });
  expect((await answer(second.user.id).accept.post()).error?.status).toBe(409);

  expect((await answer(second.user.id).reject.post()).status).toBe(200);
  expect(await getUser(second.client)).toBeNull();
  expect((await login("zwei@example.com")).status).toBe(401);
  // Bestaetigte Konten lassen sich so nicht mehr loeschen, und selbst wechseln geht nicht
  expect((await answer(first.user.id).reject.post()).error?.status).toBe(404);
  expect(
    (await first.client.auth.player.put({ name: "Wer Anders" })).error?.status,
  ).toBe(409);
  expect(
    (await sendRegistration("drei@example.com", { playerId: player.id })).error
      ?.status,
  ).toBe(409);
});

it("laesst den Spieler aendern: selbst bis zur Bestaetigung, danach nur Super-Admins", async () => {
  const { client, user } = await register("falsch@example.com");
  await client.auth.player.put({ name: "Richtig Rum" });
  expect((await getUser(client))?.name).toBe("Richtig Rum");
  const account = api.admin.manage.accounts({ id: user.id });
  expect((await account.player.put({ name: "Vom Admin" })).status).toBe(200);
  expect(await getUser(client)).toMatchObject({
    name: "Vom Admin",
    isPending: false,
  });
  expect((await account.player.put({ name: "Doch Anders" })).status).toBe(200);
  expect((await getUser(client))?.player?.name).toBe("Doch Anders");
});

it("gibt ein Einmal-Passwort aus, danach muss ein eigenes her", async () => {
  const email = "vergessen@example.com";
  const { client: old, user } = await register(email);
  const account = api.admin.manage.accounts({ id: user.id });
  await account.patch({ roles: ["admin"] });
  expect(
    (await old.manage.accounts({ id: user.id })["reset-password"].post()).error
      ?.status,
  ).toBe(403);
  const { password } = (await account["reset-password"].post()).data!;
  expect(await getUser(old)).toBeNull();
  expect((await login(email)).status).toBe(401);

  const { response, data } = await login(email, password);
  expect(data!.user!.hasOneTimePassword).toBe(true);
  expect(data!.permissions).not.toContain("game.edit");
  const { client } = getClient(response);
  expect((await client.auth.account.delete()).error?.status).toBe(403);
  const changed = await client.auth.password.put({ password: "ganz neu 123" });
  expect(changed.data?.user?.hasOneTimePassword).toBe(false);
  expect(changed.data?.permissions).toContain("game.edit");
  expect((await login(email, password)).status).toBe(401);
  expect((await login(email, "ganz neu 123")).status).toBe(200);
});

it("laesst ein Einmal-Passwort ablaufen", async () => {
  const email = "spaet@example.com";
  const { user } = await register(email);
  const { password } = (
    await api.admin.manage.accounts({ id: user.id })["reset-password"].post()
  ).data!;
  await api.db.userCredential.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  expect((await login(email, password)).status).toBe(401);
});

it("aendert Adresse und Passwort nur mit dem bisherigen Passwort", async () => {
  const { client } = await register("alt@example.com");
  const { client: other } = await register("alt@example.org");
  const email = "anders@example.com";
  const changeEmail = (email: string, currentPassword = PASSWORD) =>
    client.auth.email.put({ email, currentPassword });
  expect((await changeEmail(email, "falsch")).error?.status).toBe(400);
  expect((await changeEmail("alt@example.org")).error?.status).toBe(409);
  expect((await changeEmail(email)).data?.user?.email).toBe(email);
  expect((await login("alt@example.com")).status).toBe(401);

  const { client: phone } = getClient((await login(email)).response);
  const password = "ganz neu 123";
  expect((await client.auth.password.put({ password })).error?.status).toBe(
    400,
  );
  expect(
    (await client.auth.password.put({ password, currentPassword: PASSWORD }))
      .status,
  ).toBe(200);
  // Andere Geraete sind abgemeldet, andere Konten nicht
  expect(await getUser(phone)).toBeNull();
  expect(await getUser(client)).not.toBeNull();
  expect(await getUser(other)).not.toBeNull();
});

it("trennt Admin, Super-Admin, Crew und Entwickler", async () => {
  const { client, user } = await register("rolle@example.com");
  const setRoles = (roles: ("superadmin" | "admin" | "crew" | "developer")[]) =>
    api.admin.manage.accounts({ id: user.id }).patch({ roles });
  const getPermissions = async () =>
    (await client.auth.me.get()).data!.permissions;

  expect(await getPermissions()).not.toContain("stream.start");
  await setRoles(["crew"]);
  expect(await getPermissions()).toContain("stream.start");
  expect(await getPermissions()).not.toContain("game.edit");
  await setRoles(["admin"]);
  expect(await getPermissions()).toEqual(
    expect.arrayContaining([
      "game.edit",
      "competition.manage",
      "player.manage",
      "place.manage",
      "stream.start",
    ]),
  );
  expect((await client.manage.accounts.get()).error?.status).toBe(403);
  expect(
    (
      await client.manage
        .accounts({ id: user.id })
        .patch({ roles: ["superadmin"] })
    ).error?.status,
  ).toBe(403);
  await setRoles(["developer"]);
  expect(await getPermissions()).toContain("developer.use");

  await api.admin.manage.accounts({ id: user.id }).patch({ isActive: false });
  expect(await getUser(client)).toBeNull();
});

it("erlaubt mehrere Super-Admins und behaelt immer einen", async () => {
  const chef = (await getUser(api.admin))!;
  const account = api.admin.manage.accounts({ id: chef.id });
  expect((await account.patch({ roles: ["admin"] })).error?.status).toBe(409);
  expect((await account.patch({ isActive: false })).error?.status).toBe(409);
  expect((await account.delete()).error?.status).toBe(409);
  expect((await api.admin.auth.account.delete()).error?.status).toBe(409);

  const { client, user } = await register("zweiter@example.com");
  await api.admin.manage
    .accounts({ id: user.id })
    .patch({ roles: ["superadmin"] });
  // Der neue darf alles, was der erste darf, auch weitere ernennen
  const third = await register("dritter@example.com");
  expect(
    (
      await client.manage
        .accounts({ id: third.user.id })
        .patch({ roles: ["superadmin"] })
    ).status,
  ).toBe(200);
  expect((await third.client.manage.accounts.get()).status).toBe(200);
  expect((await getUser(api.admin))?.roles).toEqual(["superadmin"]);
});

it("loescht das eigene Konto", async () => {
  const { client } = await register("weg@example.com");
  expect((await client.auth.account.delete()).status).toBe(200);
  expect(await api.db.user.count({ where: { email: "weg@example.com" } })).toBe(
    0,
  );
});

it("traegt dem alten Admin-Konto die E-Mail nach und laesst sonst alles", async () => {
  const chef = (await getUser(api.admin))!;
  await api.db.user.update({ where: { id: chef.id }, data: { email: null } });
  const count = await api.db.user.count();
  await setupAdmin(api.db, " Boss@Example.com ", "egal");
  expect(await getUser(api.admin)).toMatchObject({
    id: chef.id,
    email: "boss@example.com",
    roles: ["superadmin"],
  });
  // Das bisherige Passwort gilt weiter
  expect((await login("boss@example.com", ADMIN_PASSWORD)).status).toBe(200);
  await setupAdmin(api.db, ADMIN_EMAIL, "egal");
  expect((await getUser(api.admin))?.email).toBe("boss@example.com");
  expect(await api.db.user.count()).toBe(count);
});

it("ersetzt den Platzhalter, sobald eine ADMIN_EMAIL eingetragen ist", async () => {
  const chef = (await getUser(api.admin))!;
  await api.db.user.update({
    where: { id: chef.id },
    data: { email: DEFAULT_ADMIN_EMAIL },
  });
  await setupAdmin(api.db, DEFAULT_ADMIN_EMAIL, "egal");
  expect((await getUser(api.admin))?.email).toBe(DEFAULT_ADMIN_EMAIL);
  await setupAdmin(api.db, "eingetragen@example.com", "egal");
  expect((await getUser(api.admin))?.email).toBe("eingetragen@example.com");
  expect((await login("eingetragen@example.com", ADMIN_PASSWORD)).status).toBe(
    200,
  );
});
