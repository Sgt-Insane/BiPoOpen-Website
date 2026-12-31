import { claimJob, type Db, type JobPayloads, type JobType } from "@bipo/db";

// Gibt einen Zeitpunkt zurueck, wenn es noch zu frueh ist und die Aufgabe dann wiederkommen soll
export type JobHandler<T extends JobType> = (
  payload: JobPayloads[T],
) => Promise<Date | undefined>;
export type JobHandlers = { [T in JobType]: JobHandler<T> };

const LEASE_MS = 2 * 60 * 1000;
const HEARTBEAT_MS = 30 * 1000;
const MAX_ATTEMPTS = 4;
const RETRY_MS = 60 * 1000;

export const createWorker = (db: Db, handlers: JobHandlers) => ({
  // false: Gerade ist nichts zu tun
  runNext: async () => {
    const job = await claimJob(db, Object.keys(handlers), LEASE_MS);
    if (!job) return false;
    // claimId: Hat die API die Aufgabe inzwischen neu eingestellt, gilt deren Stand
    const where = { id: job.id, claimId: job.claimId };
    const giveUp = (error: string) =>
      db.job.updateMany({
        where,
        data: { failedAt: new Date(), error, claimId: null },
      });
    // Hier landet auch eine Aufgabe, an der der ganze Worker abgestuerzt ist (Speicher voll)
    if (job.attempts > MAX_ATTEMPTS) {
      console.error(`Aufgegeben: ${job.key}`);
      await giveUp(job.error ?? "Der Worker ist dabei abgestuerzt");
      return true;
    }
    const heartbeat = setInterval(() => {
      db.job
        .updateMany({ where, data: { runAt: new Date(Date.now() + LEASE_MS) } })
        .catch(console.error);
    }, HEARTBEAT_MS);
    try {
      const handler = handlers[job.type as JobType] as JobHandler<JobType>;
      const next = await handler(job.payload as JobPayloads[JobType]);
      if (next)
        await db.job.updateMany({
          where,
          data: { runAt: next, claimId: null, attempts: 0 },
        });
      else await db.job.deleteMany({ where });
    } catch (error) {
      console.error(`${job.key}, Versuch ${job.attempts}:`, error);
      const message = String(error).slice(0, 2000);
      if (job.attempts >= MAX_ATTEMPTS) await giveUp(message);
      else
        await db.job.updateMany({
          where,
          data: {
            runAt: new Date(Date.now() + RETRY_MS * job.attempts),
            claimId: null,
            error: message,
          },
        });
    } finally {
      clearInterval(heartbeat);
    }
    return true;
  },
});
