// Startet eine App mit Vite. Der Proxy leitet ihre Adresse so lange auf den Dev-Server um.
import { APPS, compose, pnpm } from "./paths.mjs";

const app = process.argv[2];
if (!(app in APPS)) throw new Error(`Unbekannte App: ${app}`);

const variable = `${app.toUpperCase()}_UPSTREAM`;
compose(["up", "-d"], { [variable]: `host.docker.internal:${APPS[app]}` });
console.log(
  `\nhttp://localhost:8080 zeigt jetzt den Dev-Server fuer "${app}"\n`,
);

// Strg+C beendet den Dev-Server. Dieses Skript lebt weiter und stellt den Proxy zurueck.
process.on("SIGINT", () => {});
pnpm(`--filter @bipo/${app} run dev`).on("close", () =>
  compose(["up", "-d", "proxy"]),
);
