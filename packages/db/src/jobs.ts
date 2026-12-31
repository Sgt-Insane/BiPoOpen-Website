import type { Db, Job } from "./index";

// Warteschlange fuer alles, was laenger dauert und nicht in eine Anfrage gehoert. Die API legt Aufgaben hinein, der
// Worker (apps/worker) arbeitet sie nacheinander ab. Neue Art: hier eintragen, im Worker eine Funktion dazu
export type JobPayloads = {
  // isFinished: Das Kamera-Handy hat alles hochgeladen
  highlights: { gameId: string; isFinished: boolean };
};
export type JobType = keyof JobPayloads;

// Eine Aufgabe mit demselben key ersetzt die wartende. Laeuft sie gerade, kommt sie danach noch einmal dran
export const enqueueJob = async <T extends JobType>(
  db: Pick<Db, "job">,
  type: T,
  {
    key,
    payload,
    runAt = new Date(),
  }: { key: string; payload: JobPayloads[T]; runAt?: Date },
) => {
  const data = {
    type,
    payload,
    runAt,
    claimId: null,
    attempts: 0,
    error: null,
    failedAt: null,
  };
  await db.job.upsert({
    where: { key },
    create: { key, ...data },
    update: data,
  });
};

// Holt die naechste faellige Aufgabe. leaseMs: Meldet sich der Worker so lange nicht, bekommt sie der naechste
export const claimJob = async (
  db: Db,
  types: string[],
  leaseMs: number,
): Promise<Job | null> => {
  const claimId = crypto.randomUUID();
  const claimed = await db.$executeRaw`
    UPDATE jobs SET claim_id = ${claimId}::uuid, attempts = attempts + 1,
      run_at = now() + ${leaseMs} * interval '1 millisecond'
    WHERE id = (
      SELECT id FROM jobs
      WHERE failed_at IS NULL AND run_at <= now() AND type = ANY(${types})
      ORDER BY run_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )`;
  return claimed ? db.job.findFirst({ where: { claimId } }) : null;
};
