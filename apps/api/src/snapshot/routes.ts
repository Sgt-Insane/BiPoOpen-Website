import { readSnapshot, type Db } from "@bipo/db";
import { Elysia } from "elysia";
import { createLimit, getAddress, MINUTE } from "../limit";

// Der ganze Spielstand auf einmal, damit fuellen sich staging und local (tasks/sync.ts)
export const snapshotRoutes = (db: Db) => {
  const limit = createLimit("Zu viele Abzüge auf einmal", [
    { max: 10, windowMs: 10 * MINUTE },
  ]);
  return new Elysia().get("/snapshot", async ({ headers }) => {
    limit.take(getAddress(headers));
    return Response.json(await readSnapshot(db), {
      headers: { "cache-control": "no-store" },
    });
  });
};
