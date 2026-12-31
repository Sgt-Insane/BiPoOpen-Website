import { healthSchema } from "@bipo/shared";
import type { Db } from "@bipo/db";
import { node } from "@elysiajs/node";
import { Elysia } from "elysia";
import { accountRoutes } from "./accounts/routes";
import { createAccounts } from "./accounts/service";
import { authRoutes } from "./auth/routes";
import { competitionRoutes } from "./competitions/routes";
import { ApiError } from "./errors";
import { gameRoutes } from "./games/routes";
import { createLivePush } from "./live/push";
import { liveRoutes } from "./live/routes";
import { createLive } from "./live/service";
import { lobbyRoutes } from "./lobbies/routes";
import { mediaRoutes } from "./media/routes";
import { createMedia } from "./media/store";
import { mileRoutes } from "./miles/routes";
import { placeRoutes } from "./places/routes";
import { playerRoutes } from "./players/routes";
import { createPush, type PushConfig, type SendPush } from "./push/service";
import { pushRoutes } from "./push/routes";
import { registrationRoutes } from "./registrations/routes";
import { shotRoutes } from "./shots/routes";
import { snapshotRoutes } from "./snapshot/routes";
import { statsRoutes } from "./stats/routes";
import { createStats, type Stats } from "./stats/store";
import { videoRoutes } from "./videos/routes";
import { videoUploadRoutes } from "./videos/upload";

type Options = {
  db: Db;
  mediaFolder: string;
  stats?: Stats;
  vapid?: PushConfig;
  sendPush?: SendPush;
};
export const createApp = ({
  db,
  mediaFolder,
  stats = createStats(db),
  vapid,
  sendPush,
}: Options) => {
  const push = createPush(db, vapid, sendPush);
  const media = createMedia(db, mediaFolder);
  const live = createLive(db);
  const accounts = createAccounts(db, push);
  return (
    new Elysia({ adapter: node(), prefix: "/api" })
      // Jeder Fehler hat dieselbe Form: { message }
      .onError(({ error, code, status }) => {
        if (error instanceof ApiError)
          return status(error.status, { message: error.message });
        if (code === "NOT_FOUND")
          return status(404, { message: "Diese Adresse gibt es nicht" });
        if (code === "PARSE")
          return status(400, { message: "Die Anfrage ist kein gültiges JSON" });
        if (code === "VALIDATION" && error.type !== "response") {
          const [issue] = error.all;
          return status(422, {
            message: issue
              ? `${issue.path}: ${issue.message}`
              : "Ungültige Eingabe",
          });
        }
        console.error(error);
        return status(500, { message: "Da ist etwas schiefgelaufen" });
      })
      .get(
        "/health",
        async () => {
          await db.$queryRaw`SELECT 1`;
          return { status: "ok" as const, time: Date.now() };
        },
        { response: healthSchema },
      )
      .use(authRoutes(db, stats, accounts))
      .use(accountRoutes(db, stats, accounts))
      .use(playerRoutes(db, stats, media))
      .use(statsRoutes(stats))
      .use(competitionRoutes(db, stats, media))
      .use(gameRoutes(db, stats, push))
      .use(liveRoutes(db, live, createLivePush(db, push)))
      .use(lobbyRoutes(db, stats, live))
      .use(mileRoutes(db, stats))
      .use(placeRoutes(db, stats))
      .use(pushRoutes(db, push))
      .use(registrationRoutes(db, stats, media))
      .use(shotRoutes(db, stats))
      .use(snapshotRoutes(db))
      .use(mediaRoutes(db, stats, media))
      .use(videoRoutes(db, stats, mediaFolder))
      .use(videoUploadRoutes(db, mediaFolder))
  );
};

// Typ der API fuer die Frontends (packages/ui/app/composables/useApi.ts)
export type App = ReturnType<typeof createApp>;
