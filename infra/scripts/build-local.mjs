// Baut alle Pakete und legt alles, was der lokale Stack braucht, nach dist/
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { APPS, COMPOSE_FILE, ENV_FILE, pnpm, root, target } from "./paths.mjs";

const run = (args) => new Promise((resolve) => pnpm(args).on("close", resolve));

// Erfundene Live-Spiele auf der Startseite, siehe apps/web/nuxt.config.ts
process.env.LIVE_MOCK = "1";
const code = await run("-r run build");
if (code) process.exit(code);

const [apps, infra] = [join(root, "apps"), join(root, "infra")];

// Nur den Inhalt ersetzen: Laufende Container behalten so ihre eingebundenen Ordner
const replaceFolder = (from, to) => {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(to))
    rmSync(join(to, entry), { recursive: true, force: true });
  // dereference: Verknuepfungen zeigen auf Pfade, die es im Container nicht gibt
  cpSync(from, to, { recursive: true, dereference: true });
};

for (const app of Object.keys(APPS))
  replaceFolder(join(apps, app, ".output"), join(target, "apps", app));
for (const service of ["api", "worker"])
  replaceFolder(join(apps, service, "dist"), join(target, "apps", service));

mkdirSync(join(target, "proxy"), { recursive: true });
cpSync(
  join(infra, "proxy/default.conf.template"),
  join(target, "proxy/default.conf.template"),
);
for (const file of [COMPOSE_FILE, ENV_FILE])
  cpSync(join(infra, file), join(target, file));

console.log(
  '\nFertig. Starten mit "pnpm stack:up", danach http://localhost:8080\nLaeuft der Stack schon: "pnpm stack restart"',
);
