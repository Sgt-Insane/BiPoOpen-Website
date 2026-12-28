import { z } from "zod";
import { playerSchema } from "../player";

// BiPo Wrapped: Jahresrueckblick, erscheint jedes Jahr am 4. Dezember um 18 Uhr
const START_MONTH = 11,
  START_DAY = 4,
  START_HOUR = 18;

// Das neueste erschienene Wrapped
export const getWrappedStart = (year: number) =>
  new Date(year, START_MONTH, START_DAY, START_HOUR).getTime();
export const getWrappedYear = (now: number) => {
  const year = new Date(now).getFullYear();
  return now >= getWrappedStart(year) ? year : year - 1;
};
// Auf der Startseite steht es bis Ende Januar
export const isWrappedSeason = (now: number) =>
  now < new Date(getWrappedYear(now) + 1, 1, 1).getTime();

// Reihenfolge = Prioritaet: zuerst die seltenen, danach gewinnt bei Gleichstand der weiter vorne
export const WRAPPED_TYPE_KEYS = [
  "legend",
  "dominator",
  "broom",
  "comeback",
  "fox",
  "sniper",
  "inseparable",
  "teamplayer",
  "marathon",
  "opportunist",
  "nightOwl",
  "unlucky",
] as const;
export type WrappedTypeKey = (typeof WRAPPED_TYPE_KEYS)[number];

const teamSchema = z.object({ name: z.string(), logoId: z.uuid().nullable() });
const seriesSchema = z.object({
  winner: teamSchema.extend({ wins: z.number() }),
  loser: teamSchema.extend({ wins: z.number() }),
});
const bracketTeamSchema = z.object({
  name: z.string(),
  score: z.number().nullable(),
  hasWon: z.boolean(),
});
const months = z.array(z.number().nullable()); // Stand am Ende jedes Monats, null = nicht in der Liste

// Alle zusammen
export const wrappedSchema = z.object({
  year: z.number(),
  numbers: z.object({
    games: z.number(),
    cups: z.number(),
    players: z.number(),
    newPlayers: z.number(),
    milesDue: z.number(),
    milesDone: z.number(),
    peakDay: z.object({ label: z.string(), games: z.number() }).nullable(),
  }),
  tournament: z
    .object({
      name: z.string(),
      slug: z.string(),
      teams: z.number(),
      games: z.number(),
      champion: z.object({ name: z.string(), players: z.array(playerSchema) }),
      final: z
        .object({ score: z.string(), minutes: z.number().nullable() })
        .nullable(),
      rounds: z.array(
        z.object({
          name: z.string(),
          matches: z.array(z.tuple([bracketTeamSchema, bracketTeamSchema])),
        }),
      ), // Finale zuletzt, Sieger oben
    })
    .nullable(),
  league: z
    .object({
      season: z.string(),
      table: z.array(
        teamSchema.extend({
          place: z.number(),
          games: z.number(),
          wins: z.number(),
          difference: z.number(),
        }),
      ),
      semis: z.array(seriesSchema),
      final: seriesSchema,
      championPlace: z.number(),
    })
    .nullable(),
  ranking: z
    .object({
      lastMonth: z.number(),
      top: z.array(
        z.object({
          player: playerSchema,
          rating: z.number(),
          rank: z.number(),
          januaryRank: z.number().nullable(),
          ranks: months,
        }),
      ),
      riser: z.object({ player: playerSchema, gain: z.number() }).nullable(),
      jump: z.object({ player: playerSchema, gain: z.number() }).nullable(),
      longestLeader: z
        .object({ player: playerSchema, weeks: z.number() })
        .nullable(),
    })
    .nullable(),
  records: z.array(
    z.object({
      key: z.enum(["games", "wins", "hits", "winStreak", "losingStreak"]),
      player: playerSchema,
      value: z.number(),
    }),
  ),
  players: z.array(
    playerSchema.extend({
      gameCount: z.number(),
      teamName: z.string().nullable(),
    }),
  ), // wer im Jahr gespielt hat, meiste Spiele zuerst
});
export type Wrapped = z.infer<typeof wrappedSchema>;

const opponentSchema = z
  .object({
    players: z.array(playerSchema),
    wins: z.number(),
    losses: z.number(),
  })
  .nullable();
export const wrappedPlayerSchema = z.object({
  player: playerSchema,
  games: z.number(),
  wins: z.number(),
  hits: z.number(),
  maxHits: z.number(),
  bestStreak: z.number(),
  days: z.number(),
  dayStreak: z.number(),
  heatmap: z.array(z.number()), // Spiele je Abend: Wochen ab Montag, -1 = ausserhalb des Jahres
  activeMonth: z.number(),
  favoriteWeekday: z.number(), // ab 0, Woche beginnt am Sonntag
  rank: z.number().nullable(),
  elo: z
    .object({
      ratings: months,
      start: z.number(),
      end: z.number(),
      januaryRank: z.number().nullable(),
    })
    .nullable(),
  biggestWin: z
    .object({ score: z.string(), players: z.array(playerSchema) })
    .nullable(),
  miles: z.object({
    open: z.number(),
    done: z.number(),
    doneAt: z.date().nullable(),
  }),
  partner: z
    .object({ player: playerSchema, games: z.number(), wins: z.number() })
    .nullable(),
  favoriteOpponent: opponentSchema,
  nemesis: opponentSchema,
  type: z
    .object({
      key: z.enum(WRAPPED_TYPE_KEYS),
      sentence: z.array(z.object({ text: z.string(), isBold: z.boolean() })),
      card: z.object({
        games: z.number(),
        elo: z.number(),
        wins: z.number(),
        hits: z.number(),
        clutch: z.number(),
        partner: z.number(),
      }), // besser als x % der anderen
    })
    .nullable(), // erst ab 10 Spielen
  achievements: z.array(
    z.object({ icon: z.string(), text: z.string(), isGold: z.boolean() }),
  ),
});
export type WrappedPlayer = z.infer<typeof wrappedPlayerSchema>;
export type WrappedCard = NonNullable<WrappedPlayer["type"]>["card"];
