import { z } from "zod";
import { competitionTypeSchema } from "../competition";
import { locationSchema } from "../location";
import { playerSchema } from "../player";
import { RECORD_KEYS } from "./records";

// Eingaben und Antworten der API zu Statistik, Tabellen und Elo. Filter sind optional, Vorgaben setzt die API:
// Mit .default() wuerde der typisierte Client jeden Filter verlangen.

const tally = { games: z.number(), wins: z.number(), losses: z.number() }; // Rest: Unentschieden

const eloPointSchema = z.object({
  gameId: z.uuid(),
  time: z.number(),
  rating: z.number(),
  delta: z.number(),
  won: z.boolean(),
});

// Spielersuche: Rating und gewertete Spiele reichen auch fuer die Elo-Vorschau beim Eintragen
export const playerListSchema = z.array(
  playerSchema.extend({
    gameCount: z.number(),
    elo: z.object({ rating: z.number(), games: z.number() }).nullable(), // null = noch kein gewertetes Spiel
  }),
);

export const rankingQuerySchema = z.object({
  mode: z.enum(["players", "teams"]).optional(),
});

const rankingEntrySchema = z.object({
  players: z.array(playerSchema),
  rank: z.number().nullable(),
  trend: z.number().nullable(),
  rating: z.number(),
  ratingChange: z.number(),
  peak: z.number(),
  games: z.number(),
  wins: z.number(),
  lastPlayedAt: z.number(),
  favoritePartner: playerSchema.nullable(),
  recent: z.array(eloPointSchema),
});
export const rankingSchema = z.object({
  active: z.array(rankingEntrySchema),
  inactive: z.array(rankingEntrySchema),
});
export type Ranking = z.infer<typeof rankingSchema>;

export const standingsSchema = z.object({
  tables: z.array(
    z.object({
      stageId: z.uuid(),
      rows: z.array(
        z.object({
          teamId: z.uuid(),
          place: z.number(),
          ...tally,
          hits: z.number(),
          hitsAgainst: z.number(),
          withdrawn: z.boolean(),
        }),
      ),
    }),
  ),
  matchups: z.array(
    z.object({
      matchupId: z.uuid(),
      wins: z.tuple([z.number(), z.number()]),
      winnerTeamId: z.uuid().nullable(),
    }),
  ),
  ranking: z.array(z.uuid()), // Teams, Sieger zuerst. Leer, solange das Finale nicht entschieden ist
});

export const playerStatsQuerySchema = z.object({
  period: z.enum(["1m", "3m", "6m", "1y", "all"]).optional(),
  format: z.enum(["1v1", "2v2", "all"]).optional(),
});

// Ein Wurf auf der Trefferkarte. Stellen aus Sicht des Werfers, in Becherdurchmessern ab Becher 1
const throwPointSchema = z.object({ x: z.number(), y: z.number() });
export const throwSpotSchema = z.object({
  game: z.number(), // 0 = neuestes Spiel
  result: z.enum(["hit", "miss", "airball"]),
  kind: z.enum(["direct", "bouncer", "edge"]),
  standing: z.number().nullable(), // Becher vor dem Wurf, null = alter Verlauf ohne Re-Racks
  cup: z.number().optional(), // Treffer: der getroffene Becher (0-9), ohne die zusaetzlichen von Bouncer und Bombe
  spot: throwPointSchema.optional(), // erste Beruehrung: Landestelle des Fehlwurfs oder Aufprall des Bouncers
  aim: throwPointSchema.optional(), // Fehlwurf: Mitte der Becher, die standen
  side: z.enum(["links", "rechts"]).optional(), // Airball
});
export type ThrowSpot = z.infer<typeof throwSpotSchema>;

