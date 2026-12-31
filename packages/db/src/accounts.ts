import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Db } from "./index";

// Eigene Parameter stehen im Hash, damit aeltere Passwoerter gueltig bleiben, wenn sie spaeter erhoeht werden
const COST = 2 ** 15;
const BLOCK_SIZE = 8;
const PARALLEL = 3;
const KEY_LENGTH = 32;

const derive = (
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LENGTH,
      { N, r, p, maxmem: 256 * N * r },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST, BLOCK_SIZE, PARALLEL);
  return [
    "scrypt",
    COST,
    BLOCK_SIZE,
    PARALLEL,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
};

export const verifyPassword = async (password: string, hash: string) => {
  const [type, N, r, p, salt, key] = hash.split("$");
  if (type !== "scrypt" || !salt || !key) return false;
  return timingSafeEqual(
    await derive(
      password,
      Buffer.from(salt, "base64"),
      Number(N),
      Number(r),
      Number(p),
    ),
    Buffer.from(key, "base64"),
  );
};

export const createAdmin = async (db: Db, email: string, password: string) =>
  db.user.create({
    data: {
      email,
      credentials: {
        create: { type: "password", secretHash: await hashPassword(password) },
      },
      roles: { create: { role: "superadmin" } },
    },
  });
