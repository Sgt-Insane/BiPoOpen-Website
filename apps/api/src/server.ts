import { createDb } from "@bipo/db";
import { createApp } from "./app";
import { startAnnouncements } from "./push/announcements";
import { createPush } from "./push/service";
import { printOneTimePassword } from "./tasks/oneTimePassword";
import { setup } from "./tasks/setup";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL fehlt");
const mediaFolder = process.env.MEDIA_DIR;
if (!mediaFolder) throw new Error("MEDIA_DIR fehlt");
const port = Number(process.env.PORT) || 3000;

// Ohne Schluessel laeuft alles, nur ohne Benachrichtigungen
const {
  VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: subject,
} = process.env;
const vapid =
  publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : undefined;
if (!vapid)
  console.warn("VAPID-Schluessel fehlen, es gibt keine Benachrichtigungen");

// Ohne Handler ignoriert Node als erster Prozess im Container das Stoppen, und Docker wartet 10 Sekunden
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => process.exit(0));

const db = createDb(connectionString);
// Notfall, wenn kein Super-Admin mehr hineinkommt: node server.mjs einmal-passwort <E-Mail>
const [task, login] = process.argv.slice(2);
if (task === "einmal-passwort") {
  await printOneTimePassword(db, login);
  process.exit();
}
await setup(db, connectionString, mediaFolder);
createApp({ db, mediaFolder, vapid }).listen({
  port,
  hostname: "0.0.0.0",
});
startAnnouncements(createPush(db, vapid));
console.log(`API laeuft auf Port ${port}`);
