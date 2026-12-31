import { fileURLToPath } from "node:url";
import { createAdmin, type Db } from "@bipo/db";
import { migrate } from "@bipo/db/migrate";
import { syncFromLive } from "./sync";

// build.mjs legt den Ordner neben server.mjs
const migrationsFolder = fileURLToPath(
  new URL("./migrations", import.meta.url),
);

// Erster Zugang, danach aendern die Angaben nichts mehr. Bis Dezember 2026 hatte das Konto einen Namen statt einer E-Mail,
// es bekommt sie hier nachgetragen und behaelt sein Passwort
export const setupAdmin = async (db: Db, login: string, password: string) => {
  const email = login.trim().toLowerCase();
  if (!(await db.user.count())) {
    await createAdmin(db, email, password);
    console.log("Super-Admin angelegt");
    return;
  }
  const old = await db.user.findFirst({ where: { email: null } });
  if (!old || (await db.user.count({ where: { email } }))) return;
  await db.user.update({ where: { id: old.id }, data: { email } });
  console.log("Das Admin-Konto meldet sich jetzt mit seiner E-Mail an");
};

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
  const { SYNC_FROM_LIVE, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (SYNC_FROM_LIVE) await syncFromLive(db, mediaFolder, SYNC_FROM_LIVE);

  if (ADMIN_EMAIL && ADMIN_PASSWORD)
    await setupAdmin(db, ADMIN_EMAIL, ADMIN_PASSWORD);
};
