import type { Db } from "@bipo/db";
import { setOneTimePassword } from "../auth/password";

export const printOneTimePassword = async (db: Db, login = "") => {
  const user = await db.user.findUnique({
    where: { email: login.toLowerCase() },
  });
  if (!user) {
    console.error(`Kein Konto mit der E-Mail "${login}"`);
    process.exitCode = 1;
    return;
  }
  console.log(`Einmal-Passwort: ${await setOneTimePassword(db, user.id)}`);
};
