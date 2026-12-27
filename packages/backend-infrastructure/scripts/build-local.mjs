// Baut alle Pakete und legt alles, was der lokale Stack braucht, nach infrastructure/
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, COMPOSE_FILE, ENV_FILE, pnpm, root, target } from './paths.mjs';

const run = args => new Promise(resolve => pnpm(args).on('close', resolve));

// Ohne Netz geht es mit dem letzten Abzug der Live-Daten weiter
const [buildCode, pullCode] = await Promise.all([run('-r run build'), run('--filter @bipo/shared-db run pull-live')]);
if (buildCode) process.exit(buildCode);
if (pullCode) console.warn('Live-Daten konnten nicht geholt werden, es bleibt beim letzten Abzug');

const packages = join(root, 'packages');

// Nur den Inhalt ersetzen: Laufende Container behalten so ihre eingebundenen Ordner
const replaceFolder = (from, to) => {
    mkdirSync(to, { recursive: true });
    for (const entry of readdirSync(to)) rmSync(join(to, entry), { recursive: true, force: true });
    // dereference: Verknuepfungen zeigen auf Pfade, die es im Container nicht gibt
    cpSync(from, to, { recursive: true, dereference: true });
};

for (const app of Object.keys(APPS)) replaceFolder(join(packages, `backend-${app}/.output`), join(target, 'apps', app));
replaceFolder(join(packages, 'backend-api/dist'), join(target, 'apps/api'));
replaceFolder(join(packages, 'shared-db/dist'), join(target, 'apps/db'));

mkdirSync(join(target, 'seed'), { recursive: true });
const live = join(packages, 'shared-db/live');
for (const file of ['live.json', 'images.json']) if (existsSync(join(live, file))) cpSync(join(live, file), join(target, 'seed', file));
if (existsSync(join(live, 'media'))) replaceFolder(join(live, 'media'), join(target, 'seed/media'));

mkdirSync(join(target, 'proxy'), { recursive: true });
cpSync(join(packages, 'backend-proxy/default.conf.template'), join(target, 'proxy/default.conf.template'));
for (const file of [COMPOSE_FILE, ENV_FILE]) cpSync(join(packages, 'backend-infrastructure', file), join(target, file));

console.log('\nFertig. Starten mit "pnpm stack:up", danach http://localhost:8080\nLaeuft der Stack schon: "pnpm stack restart"');
