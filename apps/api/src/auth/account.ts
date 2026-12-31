import type { Viewer } from "@bipo/shared";
import { verifyPassword, type Db } from "@bipo/db";
import { checkSuperadminLeft } from "../accounts/service";
import { ApiError } from "../errors";
import { savePassword } from "./password";
import { endOtherSessions } from "./sessions";

type User = NonNullable<Viewer["user"]>;

export const createAccountService = (db: Db) => {
  const checkPassword = async (userId: string, password = "") => {
    const credential = await db.userCredential.findUnique({
      where: { userId_type: { userId, type: "password" } },
    });
    if (!(await verifyPassword(password, credential?.secretHash ?? "")))
      throw new ApiError(400, "Dein bisheriges Passwort stimmt nicht");
  };
  const checkEmail = async (email: string) => {
    if (await db.user.count({ where: { email } }))
      throw new ApiError(409, "Mit dieser Adresse gibt es schon ein Konto");
  };

  return {
    checkEmail,
    changePassword: async (
      { id, hasOneTimePassword }: User,
      token: string,
      password: string,
      currentPassword?: string,
    ) => {
      // Das Einmal-Passwort wurde gerade erst eingegeben
      if (!hasOneTimePassword) await checkPassword(id, currentPassword);
      await savePassword(db, id, password);
      await endOtherSessions(db, id, token);
    },
    changeEmail: async (
      { id, email: current }: User,
      email: string,
      currentPassword: string,
    ) => {
      await checkPassword(id, currentPassword);
      if (email === current)
        throw new ApiError(400, "Das ist schon deine Adresse");
      await checkEmail(email);
      await db.user.update({ where: { id }, data: { email } });
    },
    remove: ({ id }: User) =>
      db.$transaction(async (tx) => {
        await tx.user.delete({ where: { id } });
        await checkSuperadminLeft(tx);
      }),
  };
};
