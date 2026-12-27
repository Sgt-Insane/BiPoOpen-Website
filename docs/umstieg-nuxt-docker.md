# Umstieg auf Nuxt, Elysia, PostgreSQL und Docker (#93)

Grober Umsetzungsplan, Stand 27.12.2026. Schritt 1 und der Kern von Schritt 3 sind gebaut und laufen im lokalen Docker-Stack. Von Schritt 4 stehen Anmeldung, Spieler, Wettbewerbe samt Verwaltung, Spiele, Shots, Bilder, Statistik, Tabellen und Elo. Schritt 5, die Verwaltung unter `/admin/`, ist fertig.

## 1. Zielbild

```
Browser ──HTTPS──> proxy (nginx)
                     ├── /            → web      (Nuxt)
                     ├── /Knecht/     → knecht   (Nuxt)
                     ├── /admin/      → admin    (Nuxt)
                     ├── /api/        → api      (Elysia, auch WebSocket)
                                          api ──> db (PostgreSQL, Volume "db")
                                          backup ──> tägliche Sicherung von db und media
```

**Was der Proxy macht:** Nach außen ist nur ein Dienst erreichbar, der nginx auf Port 80/443. Er schaut auf den Anfang der Adresse und reicht die Anfrage an den passenden Container weiter. Für den Browser ist alles dieselbe Seite. Deshalb teilen sich Web, Knecht und Admin den Browser-Speicher (Standard-Profil, laufendes Spiel), und es gibt keine CORS-Probleme. Die Datenbank ist von außen nicht erreichbar.

## 2. Monorepo

`mise` installiert Node und pnpm in festen Versionen, pnpm verwaltet die Workspaces.

| Paket | Inhalt |
| --- | --- |
| `packages/shared` | Zod-Schemas, daraus abgeleitete Typen, Util-Funktionen, Knecht-Engine, Statistik, Elo |
| `packages/shared-db` | Prisma-Schema, Migrationen, Seed, Import aus MongoDB |
| `packages/shared-frontend` | gemeinsame UI als Nuxt-Layer: Theme, Avatar, MatchElement, Spiel eintragen, Bilder zuschneiden, API-Client |
| `packages/backend-api` | Elysia-API |
| `packages/backend-web` | öffentliche Webseite |
| `packages/backend-knecht` | BiPo Knecht, Lobby (`/Mitspielen`), Spiel filmen (`/Aufnahme`) |
| `packages/backend-admin` | alles, was heute unter `/Manage` liegt |
| `packages/backend-proxy` | nginx-Konfiguration und Image |
| `packages/backend-infrastructure` | `docker-compose-local.yml`, `-staging.yml` und `-deploy.yml`, dazu je eine `.env.local`, `.env.staging` und `.env.deploy`, alles direkt im Ordner. Dazu die Build-Skripte. Die Dateien für staging und deploy enthalten Passwörter und sind nicht in Git, Vorlage: `.env.example` |
| `infrastructure/` (Root) | **nur Build-Ergebnis**, nicht in Git: alles liegt direkt in diesem Ordner, ohne Unterordner je Umgebung. Enthält `docker-compose-local.yml`, `.env.local`, Konfiguration und lokal die gebauten Pakete |

Die Knecht-Engine kommt nach `shared`, weil rund 40 Dateien außerhalb des Knechts sie nutzen (Profil, Live-Seite, Spielverlauf, Wrapped).

### Typen
- Zod-Schemas in `shared` beschreiben alle Ein- und Ausgaben der API. Typen entstehen nur per `z.infer`, die globalen Typen aus `types.d.ts` entfallen.
- Elysia prüft mit diesen Schemas. Die Frontends rufen die API über den typisierten Client Eden auf: Ändert sich ein Feld, schlägt der Build fehl.
- Tabellen beschreibt Prisma, denn aus Zod lassen sich keine Migrationen erzeugen. Die API übersetzt zwischen beiden, der Compiler prüft die Übersetzung.
- Auch Wurfdaten (`data`, heute ein freies Feld) bekommen ein Schema je Wurfart.