export const playerProfileSchema = z.object({
  player: playerSchema,
  // Kopfbereich: immer ueber alle Spiele
  gameCount: z.number(),
  firstGameAt: z.number().nullable(),
  elo: z
    .object({
      rank: z.number().nullable(), // null = nicht in der Liste
      isInactive: z.boolean(), // genug Spiele, aber laenger nicht gespielt
      rating: z.number(),
      peak: z.number(),
      games: z.number(),
      history: z.array(eloPointSchema), // aeltestes zuerst
    })
    .nullable(),
  days: z.array(
    z.object({ date: z.number(), games: z.number(), wins: z.number() }),
  ), // Mitternacht UTC, nur Tage mit Spielen
  competitions: z.array(
    z.object({
      // Liga, Pokal und Turniere, neueste zuerst
      competition: z.object({
        id: z.uuid(),
        type: competitionTypeSchema,
        name: z.string(),
        slug: z.string(),
        season: z.string().nullable(),
        division: z.number().nullable(),
      }),
      team: z.object({
        id: z.uuid(),
        name: z.string(),
        logoId: z.uuid().nullable(),
      }),
      place: z.number().nullable(), // null = steht noch nicht fest
      isFinished: z.boolean(), // Finale entschieden
      withdrawn: z.boolean(),
    }),
  ),
  // Alle Spiele mit dem Knecht
  throws: z
    .object({
      games: z.number(),
      wins: z.number(),
      points: z.number(),
      throws: z.number(),
      hits: z.number(),
      airballs: z.number(),
      offTables: z.number(),
      bouncers: z.number(),
      bombs: z.number(),
      ballsBacks: z.number(),
      onFires: z.number(),
      trickshotHits: z.number(),
      lastCups: z.number(),
      deathcups: z.number(),
      ownCups: z.number(),
      bestStreak: z.number(),
    })
    .nullable(),
  throwMap: z.array(throwSpotSchema), // Wuerfe fuer die Trefferkarte
  // Kennzahlen im gewaehlten Zeitraum
  stats: z.object({
    ...tally,
    hits: z.number(),
    gamesWithHits: z.number(), // Spiele, in denen die Treffer erfasst wurden, fuer den Schnitt
    currentWinStreak: z.number(),
    bestWinStreak: z.number(),
    longestLosingStreak: z.number(),
    recentForm: z.array(z.enum(["W", "L", "D"])),
    categories: z.array(
      z.object({
        category: z.enum([
          "open-1v1",
          "open-2v2",
          "open-other",
          "league",
          "cup",
          "tournament",
        ]),
        ...tally,
        hits: z.number(),
        gamesWithHits: z.number(),
      }),
    ),
    opponents: z.array(z.object({ players: z.array(playerSchema), ...tally })),
    partners: z.array(z.object({ player: playerSchema, ...tally })),
    timeOfDay: z.array(z.object({ fromHour: z.number(), ...tally })),
    fastestWinMinutes: z.number().nullable(),
  }),
});
export type PlayerProfile = z.infer<typeof playerProfileSchema>;

// Bilanz des ersten Spielers
export const playerDuelSchema = z.object({
  against: z.object(tally),
  together: z.object(tally),
});

// Andere Spieler mit demselben Abzeichen oder Titel, mit Namen nur bei wenigen
const others = { otherCount: z.number(), otherNames: z.array(z.string()) };

export const playerAchievementsSchema = z.object({
  records: z.array(
    z.object({
      key: z.enum(RECORD_KEYS),
      own: z.number(),
      count: z.number(), // Spiele oder Wuerfe hinter einer Quote
      best: z.number(),
      total: z.number().nullable(), // so viele gibt es ueberhaupt, z.B. Orte
      holders: z.array(playerSchema),
      isHolder: z.boolean(),
      rank: z.number().nullable(), // null = noch nicht gewertet
    }),
  ),
  titles: z.array(
    z.object({
      // neueste zuerst
      type: z.enum(["open", "league", "allstar"]),
      season: z.string(), // "2026", in der Liga "2025-26"
      division: z.number().nullable(), // nur wenn die Saison mehrere Ligen hat
      wonAt: z.number().nullable(),
      ...others,
    }),
  ),
  badges: z.array(
    z.object({
      id: z.string(),
      isUnlocked: z.boolean(),
      value: z.number().nullable(),
      reachedAt: z.number().nullable(),
      ...others,
    }),
  ),
  formations: z.array(z.object({ name: z.string(), count: z.number() })), // nur geschaffte
});
export type PlayerAchievements = z.infer<typeof playerAchievementsSchema>;

