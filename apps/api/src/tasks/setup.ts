import { fileURLToPath } from "node:url";
import { createAdmin, type Db } from "@bipo/db";
import { migrate } from "@bipo/db/migrate";
import { syncFromLive } from "./sync";

// build.mjs legt den Ordner neben server.mjs
const migrationsFolder = fileURLToPath(
  new URL("./migrations", import.meta.url),
);

// Laeuft bei jedem Start, bevor die API Anfragen annimmt. Scheitert etwas, startet Docker sie neu und es geht von vorne los
export const setup = async (
  db: Db,
  connectionString: string,
  mediaFolder: string,
) => {
  const applied = await migrate(connectionString, migrationsFolder);
  console.log(
    applied.length
      ? `Migrationen eingespielt: ${applied.join(", ")}`
      : "Datenbank ist aktuell",
  );

  // Ersetzt bei jedem Start alle Spieldaten. Nur local und staging schalten das ein, prod nie
  const { SYNC_FROM_LIVE, ADMIN_NAME, ADMIN_PASSWORD } = process.env;
  if (SYNC_FROM_LIVE) await syncFromLive(db, mediaFolder, SYNC_FROM_LIVE);

  // Erster Zugang zum Admin. Sobald es ein Konto gibt, aendern diese Angaben nichts mehr
  if (ADMIN_NAME && ADMIN_PASSWORD && !(await db.user.count())) {
    await createAdmin(db, ADMIN_NAME, ADMIN_PASSWORD);
    console.log(`Admin-Konto "${ADMIN_NAME}" angelegt`);
  }
};
