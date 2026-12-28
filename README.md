Every year I host a Beer Pong Tournament called "Weck BiPo Open". This year I decided to create a website to manage the tournament and display additional information. This Website has a backend to manage tournaments (create teams and groups, set game results etc.).

More information: https://simonweck.de/Work/Weck-BiPo-Open-Website

## Entwicklung (neuer Aufbau)

Die Seite zieht gerade auf Nuxt, Elysia, PostgreSQL und Docker um. Gestartet wird alles über Docker, der Code liegt in `apps/` (Webseite, Admin, Knecht, API), `packages/` (geteilter Code) und `infra/` (Compose, Proxy, Skripte).

Voraussetzungen: [mise](https://mise.jdx.dev) und Docker.

```sh
mise install        # Node und pnpm in der richtigen Version
pnpm install
pnpm build:local    # baut alles nach dist/
pnpm stack:up       # http://localhost:8080, füllt eine leere Datenbank mit den Live-Daten
```

Danach je nach Arbeit `pnpm build:watch:frontend`, `:knecht`, `:admin` oder `:api`.

Die alte Seite (`packages/frontend`, `packages/backend`) läuft bis zur Umstellung mit npm: `npm install`, `npm run dev`. npm und pnpm ersetzen sich gegenseitig `node_modules`, nach einem Wechsel also neu installieren.
