Every year I host a Beer Pong Tournament called "Weck BiPo Open". This year I decided to create a website to manage the tournament and display additional information. This Website has a backend to manage tournaments (create teams and groups, set game results etc.).

More information: https://simonweck.de/Work/Weck-BiPo-Open-Website

## Entwicklung

Die Seite besteht aus Nuxt, Elysia und PostgreSQL. Gestartet wird alles über Docker, der Code liegt in `apps/` (Webseite, Admin, Knecht, API, Worker), `packages/` (geteilter Code) und `infra/` (Compose, Proxy, Skripte).

Voraussetzungen: [mise](https://mise.jdx.dev) und Docker.

```sh
mise install        # Node und pnpm in der richtigen Version
pnpm install
pnpm build:local    # baut alles nach dist/
pnpm stack:up       # http://localhost:8080, holt bei jedem Start der API die Live-Daten
```

Der Worker (`apps/worker`) arbeitet Aufgaben aus der Datenbank ab, die für eine Anfrage zu lange dauern. Bisher schneidet er Highlight-Videos. Eine neue Art von Aufgabe kommt in [jobs.ts](packages/db/src/jobs.ts) und als Funktion in [main.ts](apps/worker/src/main.ts) dazu. Nach Änderungen an den Knecht-Animationen: `pnpm --filter @bipo/worker animations`.

Danach je nach Arbeit `pnpm build:watch:frontend`, `:knecht`, `:admin` oder `:api`.

Vor einem Push: `pnpm lint:fix` und `pnpm format`. Die Pipeline prüft Linter, Formatierung, Typen und Tests.

## Veröffentlichen

| Auslöser                            | Ergebnis                                     |
| ----------------------------------- | -------------------------------------------- |
| Push auf `main`                     | prüfen, Images bauen, auf Staging ausliefern |
| GitHub-Release mit Tag wie `v3.0.0` | dieselben Images gehen auf Prod              |

Der Server fragt alle zwei Minuten nach neuen Images. Einrichtung: [setup-server.sh](infra/scripts/setup-server.sh), Sicherungen: [backup.sh](infra/scripts/backup.sh).
