import { createHash, randomBytes } from "node:crypto";
import { getPermissions, type Viewer } from "@bipo/shared";
import { hashPassword, verifyPassword, type Db } from "@bipo/db";
import { ApiError } from "../errors";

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
    include: { user: { include: { roles: true } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive)
    return GUEST;
  return {
    user: { id: session.user.id, name: session.user.name },
    permissions: getPermissions(session.user.roles.map(({ role }) => role)),
  };
};

// Vergleich fuer unbekannte Namen: Sonst verraet die kuerzere Antwortzeit, welche Konten es gibt
const unknownUserHash = hashPassword(randomBytes(16).toString("hex"));

export const login = async (db: Db, name: string, password: string) => {
  const user = await db.user.findFirst({
    where: { name, isActive: true },
    include: { credentials: { where: { type: "password" } } },
  });
  const isValid = await verifyPassword(
    password,
    user?.credentials[0]?.secretHash ?? (await unknownUserHash),
  );
  if (!user || !isValid)
    throw new ApiError(401, "Name oder Passwort ist falsch");

  const token = randomBytes(32).toString("base64url");
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
    },
  });
  return token;
};

export const logout = (db: Db, token: string) =>
  db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
