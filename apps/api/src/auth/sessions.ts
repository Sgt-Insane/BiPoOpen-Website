import { createHash, randomBytes } from "node:crypto";
import {
  getPermissions,
  parseRoles,
  type Permission,
  type Viewer,
} from "@bipo/shared";
import { hashPassword, verifyPassword, type Db } from "@bipo/db";
import { ApiError } from "../errors";
import { playerSelect } from "../players/service";

export const SESSION_SECONDS = 60 * 60 * 24 * 30;

export const GUEST: Viewer = { user: null, permissions: getPermissions([]) };

// In der Datenbank steht nur der Hash: Wer sie liest, kann sich damit nicht anmelden
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const getViewer = async (
  db: Db,
  token: string | undefined,
): Promise<Viewer> => {
  if (!token) return GUEST;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          roles: true,
          player: { select: playerSelect },
          playerRequest: { include: { player: { select: playerSelect } } },
          credentials: { select: { expiresAt: true } },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive)
    return GUEST;
  const { id, email, player, playerRequest, credentials } = session.user;
  const roles = parseRoles(session.user.roles.map(({ role }) => role));
  const hasOneTimePassword = credentials.some(({ expiresAt }) => !!expiresAt);
  return {
    user: {
      id,
      name:
        player?.name ??
        playerRequest?.player?.name ??
        playerRequest?.name ??
        null,
      email,
      roles,
      player: player ?? playerRequest?.player ?? null,
      isPending: !!playerRequest,
      hasOneTimePassword,
    },
    permissions: getPermissions(hasOneTimePassword ? [] : roles),
  };
};

export const checkPermission = (viewer: Viewer, permission: Permission) => {
  if (!viewer.permissions.includes(permission))
    throw viewer.user
      ? new ApiError(403, "Dafür fehlt dir das Recht")
      : new ApiError(401, "Bitte melde dich an");
};

export const createSession = async (db: Db, userId: string) => {
  const token = randomBytes(32).toString("base64url");
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
    },
  });
  return token;
};

// Vergleich fuer unbekannte Konten: Sonst verraet die kuerzere Antwortzeit, welche es gibt
const unknownUserHash = hashPassword(randomBytes(16).toString("hex"));

export const login = async (db: Db, email: string, password: string) => {
  const user = await db.user.findFirst({
    where: { isActive: true, email },
    include: { credentials: { where: { type: "password" } } },
  });
  const isValid = await verifyPassword(
    password,
    user?.credentials[0]?.secretHash ?? (await unknownUserHash),
  );
  if (!user || !isValid)
    throw new ApiError(401, "E-Mail oder Passwort ist falsch");
  const { expiresAt } = user.credentials[0]!;
  if (expiresAt && expiresAt < new Date())
    throw new ApiError(
      401,
      "Dein Einmal-Passwort ist abgelaufen, lass dir ein neues geben",
    );
  return createSession(db, user.id);
};

export const logout = (db: Db, token: string) =>
  db.session.deleteMany({ where: { tokenHash: hashToken(token) } });

// Nach einem neuen Passwort: Wer das alte kannte, ist ueberall abgemeldet
export const endOtherSessions = (db: Db, userId: string, token: string) =>
  db.session.deleteMany({
    where: { userId, tokenHash: { not: hashToken(token) } },
  });
