import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdmin, type Snapshot } from "@bipo/db";
import { createTestDb } from "@bipo/db/testing";
import { treaty } from "@elysiajs/eden";
import { createApp, type App } from "../src/app";
import type { SendPush } from "../src/push/service";

export const ADMIN_EMAIL = "chef@example.com";
export const PASSWORD = "geheim";

// Echter Server mit eigener Datenbank, angesprochen wie aus dem Frontend
export const startApi = async (data?: Snapshot, sendPush?: SendPush) => {
  const { db, close } = await createTestDb(data);
  await createAdmin(db, ADMIN_EMAIL, PASSWORD);
  const mediaFolder = await mkdtemp(join(tmpdir(), "bipo-media-"));
  const app = createApp({
    db,
    mediaFolder,
    sendPush,
    ...(sendPush && {
      vapid: {
        publicKey: "oeffentlich",
        privateKey: "geheim",
        subject: "https://example.com",
      },
    }),
  });
  // Der Adapter verraet nicht, welchen Port er bei "0" bekommt: vorher einen freien suchen
  const port = await new Promise<number>((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
  const stopServer = await new Promise<() => unknown>((resolve) => {
    app.listen({ port, hostname: "127.0.0.1" }, (server) =>
      resolve(() => server.stop()),
    );
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const logIn = (password: string, address = "1.1.1.1", headers = {}) =>
    fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-real-ip": address,
        ...headers,
      },
      body: JSON.stringify({ email: ADMIN_EMAIL, password }),
    });
  const sessionCookie = (await logIn(PASSWORD)).headers
    .get("set-cookie")!
    .split(";")[0]!;
  return {
    db,
    mediaFolder,
    baseUrl,
    logIn,
    sessionCookie,
    // Jede Anfrage von einer anderen Adresse, damit die Bremse die Tests nicht stoert
    guest: treaty<App>(baseUrl, {
      headers: () => ({ "x-real-ip": crypto.randomUUID() }),
    }).api,
    guestFrom: (address: string) =>
      treaty<App>(baseUrl, { headers: { "x-real-ip": address } }).api,
    admin: treaty<App>(baseUrl, { headers: { cookie: sessionCookie } }).api,
    stop: async () => {
      await stopServer();
      await close();
      await rm(mediaFolder, { recursive: true, force: true });
    },
  };
};
export type Api = Awaited<ReturnType<typeof startApi>>;