### Elysia läuft auf Node
Die API nutzt Elysia mit dem Adapter `@elysiajs/node`. So gibt es im ganzen Projekt nur eine Laufzeit. Getestet mit Elysia 1.4.34 und Adapter 1.4.5: HTTP, Zod-Prüfung, WebSocket-Verbindung und das Verteilen an einen Raum funktionieren. Zwei Macken umgehen wir in einer gemeinsamen WebSocket-Hilfsfunktion:
- Nachrichten kommen als Text statt als Objekt an, die eingebaute Prüfung schlägt deshalb immer fehl. Wir parsen und prüfen selbst mit Zod.
- `beforeHandle` läuft je Verbindung zweimal. Dort darf nur geprüft werden (z. B. Rechte), nichts gezählt oder gespeichert.

Sollte der Adapter später Probleme machen, ist ein Wechsel auf Bun klein: Adapter weglassen und das Basis-Image tauschen.

## 3. Befehle und Build

| Befehl | Wirkung |
| --- | --- |
| `pnpm build:local` | baut alle Pakete direkt nach `infrastructure/`, ohne eigene Images. Standard-Images binden die Dateien direkt ein |
| `pnpm build:watch:frontend`, `:admin`, `:knecht` | startet die App mit Vite. nginx leitet deren Adresse auf den Dev-Server um, der Rest kommt aus dem Stack |
| `pnpm build:watch:api` | baut die API bei jeder Änderung in den Stack und startet nur den API-Container neu |
| `pnpm db:pull-live` | holt einen aktuellen Abzug der Live-Daten |
| `pnpm stack:up` | startet alles. Andere Compose-Befehle: `pnpm stack logs api`, `pnpm stack restart` … |
| `pnpm stack:reset` | stoppt den Stack und löscht die lokale Datenbank, der nächste Start füllt sie neu |

**CI (GitHub Actions):** Tests und Typprüfung → Images bauen und in die GitHub-Registry legen → Ordner `infrastructure/` für staging oder deploy erzeugen → auf den Server kopieren → `docker compose up -d`. `dev` geht auf staging, `main` auf live.

**Start des Stacks:** Datenbank → Migrationen → (nur lokal) Seed, falls die DB leer ist → API → Apps → Proxy.

**Live-Daten lokal:** Der Abzug enthält **keine Push-Anmeldungen und keine Zugänge**, sonst gingen beim Entwickeln echte Nachrichten an echte Handys. Er liegt nur lokal, weil das Repository öffentlich ist. Bis zur Umstellung kommt er aus der öffentlichen API der alten Seite, danach aus dem Live-Backup.

## 4. Datenbank (PostgreSQL)

### Heutiger Bestand

| Quelle | Umfang |
| --- | --- |
| Turnierspiele, eingebettet in 13 Turniere | 508, davon 429 mit Ergebnis ohne das Test-Turnier |
| Offene Spiele | 822, davon 64 mit Wurfdaten |
| Liga- und Pokalspiele | 326, davon 61 mit Wurfdaten |
| Würfe | 10.744 |
| Profilbilder | 38 |

**Alle 1.577 gespielten Spiele landen in einer Tabelle `games`.**

### Überblick

Maßgeblich ist `packages/shared-db/prisma/schema.prisma`. Turnier, Liga und Pokal sind je eine Zeile in `competitions`:

```
competitions                 „Weck BiPo Open 2026“
 ├── competition_teams       wer macht mit
 └── stages                  Gruppe A, Viertelfinale, Hauptrunde …
      ├── stage_teams        Gruppeneinteilung
      ├── matchups           wer trifft auf wen
      └── games              gespielte Spiele
           ├── game_sides    Endstand je Seite
           ├── game_players  Treffer je Spieler
           ├── game_events   Würfe und Ereignisse
           └── game_recordings  rohe Knecht-Eingaben (für #77)
```

| Bereich | Tabellen |
| --- | --- |
| Spieler und Teams | `players`, `teams`, `team_members` |
| Wettbewerbe | `competitions`, `competition_teams`, `stages`, `stage_teams`, `matchups` |
| Spiele | `games`, `game_sides`, `game_players`, `game_events`, `game_recordings`, `locations`, `shots`, `mile_runs` |
| Laufende Spiele | `live_games`, `live_devices`, `lobbies`, `lobby_players` |
| Benachrichtigungen | `push_subscriptions`, `push_follows`, `announcements` |
| Konten | `users`, `user_credentials`, `user_roles`, `sessions` |
| Bilder | `media` |

