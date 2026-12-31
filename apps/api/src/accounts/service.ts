import {
  getRolesWith,
  parseRoles,
  type accountUpdateSchema,
  type PlayerChoice,
  type registerSchema,
} from "@bipo/shared";
import { hashPassword, type Db, type Prisma } from "@bipo/db";
import type { z } from "zod";
import { setOneTimePassword } from "../auth/password";
import { ApiError } from "../errors";
import {
  findOrCreatePlayer,
  findPlayer,
  lockPlayers,
  playerSelect,
} from "../players/service";
import type { Push } from "../push/service";

type Tx = Prisma.TransactionClient;

// Sonst koennte niemand mehr Rollen vergeben. Nach der Aenderung aufrufen, der Fehler nimmt sie zurueck
export const checkSuperadminLeft = async (tx: Tx) => {
  const count = await tx.user.count({
    where: { isActive: true, roles: { some: { role: "superadmin" } } },
  });
  if (!count)
    throw new ApiError(409, "Es muss mindestens einen Super-Admin geben");
};

const findChoice = async (tx: Tx, choice: PlayerChoice) => {
  if ("name" in choice) return findPlayer(tx, choice.name);
  const player = await tx.player.findUnique({ where: { id: choice.playerId } });
  if (!player) throw new ApiError(404, "Diesen Spieler gibt es nicht");
  return player;
};
const checkFree = async (
  tx: Tx,
  userId: string,
  player: { id: string; name: string },
) => {
  if (
    await tx.user.count({ where: { playerId: player.id, id: { not: userId } } })
  )
    throw new ApiError(409, `${player.name} gehört schon einem anderen Konto`);
};
// Mehrere Konten duerfen denselben Spieler wollen, sonst koennte jemand den Echten aussperren
const saveRequest = async (tx: Tx, userId: string, choice: PlayerChoice) => {
  const player = await findChoice(tx, choice);
  if (player) await checkFree(tx, userId, player);
  const name =
    player?.name ?? (choice as { name: string }).name.replace(/\s+/g, " ");
  const data = { name, playerId: player?.id ?? null, createdAt: new Date() };
  await tx.playerRequest.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  return name;
};
// Damit ist das Konto bestaetigt
const linkPlayer = async (tx: Tx, userId: string, choice: PlayerChoice) => {
  await lockPlayers(tx);
  if (!(await tx.user.count({ where: { id: userId } })))
    throw new ApiError(404, "Dieses Konto gibt es nicht mehr");
  const player =
    "name" in choice
      ? await findOrCreatePlayer(tx, choice.name)
      : (await findChoice(tx, choice))!;
  await checkFree(tx, userId, player);
  await tx.user.update({
    where: { id: userId },
    data: { playerId: player.id },
  });
  await tx.playerRequest.deleteMany({ where: { userId } });
  return player.name;
};
const getRequest = async (tx: Tx, userId: string) => {
  const request = await tx.playerRequest.findUnique({ where: { userId } });
  if (!request) throw new ApiError(404, "Diese Anfrage gibt es nicht mehr");
  return request;
};

