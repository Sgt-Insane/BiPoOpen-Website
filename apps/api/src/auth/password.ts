import { randomInt } from "node:crypto";
import { ONE_TIME_PASSWORD_DAYS } from "@bipo/shared";
import { hashPassword, type Db } from "@bipo/db";
import { MINUTE } from "../limit";

export const savePassword = async (
  db: Db,
  userId: string,
  password: string,
  expiresAt: Date | null = null,
) => {
  const secret = { secretHash: await hashPassword(password), expiresAt };
  await db.userCredential.upsert({
    where: { userId_type: { userId, type: "password" } },
    create: { userId, type: "password", ...secret },
    update: secret,
  });
};

// Ohne Zeichen, die man beim Abtippen verwechselt
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const createOneTimePassword = () =>
  Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(
      "",
    ),
  ).join("-");

// Ersetzt "Passwort vergessen": Ein Super-Admin gibt es selbst weiter, die Person ist bis dahin ueberall abgemeldet
export const setOneTimePassword = async (db: Db, userId: string) => {
  const password = createOneTimePassword();
  await savePassword(
    db,
    userId,
    password,
    new Date(Date.now() + ONE_TIME_PASSWORD_DAYS * 24 * 60 * MINUTE),
  );
  await db.session.deleteMany({ where: { userId } });
  return password;
};
