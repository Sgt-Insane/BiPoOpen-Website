import { getLivePath, type LiveGame } from "@bipo/shared";
import { Prisma, type Db } from "@bipo/db";
import { describeGame, getPlayerIds, getSideTitle } from "../push/gameMessage";
import type { Push } from "../push/service";

// "Spiel ist live" kommt mit dem ersten Wurf (angelegt und abgebrochen wird oft), "Livestream", sobald ein Handy sendet

// Kommt die Nachricht erst spaeter an, ist das Spiel meist vorbei
const TTL_SECONDS = 15 * 60;
const KINDS = {
  liveGames: {
    column: Prisma.sql`live_pushed_at`,
    icon: "🔴",
    status: "Spiel läuft",
    action: "Live verfolgen",
  },
  livestreams: {
    column: Prisma.sql`stream_pushed_at`,
    icon: "🎥",
    status: "Livestream läuft",
    action: "Jetzt zuschauen",
  },
};

export const createLivePush =
  (db: Db, push: Push) =>
  async (
    category: keyof typeof KINDS,
    { id, game }: Pick<LiveGame, "id" | "game">,
    senderEndpoint?: string,
  ) => {
    const { column, icon, status, action } = KINDS[category];
    // Erst vermerken, dann senden: Tragen zwei Handys gleichzeitig ein, verschickt nur eines
    const count =
      await db.$executeRaw`UPDATE live_games SET ${column} = now() WHERE id = ${id}::uuid AND ${column} IS NULL`;
    if (!count) return;
    const { kind, place } = await describeGame(db, game);
    const url = getLivePath(id);
    await push.notifyGame(
      {
        category,
        ttlSeconds: TTL_SECONDS,
        playerIds: getPlayerIds(game),
        message: {
          title: `${icon} ${game.sides.map(getSideTitle).join(" gegen ")}`,
          // Der Ort in eigener Zeile, sonst schneidet Android ihn ab
          body: `${status} · ${kind}${place ? `\n📍 ${place}` : ""}`,
          url,
          actions: [{ action: "live", title: action, url }],
          // Der Livestream ersetzt "Spiel läuft", statt sich zu stapeln
          tag: `live-${id}`,
        },
      },
      senderEndpoint,
    );
  };
export type LivePush = ReturnType<typeof createLivePush>;