// Durch ein Spiel neu dazugekommen
const title = playerAchievementsSchema.shape.titles.element;
export const newAchievementSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("title"),
    player: playerSchema,
    ...title.pick({ type: true, season: true, division: true }).shape,
  }),
  z.object({
    kind: z.literal("record"),
    player: playerSchema,
    key: z.enum(RECORD_KEYS),
    value: z.number(),
    total: z.number().nullable(),
  }),
  z.object({ kind: z.literal("badge"), player: playerSchema, id: z.string() }),
]);
export type NewAchievement = z.infer<typeof newAchievementSchema>;

// ─── Orte ───

export const placeSchema = locationSchema.extend({
  isFixed: z.boolean(), // bekannter Ort: Spiele im Umkreis bekommen seinen Namen
  radius: z.number().nullable(),
  games: z.number(),
  gamesToday: z.number(),
});
export type Place = z.infer<typeof placeSchema>;

export const placeDetailSchema = z.object({
  playerCount: z.number(),
  hits: z.number(),
  minGames: z.number(), // so viele Spiele braucht es am Ort fuer die Bestenliste
  best: z.array(
    z.object({
      player: playerSchema,
      rank: z.number(),
      games: z.number(),
      wins: z.number(),
    }),
  ),
});
export type PlaceDetail = z.infer<typeof placeDetailSchema>;

// Orte eines Spielers, meistgespielte zuerst
export const playerPlacesSchema = z.array(
  z.object({
    place: placeSchema,
    games: z.number(),
    wins: z.number(),
    losses: z.number(),
    isBest: z.boolean(),
  }),
);
export type PlayerPlaces = z.infer<typeof playerPlacesSchema>;

// Startseite: das Wichtigste aus Liga, Cup, offenen Spielen und dem letzten Turnier
const teamRefSchema = z.object({
  name: z.string(),
  logoId: z.uuid().nullable(),
});
export const highlightsSchema = z.object({
  leagues: z.array(
    z.object({
      // laufende Saison, nur Ligen mit Spielen
      season: z.string(),
      division: z.number(),
      winnerName: z.string().nullable(),
      top: z.array(
        teamRefSchema.extend({
          place: z.number(),
          wins: z.number(),
          losses: z.number(),
          difference: z.number(),
        }),
      ),
    }),
  ),
  cup: z
    .object({
      season: z.string(),
      round: z.string(), // zuletzt ausgeloste Runde
      bestOf: z.number(),
      decided: z.number(),
      total: z.number(),
      winnerName: z.string().nullable(),
      lastGame: z
        .object({
          names: z.tuple([z.string(), z.string()]),
          scores: z.tuple([z.number(), z.number()]),
        })
        .nullable(),
    })
    .nullable(),
  month: z
    .object({
      // offene Spiele in diesem Monat, sonst im letzten
      month: z.number(), // 0-11
      isCurrent: z.boolean(),
      games: z.number(),
      top: z.array(
        z.object({ player: playerSchema, games: z.number(), wins: z.number() }),
      ),
    })
    .nullable(),
  next: z
    .object({
      name: z.string(),
      slug: z.string(),
      startsAt: z.date(),
      isRegistrationOpen: z.boolean(),
    })
    .nullable(), // naechstes Turnier, bis es beginnt
  registrations: z.array(
    z.object({
      name: z.string(),
      slug: z.string(),
      startsAt: z.date().nullable(),
      place: z.string().nullable(),
    }),
  ), // Turniere mit offener Anmeldung
  tournament: z
    .object({
      name: z.string(),
      slug: z.string(),
      podium: z.array(
        z.object({ name: z.string(), players: z.array(z.string()) }),
      ),
    })
    .nullable(),
  miles: z
    .object({
      // nackte Meilen
      open: z.number(),
      done: z.number(),
      top: z.object({ player: playerSchema, count: z.number() }).nullable(),
      lastRun: z
        .object({ player: playerSchema, completedAt: z.date() })
        .nullable(),
    })
    .nullable(),
});
export type Highlights = z.infer<typeof highlightsSchema>;
