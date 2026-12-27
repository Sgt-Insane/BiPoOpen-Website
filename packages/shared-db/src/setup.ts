// Laeuft beim Hochfahren des Stacks einmal vor der API: Migrationen einspielen, eine leere Datenbank mit Live-Daten fuellen.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './import/load';
import type { LegacyData } from './import/legacy';
import { loadMedia, type LegacyImages } from './import/media';
import { report } from './import/report';
import { transform } from './import/transform';
import { createAdmin, createDb } from './index';
import { migrate } from './migrate';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL fehlt');
const seedFile = process.env.SEED_FILE;
const mediaFolder = process.env.MEDIA_DIR;

const applied = await migrate(connectionString, fileURLToPath(new URL('./migrations', import.meta.url)));
console.log(applied.length ? `Migrationen eingespielt: ${applied.join(', ')}` : 'Datenbank ist aktuell');

const db = createDb(connectionString, 1);
try {
    if (!seedFile || !existsSync(seedFile)) console.log('Keine Live-Daten hinterlegt, nichts zu fuellen');
    else if (await db.player.count()) console.log('Datenbank enthaelt schon Daten, nichts zu fuellen');
    else {
        const data = JSON.parse(readFileSync(seedFile, 'utf8')) as LegacyData;
        await load(db, transform(data));
        const problems = await report(db, data);
        console.log(`Live-Daten uebernommen: ${await db.game.count()} Spiele, ${await db.player.count()} Spieler`);
        console.log(problems.length ? `ABWEICHUNGEN ZUR ALTEN SEITE:\n${problems.join('\n')}` : 'Pruefbericht: alt und neu stimmen ueberein');
    }

    // Eigener Schritt, damit eine schon gefuellte Datenbank die Bilder nachtraeglich bekommt
    const imagesFile = seedFile && join(dirname(seedFile), 'images.json');
    if (mediaFolder && imagesFile && existsSync(imagesFile) && !await db.media.count()) {
        const images = JSON.parse(readFileSync(imagesFile, 'utf8')) as LegacyImages;
        const problems = await loadMedia(db, JSON.parse(readFileSync(seedFile, 'utf8')) as LegacyData, images, join(dirname(seedFile), 'media'), mediaFolder);
        console.log([`${await db.media.count()} Bilder uebernommen`, ...problems].join('\n'));
    }

    // Erster Zugang zum Admin. Sobald es ein Konto gibt, aendern diese Angaben nichts mehr
    const { ADMIN_NAME, ADMIN_PASSWORD } = process.env;
    if (ADMIN_NAME && ADMIN_PASSWORD && !await db.user.count()) {
        await createAdmin(db, ADMIN_NAME, ADMIN_PASSWORD);
        console.log(`Admin-Konto "${ADMIN_NAME}" angelegt`);
    }
} finally {
    await db.$disconnect();
}
