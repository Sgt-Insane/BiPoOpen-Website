// Baut alle Pakete und legt alles, was der lokale Stack braucht, nach dist/
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, COMPOSE_FILE, ENV_FILE, pnpm, root, target } from './paths.mjs';

const run = args => new Promise(resolve => pnpm(args).on('close', resolve));

// Ohne Netz geht es mit dem letzten Abzug der Live-Daten weiter
const [buildCode, pullCode] = await Promise.all([run('-r run build'), run('--filter @bipo/db run pull-live')]);
if (buildCode) process.exit(buildCode);
if (pullCode) console.warn('Live-Daten konnten nicht geholt werden, es bleibt beim letzten Abzug');

const [apps, db, infra] = [join(root, 'apps'), join(root, 'packages/db'), join(root, 'infra')];

// Nur den Inhalt ersetzen: Laufende Container behalten so ihre eingebundenen Ordner
const replaceFolder = (from, to) => {
    mkdirSync(to, { recursive: true });
    for (const entry of readdirSync(to)) rmSync(join(to, entry), { recursive: true, force: true });
    // dereference: Verknuepfungen zeigen auf Pfade, die es im Container nicht gibt
    cpSync(from, to, { recursive: true, dereference: true });
};

for (const app of Object.keys(APPS)) replaceFolder(join(apps, app, '.output'), join(target, 'apps', app));
replaceFolder(join(apps, 'api/dist'), join(target, 'apps/api'));
replaceFolder(join(db, 'dist'), join(target, 'apps/db'));

mkdirSync(join(target, 'seed'), { recursive: true });
const live = join(db, 'live');
for (const file of ['live.json', 'images.json']) if (existsSync(join(live, file))) cpSync(join(live, file), join(target, 'seed', file));
if (existsSync(join(live, 'media'))) replaceFolder(join(live, 'media'), join(target, 'seed/media'));

mkdirSync(join(target, 'proxy'), { recursive: true });
cpSync(join(infra, 'proxy/default.conf.template'), join(target, 'proxy/default.conf.template'));
for (const file of [COMPOSE_FILE, ENV_FILE]) cpSync(join(infra, file), join(target, file));

console.log('\nFertig. Starten mit "pnpm stack:up", danach http://localhost:8080\nLaeuft der Stack schon: "pnpm stack restart"');
