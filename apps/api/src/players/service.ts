import { getPlayerKey, getPlayerName, toSlug } from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";

export const playerSelect = {
  id: true,
  name: true,
  slug: true,
  imageId: true,
} as const;

export const listPlayers = (db: Db) =>
  db.player.findMany({ select: playerSelect, orderBy: { name: "asc" } });

const PLAYER_LOCK = 1;
export const lockPlayers = (tx: Prisma.TransactionClient) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(${PLAYER_LOCK})`;

export const getFreeSlug = async (
  tx: Prisma.TransactionClient,
  name: string,
  ownId?: string,
) => {
  const base = toSlug(getPlayerName(name)) || "spieler";
  const players = await tx.player.findMany({
    where: { slug: { startsWith: base }, id: { not: ownId } },
    select: { slug: true },
  });
  const taken = new Set(players.map(({ slug }) => slug));
  let slug = base;
  for (let number = 2; taken.has(slug); number++) slug = `${base}-${number}`;
  return slug;
};

export const findPlayer = async (
  tx: Prisma.TransactionClient,
  name: string,
) => {
  const key = getPlayerKey(name);
  // Die Adresse grenzt nur ein: "Rene" und "René" teilen sie sich bis auf die Nummer am Ende
  const candidates = await tx.player.findMany({
    where: { slug: { startsWith: toSlug(key) || "spieler" } },
    select: playerSelect,
  });
  return (
    candidates.find((player) => getPlayerKey(player.name) === key) ??
    (
      await tx.playerAlias.findUnique({
        where: { key },
        include: { player: { select: playerSelect } },
      })
    )?.player
  );
};

// Jeder eingetragene Name ist ein Spieler, unbekannte werden angelegt
export const findOrCreatePlayer = async (
  tx: Prisma.TransactionClient,
  name: string,
) => {
  const existing = await findPlayer(tx, name);
  if (existing) return existing;

  // Zwei Spiele gleichzeitig mit demselben neuen Namen: nur eines legt ihn an
  await lockPlayers(tx);
  const created = await findPlayer(tx, name);
  if (created) return created;

  return tx.player.create({
    data: { name: getPlayerName(name), slug: await getFreeSlug(tx, name) },
    select: playerSelect,
  });
};
