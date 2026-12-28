import { randomInt } from "node:crypto";
import type { Prisma } from "@bipo/db";

// Freie PIN: weder eine Lobby noch ein laufendes Spiel nutzt sie
export const getFreePin = async (tx: Prisma.TransactionClient) => {
  for (;;) {
    const code = String(randomInt(1000, 10_000));
    const where = { where: { code } };
    if (!(await tx.liveGame.count(where)) && !(await tx.lobby.count(where)))
      return code;
  }
};