export const createAccounts = (db: Db, push: Push) => {
  const notifyAdmins = async (name: string) => {
    const admins = await db.user.findMany({
      where: {
        isActive: true,
        roles: { some: { role: { in: getRolesWith("account.manage") } } },
      },
      select: { id: true },
    });
    await push.notifyUsers(
      admins.map(({ id }) => id),
      {
        title: "🙋 Neues Konto",
        body: `Jemand sagt: „Ich bin ${name}“. Bitte bestätigen oder ablehnen.`,
        url: "/admin/konten",
        tag: "player-request",
      },
    );
  };
  const notifyConfirmed = (userId: string, name: string) =>
    push.notifyUsers([userId], {
      title: "BiPo Open",
      body: `Dein Konto ist bestätigt, du bist jetzt ${name}.`,
      url: "/Profil",
      tag: "account-confirmed",
    });
  // Nebenbei: Niemand wartet auf die Push-Dienste
  const inBackground = (sending: Promise<void>) =>
    void sending.catch(console.error);

  return {
    getTakenPlayerIds: async () =>
      (
        await db.user.findMany({
          where: { playerId: { not: null } },
          select: { playerId: true },
        })
      ).map(({ playerId }) => playerId!),
    create: async ({
      email,
      password,
      player,
    }: Pick<
      z.infer<typeof registerSchema>,
      "email" | "password" | "player"
    >) => {
      const secretHash = await hashPassword(password);
      const { id, name } = await db.$transaction(async (tx) => {
        const { id } = await tx.user.create({
          data: {
            email,
            credentials: { create: { type: "password", secretHash } },
          },
        });
        return { id, name: await saveRequest(tx, id, player) };
      });
      inBackground(notifyAdmins(name));
      return id;
    },
    // Wer selbst Konten bestaetigen darf, muss nicht erst sich selbst fragen
    requestPlayer: async (
      userId: string,
      choice: PlayerChoice,
      canConfirm: boolean,
    ) => {
      const name = await db.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (user.playerId)
          throw new ApiError(409, "Dein Konto hat schon einen Spieler");
        return canConfirm
          ? linkPlayer(tx, userId, choice)
          : saveRequest(tx, userId, choice);
      });
      if (!canConfirm) inBackground(notifyAdmins(name));
    },

    listRequests: async () => {
      const requests = await db.playerRequest.findMany({
        include: {
          user: { select: { email: true } },
          player: {
            select: { ...playerSelect, user: { select: { id: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
      });
      return requests.map(({ userId, name, user, player, createdAt }) => ({
        userId,
        email: user.email,
        name: player?.name ?? name,
        player,
        isTaken: !!player?.user,
        createdAt,
      }));
    },
    acceptRequest: async (userId: string) => {
      const name = await db.$transaction(async (tx) => {
        const { playerId, name } = await getRequest(tx, userId);
        return linkPlayer(tx, userId, playerId ? { playerId } : { name });
      });
      inBackground(notifyConfirmed(userId, name));
    },
    // Abgelehnt heisst: Das Konto ist weg, samt allen Anmeldungen. Die Adresse ist wieder frei
    rejectRequest: (userId: string) =>
      db.$transaction(async (tx) => {
        await getRequest(tx, userId);
        await tx.user.delete({ where: { id: userId } });
        await checkSuperadminLeft(tx);
      }),
    // Falsch angetippt oder vertauscht: Der Super-Admin legt den Spieler selbst fest
    setPlayer: async (userId: string, choice: PlayerChoice) => {
      const name = await db.$transaction((tx) =>
        linkPlayer(tx, userId, choice),
      );
      inBackground(notifyConfirmed(userId, name));
    },
    resetPassword: async (userId: string) => {
      if (!(await db.user.count({ where: { id: userId } })))
        throw new ApiError(404, "Dieses Konto gibt es nicht");
      return setOneTimePassword(db, userId);
    },

    listAccounts: async () => {
      const users = await db.user.findMany({
        include: {
          roles: true,
          player: { select: playerSelect },
          playerRequest: { include: { player: { select: playerSelect } } },
        },
        orderBy: { createdAt: "desc" },
      });
      return users.map(
        ({ id, email, player, playerRequest, roles, isActive, createdAt }) => ({
          id,
          name:
            player?.name ??
            playerRequest?.player?.name ??
            playerRequest?.name ??
            null,
          email,
          player: player ?? playerRequest?.player ?? null,
          isPending: !!playerRequest,
          roles: parseRoles(roles.map(({ role }) => role)),
          isActive,
          createdAt,
        }),
      );
    },
    updateAccount: (
      id: string,
      { roles, isActive, playerId }: z.infer<typeof accountUpdateSchema>,
    ) =>
      db.$transaction(async (tx) => {
        if (!(await tx.user.count({ where: { id } })))
          throw new ApiError(404, "Dieses Konto gibt es nicht");
        await tx.user.update({ where: { id }, data: { isActive, playerId } });
        if (roles) {
          await tx.userRole.deleteMany({ where: { userId: id } });
          await tx.userRole.createMany({
            data: [...new Set(roles)].map((role) => ({ userId: id, role })),
          });
        }
        if (isActive === false)
          await tx.session.deleteMany({ where: { userId: id } });
        await checkSuperadminLeft(tx);
      }),
    removeAccount: (id: string) =>
      db.$transaction(async (tx) => {
        const { count } = await tx.user.deleteMany({ where: { id } });
        if (!count) throw new ApiError(404, "Dieses Konto gibt es nicht");
        await checkSuperadminLeft(tx);
      }),
  };
};
export type Accounts = ReturnType<typeof createAccounts>;