**Regeln**
- `games` enthält nur gespielte Spiele. Geplante Spiele sind Paarungen ohne Spiel. Ohne Stage ist es ein offenes Spiel.
- Gleicher Name und gleiche Spieler = dasselbe Team, auch über mehrere Jahre.
- Jeder eingetippte Name wird ein Spieler. Doppelte führt der Admin zusammen.
- Gelöschte Spiele sind nur ausgeblendet (`deleted_at`).
- Tabellen, Sieger, Statistik und Elo werden nicht gespeichert, die API berechnet sie.
- Ein Unentschieden ist weder Sieg noch Niederlage. Die alte Seite zählt es im Profil als Sieg für das zweite Team.
- `competitions.is_ranked`: Nur die BiPo Open 2020 und 2022 bis 2026 zählen heute für Profile und Elo, 2021, SCW und Kirmes nicht. Das bleibt so.
- Turnierspiele ohne Uhrzeit haben ein leeres `played_at`, es gilt der Beginn des Turniers (`competitions.starts_at`). Die Tage stammen von den Plakaten, 2025 von den Fotos. Für 2020, 2023 und 2025 ist keine Uhrzeit bekannt, dort gilt 14 Uhr.
- Spiele der BiPo Opens bekommen beim Import das Stammhaus als Ort, die alte Seite ergänzte es erst auf der Karte.
- Rekorde, Abzeichen, Stellungen und Wurfstatistik rechnet die API aus den Spielen (`packages/shared/src/stats`). Anders als auf der alten Seite zählen in der Wurfstatistik auch Ligaspiele, die 10:0 aus dem Turnier 2020 (nur Sieger bekannt) sind kein „Zu Null“, und wer ohne Namen eingetragen ist, schuldet keine nackte Meile.
- **Nächstes Turnier** (`is_next`, höchstens eines): Countdown auf der Startseite und oben in der Turnierauswahl.
- **Anmeldung** (`is_registration_open`, Tabelle `registrations`): ohne Konto unter `/2027/Anmeldung`, mit Limit gegen Spam. Spieler und Team entstehen erst, wenn der Admin annimmt. Das Auslosen der Gruppen schließt die Anmeldung. Die Anmeldungen der alten Seite werden nicht übernommen.
- **Spieler löschen:** Die Spiele bleiben, der Platz wird leer und heißt „Unbekannt“. Gesperrt, solange der Spieler in einem laufenden Wettbewerb steht oder ein Konto hat.

### Konten und Rechte
Das erste Admin-Konto entsteht beim Hochfahren aus `ADMIN_NAME` und `ADMIN_PASSWORD`, aber nur, solange es kein Konto gibt. Lokal: `admin` / `admin`.

