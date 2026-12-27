import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readImageInfo, type Db, type Prisma } from '@bipo/shared-db';
import { ApiError } from '../errors';

// Dateien im Ordner heissen wie die id des Bildes
export const createMedia = (db: Db, folder: string) => {
    const getPath = (id: string) => join(folder, id);

    // Raeumt Bilder weg, die niemand mehr nutzt: ersetzte und die von geloeschten Teams
    const removeUnused = async () => {
        const isUnused = { players: { none: {} }, teams: { none: {} }, winterTeams: { none: {} }, competitionTeams: { none: {} }, registrations: { none: {} } };
        for (const { id } of await db.media.findMany({ where: isUnused, select: { id: true } })) {
            const { count } = await db.media.deleteMany({ where: { id, ...isUnused } });
            if (count) await rm(getPath(id), { force: true });
        }
    };

    return {
        read: async (id: string) => {
            const media = await db.media.findUnique({ where: { id } });
            const bytes = media && await readFile(getPath(id)).catch(() => null);
            if (!media || !bytes) throw new ApiError(404, 'Dieses Bild gibt es nicht');
            return { mime: media.mime, bytes };
        },
        // assign haengt das Bild an einen Spieler oder ein Team
        save: async (file: Blob, assign: (tx: Prisma.TransactionClient, id: string) => Promise<unknown>) => {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const info = readImageInfo(bytes);
            if (!info) throw new ApiError(400, 'Das ist kein gültiges Bild (PNG, JPEG oder WebP)');
            const id = crypto.randomUUID();
            await mkdir(folder, { recursive: true });
            await writeFile(getPath(id), bytes);
            try {
                await db.$transaction(async (tx) => {
                    await tx.media.create({ data: { id, ...info } });
                    await assign(tx, id);
                });
            } catch (error) {
                await rm(getPath(id), { force: true });
                throw error;
            }
            await removeUnused();
            return id;
        },
        removeUnused,
    };
};

export type Media = ReturnType<typeof createMedia>;
