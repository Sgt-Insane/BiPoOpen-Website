import { createPush } from "@bipo/api/push";
import { createDb } from "@bipo/db";
import { createHighlights, removeOldPieces } from "./highlights/job";
import { createWorker } from "./queue";

// Arbeitet Aufgaben aus der Warteschlange ab (packages/db/src/jobs.ts), immer nur eine gleichzeitig: Der Server ist klein
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL fehlt");
const folder = process.env.MEDIA_DIR;
if (!folder) throw new Error("MEDIA_DIR fehlt");

const POLL_MS = 5000;
const CLEAN_UP_MS = 60 * 60 * 1000;

const {
  VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: subject,
} = process.env;

// Ohne Handler ignoriert Node als erster Prozess im Container das Stoppen. Die angefangene Aufgabe kommt spaeter wieder dran
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => process.exit(0));

const db = createDb(connectionString, 3);
const push = createPush(
  db,
  publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : undefined,
);
const worker = createWorker(db, {
  highlights: createHighlights({ db, folder, push }),
});

console.log("Worker laeuft");
let cleanedAt = 0;
for (;;) {
  let isBusy = false;
  try {
    isBusy = await worker.runNext();
    if (Date.now() - cleanedAt > CLEAN_UP_MS) {
      cleanedAt = Date.now();
      await removeOldPieces(db, folder);
    }
  } catch (error) {
    // Datenbank kurz weg: weiter versuchen
    console.error(error);
  }
  if (!isBusy) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}