Der Admin-Login ist kein Sonderfall, sondern das erste Stück des späteren Kontosystems (#29):
- Ein Admin ist ein normales Konto mit der Rolle `admin`. Neue Rollen brauchen keinen Umbau.
- Rechte wie `game.create`, `game.edit`, `game.delete` oder `competition.manage` stehen in `shared`, dazu welche Rolle welche Rechte hat. Die API prüft immer das Recht, nie die Rolle.
- „Nicht angemeldet“ ist auch eine Rolle (`guest`) und darf Spiele eintragen, auch wenn es später Konten gibt.
- **Schutz vor Spam:** Je Internetanschluss gehen 3 Spiele pro Minute und 30 pro Stunde (`limit.ts`). Shots und Profilbilder haben eigene Grenzen. Wiederholte und abgelehnte Anfragen zählen nicht, für Admins gilt die Bremse nicht. Beim Staging prüfen, dass nginx die echten Adressen sieht, sonst teilen sich alle eine Grenze.
- `games.created_by` merkt sich das Konto, falls vorhanden. So geht später „eigene Spiele bearbeiten“.
- Die Anmeldung läuft über ein sicheres Cookie und gilt damit für Web, Knecht und Admin zugleich.

### Übertragung der alten Daten
Umgesetzt in `packages/shared-db/src/import`. Der Import liest die öffentliche API der alten Seite, braucht also keinen Zugang zu MongoDB.
- Namen, die sich nur in Groß-/Kleinschreibung oder Leerzeichen unterscheiden, werden zusammengelegt. Ähnliche Namen nicht, außer sie stehen in der Korrekturliste in `names.ts` (bisher Luisa Wieneke, Nina Bienek, Rene Manke, Frederick Reckhaus, Fabio Riedl, Maja Langer und Jenni Lemke). Martin und Marvin Brandt sind zwei verschiedene Personen.
- Der **Prüfbericht** läuft nach jedem Import mit: Anzahl Spiele, Würfe und Shots, Spiele, Siege und Treffer je Spieler, Turniersieger. Stand 27.12.2026: 1.577 Spiele, 290 Spieler, keine Abweichung.
- Turnier 2021 ist schon heute unvollständig: 8 Spiele mit Ergebnis, K.o.-Runde ohne Teams.
- Profilbilder und Teamlogos kommen mit (93 Bilder).
- Noch offen: Push-Anmeldungen (erst bei der Umstellung, braucht Zugang zu MongoDB).
- Elo, Ranglisten, Tabellen und Profile sind Wert für Wert mit der alten Seite verglichen, ohne Abweichung.

## 5. Externe Dienste

| Heute | Künftig |
| --- | --- |
| Vercel (Frontend, Backend) | Docker-Stack |
| MongoDB Atlas | PostgreSQL im Stack |
| Profilbilder: liegen in **MongoDB**, nicht bei Supabase | Volume `media` |
| Teamlogos: Supabase Storage | Volume `media` |
| Live-Abgleich der Lobby: Supabase Realtime | WebSocket der API |
| Google Fonts, Schrift über jsDelivr | im Projekt |
| Vercel Analytics, Google Analytics | weglassen, später optional eigenes Werkzeug im Stack |
| Turnierfotos: Google Drive, rund 3.000 Bilder | bleiben vorerst dort, Umzug wird ein eigenes Issue |
| Luftbild und Adresssuche der Karte (Esri, Photon) | bleiben extern, selbst betreiben lohnt nicht |
| Push | läuft technisch immer über Google, Apple und Mozilla |

Für Uploads reicht das Volume `media`. Die API liefert die Bilder unter `/api/media/:id` aus, der Browser behält sie dauerhaft. Ein S3-Dienst im Stack wäre für 38 Profilbilder und die Teamlogos nur mehr Wartung.

**Hosting:** ein einzelner Linux-Server mit Docker, 4 Kerne und 8 GB RAM, Standort Deutschland. Ein VPS bei Hetzner in dieser Größe kostet laut mehreren Quellen etwa 10,50 € netto im Monat. Preise haben sich 2026 mehrfach geändert, und günstige Tarife waren zeitweise nicht bestellbar, also vor dem Bestellen prüfen. Der Stack läuft bei jedem anderen Anbieter genauso. Eine Kopie der Backups sollte außerhalb des Servers liegen.

## 6. Schritte

Die alte Seite läuft auf Vercel weiter, bis Schritt 9 abgeschlossen ist.

1. **Grundgerüst:** mise, pnpm, Pakete, Compose local, Proxy, leere Apps. *Fertig, wenn `build:local` und `docker compose up` alle Adressen ausliefern.*
2. **`shared`:** Zod-Schemas, Engine und Statistik mit bestehenden Tests umziehen.
3. **`shared-db`:** Schema, Migrationen, Import, Prüfbericht, Seed. *Fertig, wenn alt und neu übereinstimmen.*
4. **`backend-api`:** Endpunkte, Bilder, Push, WebSocket, Anmeldung für den Admin.
   - Fertig: `/api/auth`, `/api/players`, `/api/competitions` (lesen), `/api/games` (lesen, eintragen, bearbeiten, ausblenden, wiederherstellen), `/api/shots`, `/api/media`, `/api/ranking`, Profile unter `/api/players/:slug` (dazu `/achievements` und `/duel/:other`), Tabellen unter `/api/competitions/:slug/standings`.
   - Verwalten unter `/api/manage`: Wettbewerbe anlegen, ändern und löschen, Teams, Auslosung, Pokalrunden, Spieler umbenennen und zusammenführen.
   - K.o.-Runde und Final Four füllen sich nach jedem Ergebnis von selbst. Eine Änderung, die eine schon gespielte Paarung verschieben würde, lehnt die API ab.
   - Offen: Push, Lobby und Live-Spiel über WebSocket. Wer durch ein eingetragenes Spiel ein Abzeichen oder einen Rekord bekommt, erfährt das noch nicht.
5. **`backend-admin`:** kleinste App, testet das Zusammenspiel.
   - Fertig: Spiele suchen, eintragen, bearbeiten, übertragen, löschen und wiederherstellen, Wettbewerbe mit Teams, Logos, Auslosung und Pokalrunden, Spieler umbenennen, zusammenführen und Bilder.
   - Noch nicht dabei: Ort eines Spiels ändern (er bleibt beim Bearbeiten erhalten).
6. **`backend-web`:** Seiten umziehen, Server-Rendering, Link-Vorschauen. Damit ist auch #91 erledigt.
   - Steht: Startseite (Kacheln mit Countdown, Liga, Cup, Monat und Turniersieger, letzte Spiele, Fotos; die Zahlen kommen fertig aus `/api/highlights`), Kopf, Navigation und Fuß, Spielersuche, Turnierauswahl, Eintragen (offen, Liga, Cup), Weltrangliste, Ergebnisse, Regeln, Impressum, Liga (Tabelle, Spieltage, Final 4, Auslosung), League Cup und Turniere (Gruppen, K.o.-Phase, MVP, Fotos) und Spielerprofil (Elo, Liga, Aktivität, Statistik, Partner und Gegner, Spiele, Erfolge mit Rekorden, Abzeichen und Stellungen, Werte aus dem Knecht) und Vergleich zweier Spieler, Karte aller Spielorte (`/Karte`, dazu Kachel auf der Startseite und Lieblingsorte im Profil) und Ort beim Eintragen. Orte sind Zeilen der Tabelle `locations`; bekannte Orte (`is_fixed`) pflegt der Admin unter „Orte“. Ein Turnier hat einen eigenen Ort (`competitions.location_id`), seine Spiele speichern nur einen abweichenden. Dazu die Seiten `/Nackte-Meilen` und `/Offene-Shots` mit Hinweis im Profil. Offene Meilen ergeben sich aus den Spielen ohne Treffer, nur gelaufene stehen in der Tabelle `mile_runs`; eingetragen werden sie im Admin unter „Meilen“ (Recht `mile.write`). Im Profil fehlt noch Folgen (mit Push). Offene Anmeldungen stehen auf der Startseite direkt unter den Kacheln, Live-Spiele kommen an dieselbe Stelle, nie darüber. Dazu `/Neuigkeiten` (liest dieselbe `releases.json` wie die alte Seite, GitHub Releases kommen später mit #110) und `/Wrapped`: Die API rechnet alle Zahlen (`/api/wrapped/:year` und `/:slug`), jedes Jahr erscheint es von selbst am 4. Dezember um 18 Uhr und steht bis Ende Januar auf der Startseite. Beim Eintragen zeigt eine Vorschau den Elo-Wechsel. Mit dem Knecht gezählte Spiele klappen einen Spielverlauf auf (Diagramm, Trefferquote, Spieler mit Titeln, alle Würfe); er lädt die Würfe erst dann über `/api/games/:id`, gerechnet wird mit `packages/shared/src/stats`. Auf der Startseite kommen Live-Spiele und der Hinweis auf Push mit ihren Seiten dazu. Titel und Vorschautext kommen je Seite vom Server (`usePageMeta`).
   - Vorschaubilder für geteilte Links (#91): Jede Seite hat ein eigenes Bild (`usePageMeta(titel, text, vorschau)`), gezeichnet im Server unter `/vorschau/…png` ohne fremden Dienst. Die Adresse hängt am Inhalt, ein neuer Stand ergibt also ein neues Bild. Nach einem Neustart des Servers zeigen alte Adressen das allgemeine Bild, bis die Seite wieder aufgerufen wird.
   - Winter-Design (Lichterkette, Schnee, Mützen, Schneedecke) vom 15.11. bis 6.1. von selbst, zum Testen `?winter=1` oder `?winter=0`. Ein Team kann ein Winterlogo haben (`teams.winter_logo_id`), das die API in dieser Zeit ausliefert. Im Admin gibt es dafür noch kein Feld.
   - Installation als App: `public/manifest.webmanifest` und ein eigener Service Worker `public/sw.js` unter der Adresse des alten. Alles kommt zuerst aus dem Netz, ohne Internet die schon geöffneten Seiten. Admin und Kontodaten werden nie gespeichert. Eine neue Version lädt die App beim Zurückholen aus dem Hintergrund, bei offenem Fenster erst beim nächsten Seitenwechsel.
   - Offen: Push (auch im Service Worker, muss vor der Umstellung drin sein, sonst kommen bei installierten Apps keine Pushes an), Push zum Wrapped.
   - Aufbau von `pages`: Unterseiten mit eigenem Inhalt sind eigene Dateien (`[tournament]/MVP.vue`, `[season]/Pokal.vue`), der Rahmen liegt als gleichnamige Datei daneben (`[tournament].vue`) und lädt die Daten einmal. Gleiche Seite mit anderen Daten ist ein Parameter (Saison, Liga, `?gruppe=B`).
   - Die Hall of Fame ist komplett entfernt und kommt mit #89 neu.
7. **`backend-knecht`:** Knecht, Lobby, Aufnahme.
8. **Staging:** Server, CI, HTTPS, Backup samt Wiederherstellung testen, ein paar Tage mit echten Handys spielen.
   - Datenschutzerklärung (`Datenschutz.vue`) fertig ausfüllen: Hoster und Löschfrist der Protokolle. nginx muss die Protokolle dann auch wirklich nach dieser Frist löschen, mit dem Hoster braucht es einen Vertrag zur Auftragsverarbeitung.
   - Vorher prüfen, ob die Erklärung noch zu den umgezogenen Funktionen passt (Karte, Standort, Push, Video, Turnierfotos).
9. **Umstellung:** Schreibsperre auf der alten Seite, letzter Import, Prüfbericht, DNS umstellen. Der Weg zurück bleibt offen: Die alte Seite bleibt stehen.

## 7. Risiken

- **Installierte Apps:** Auf den Handys steckt noch der alte Service Worker. Er muss sich sauber durch den neuen ersetzen, sonst bleiben Leute auf der alten Version hängen. Das wird auf iPhone und Android getestet.
- **Knecht als eigene App:** Der Wechsel zwischen Webseite und Knecht lädt die Seite künftig neu. Die Spieldaten müssen über Adresse oder Browser-Speicher übergeben werden, der Knecht braucht einen eigenen Offline-Cache.
- **Push:** Bestehende Anmeldungen gelten nur mit gleicher Domain und gleichen VAPID-Schlüsseln weiter.
- **Alte Adressen:** `/Manage`, `/Mitspielen/:Code`, `/Knecht?join=` und alle geteilten Links leitet nginx weiter.
- **Server-Rendering:** Viel Code greift direkt auf `window` und `localStorage` zu. Knecht und Admin laufen deshalb ohne Server-Rendering, die Webseite wird Seite für Seite umgestellt.
- **Betrieb:** Updates, Überwachung und Ausfälle liegen künftig bei dir.

## 8. Entscheidungen

**Von dir entschieden (27.12.2026)**
- Login nur für Admins: alles unter `/admin` sowie Bearbeiten und Löschen. Eintragen und Knecht bleiben ohne Login, Accounts mit Nutzungsrechten (#29) kommen später und sind im Datenmodell schon vorgesehen.
- Eintragen bleibt auch mit Konten für alle offen, aber mit Bremse gegen Spam.
- Die Verwaltung bleibt eine eigene App unter `/admin/`, damit sich ihr Code nicht mit der Webseite mischt. Das Profil verlinkt sie nur für Konten mit passendem Recht.
- Images liegen in der GitHub-Registry.
- Turnierfotos bleiben vorerst bei Google Drive.
- Auf der alten Seite werden bis zur Umstellung nur noch Fehler behoben.

**Festgelegt, falls du nichts anderes sagst**

- PostgreSQL als Datenbank, Prisma in fester Version 7. Version 8 ist sehr neu.
- HTTPS über Let's Encrypt, automatisch erneuert.
- Adressen bleiben, wie sie sind, nur `/Manage` wird zu `/admin`.
- Das Design bleibt gleich, die Umstellung ist rein technisch.
- Test-Turnier „Weck BiPo Open 2026 Test“ wird nicht übernommen, die SCW- und Kirmes-Turniere schon.
