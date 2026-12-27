import { getPlayerKey, getPlayerName, toSlug } from '@bipo/shared';
import type { Db, Prisma } from '@bipo/shared-db';

export const playerSelect = { id: true, name: true, slug: true, imageId: true } as const;

export const listPlayers = (db: Db) => db.player.findMany({ select: playerSelect, orderBy: { name: 'asc' } });

const PLAYER_LOCK = 1;

export const findPlayer = async (tx: Prisma.TransactionClient, name: string) => {
    const key = getPlayerKey(name);
    // Die Adresse grenzt nur ein: "Rene" und "René" teilen sie sich bis auf die Nummer am Ende
    const candidates = await tx.player.findMany({ where: { slug: { startsWith: toSlug(key) || 'spieler' } }, select: playerSelect });
    return candidates.find(player => getPlayerKey(player.name) === key);
};

// Jeder eingetragene Name ist ein Spieler, unbekannte werden angelegt
export const findOrCreatePlayer = async (tx: Prisma.TransactionClient, name: string) => {
    const existing = await findPlayer(tx, name);
    if (existing) return existing;

    // Zwei Spiele gleichzeitig mit demselben neuen Namen: nur eines legt ihn an
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PLAYER_LOCK})`;
    const created = await findPlayer(tx, name);
    if (created) return created;

    const base = toSlug(getPlayerName(name)) || 'spieler';
    const taken = new Set((await tx.player.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map(({ slug }) => slug));
    let slug = base;
    for (let number = 2; taken.has(slug); number++) slug = `${base}-${number}`;
    return tx.player.create({ data: { name: getPlayerName(name), slug }, select: playerSelect });
};
