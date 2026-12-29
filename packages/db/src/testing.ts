// Nur fuer Tests: PostgreSQL im Arbeitsspeicher mit allen Migrationen, optional gefuellt
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import data from "../test/data.json";
import { createDb, loadSnapshot, type Snapshot } from "./index";
import { migrate } from "./migrate";

// Kleiner Spielstand: ein Turnier, die Liga 2026-27 mit Pokal und je ein offenes und ein Ligaspiel
export const testData = data as unknown as Snapshot;

export const migrationsFolder = fileURLToPath(
  new URL("../prisma/migrations", import.meta.url),
);

// Leere Datenbank. Sie nimmt nur eine Verbindung gleichzeitig an
export const startTestServer = async () => {
  const server = new PGLiteSocketServer({
    db: await PGlite.create(),
    port: 0,
    host: "127.0.0.1",
  });
  await server.start();
  return {
    url: `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`,
    stop: () => server.stop(),
  };
};

export const createTestDb = async (snapshot?: Snapshot) => {
  const { url, stop } = await startTestServer();
  await migrate(url, migrationsFolder);
  const db = createDb(url, 1);
  if (snapshot) await loadSnapshot(db, snapshot);
  return {
    db,
    close: async () => {
      await db.$disconnect();
      await stop();
    },
  };
};
