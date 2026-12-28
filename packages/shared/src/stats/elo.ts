import { getWinner, type Pair, type StatGame } from "./statGame";

// ─── Formel ───

export const ELO_START = 1000;
export const ELO_K = 20;
// Neulinge: K startet hier und sinkt bis zum ELO_MIN_GAMES. Spiel auf ELO_K, damit neue Spieler schnell bei ihrer Staerke landen
export const ELO_K_NEWCOMER = 40;
export const ELO_SCALE = 400;
// Erst ab so vielen Spielen erscheint man in der Liste, gerechnet wird ab dem ersten Spiel
export const ELO_MIN_GAMES = 20;
// Aktiv = letztes Spiel hoechstens so lange her. Wer pausiert, behaelt sein Rating (kein Punkteverfall)
export const ELO_ACTIVE_MONTHS = 6;
// Trendpfeile und Rating-Veraenderung: Vergleich mit dem Stand vor so vielen Tagen
export const ELO_TREND_DAYS = 30;
// Doppel: so stark werden die Punkte einer Seite nach Treffern verteilt (7:3 Treffer = 1,2 / 0,8)
const ELO_HIT_WEIGHT = 0.5;

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_MS = ((ELO_ACTIVE_MONTHS * 365) / 12) * DAY_MS;

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);
const average = (values: number[]) => sum(values) / values.length;

const getExpectedScore = (own: number, opponent: number) =>
  1 / (1 + 10 ** ((opponent - own) / ELO_SCALE));

// K nach der Zahl der bisherigen Spiele
const getPlayerK = (games: number) =>
  games >= ELO_MIN_GAMES
    ? ELO_K
    : ELO_K_NEWCOMER - ((ELO_K_NEWCOMER - ELO_K) * games) / ELO_MIN_GAMES;

// Becher-Differenz, auf 10 Becher umgerechnet (Verlaengerung 13:12 ist knapper als 10:9). Faktor = (5 + Differenz) / 7,5:
// 10:9 = 0,8 · 10:7 ≈ 1,07 · 10:5 ≈ 1,33 · 10:0 = 2. Ueber alle Spiele gemittelt ≈ 1, insgesamt gibt es also nicht mehr Punkte.
export const getEloMarginFactor = (winnerScore: number, loserScore: number) =>
  (5 + (10 * (winnerScore - loserScore)) / winnerScore) / 7.5;

// Gegenstueck zur Becher-Differenz: Kantersiege des Favoriten zaehlen etwas weniger, die des Aussenseiters etwas mehr
// (200 Vorsprung = 0,92, 200 Rueckstand = 1,1). Sonst rutschen Starke allein durch hohe Siege gegen Schwaechere nach oben.
const getFavoriteFactor = (ratingLead: number) =>
  2.2 / (ratingLead / 1000 + 2.2);

// Doppel: Punkte einer Seite nach Treffern verteilen, zusammen bleibt es gleich. Wer mehr trifft, bekommt beim Sieg mehr
// und verliert bei der Niederlage weniger. Ohne erfasste Treffer bekommen alle dasselbe.
const getHitFactors = (
  hits: number[] | undefined,
  players: number,
  won: boolean,
) => {
  const total = sum(hits ?? []);
  if (!hits || players < 2 || total <= 0) return Array<number>(players).fill(1);
  return hits.map((hit) =>
    Math.max(
      0,
      1 + (won ? 1 : -1) * ELO_HIT_WEIGHT * ((players * hit) / total - 1),
    ),
  );
};

// Spieler vor dem Spiel: Rating und Zahl der bisherigen Spiele
export type EloState = { rating: number; games: number };

// scores fehlt, wenn nur der Sieger bekannt ist (dann ohne Becher-Differenz).
// hits = Treffer je Seite in der Reihenfolge der Spieler, fehlt, wenn sie nicht erfasst wurden.
export type EloResult = {
  winner: 0 | 1;
  scores?: Pair<number>;
  hits?: Pair<number[]>;
};

// Elo-Wechsel je Spieler, auch fuer die Vorschau beim Eintragen. Team-Rating = Durchschnitt der Spieler.
// Partner teilen sich das durchschnittliche K, sonst verliert ein Neuling trotz mehr Treffern mehr als sein Partner.
// Der Gewinner bekommt, was der Verlierer abgibt. Abweichen koennen nur Neulinge (hoeheres K) und Doppel (Treffer-Verteilung).
export const getEloDeltas = (
  sides: Pair<EloState[]>,
  { winner, scores, hits }: EloResult,
): Pair<number[]> => {
  const loser = winner === 0 ? 1 : 0;
  const ratings = sides.map((players) =>
    average(players.map((player) => player.rating)),
  ) as Pair<number>;
  const resultFactor = scores
    ? getEloMarginFactor(scores[winner], scores[loser]) *
      getFavoriteFactor(ratings[winner] - ratings[loser])
    : 1;
  const points =
    (1 - getExpectedScore(ratings[winner], ratings[loser])) * resultFactor;

  return sides.map((players, side) => {
    const won = side === winner;
    const sideK = average(players.map((player) => getPlayerK(player.games)));
    return getHitFactors(hits?.[side], players.length, won).map((hitFactor) => {
      const delta = Math.round(sideK * points * hitFactor);
      return won ? delta : -delta;
    });
  }) as Pair<number[]>;
};

// Fuer die Erklaerung der Weltrangliste, damit Anzeige und Berechnung dieselben Werte nutzen (Einzel, beide schon in der Liste).
// Zeilen: eigener Rating-Unterschied zum Gegner, Spalten: Ergebnis des Siegs.
export const ELO_EXAMPLE_RESULTS: Pair<number>[] = [
  [10, 9],
  [10, 5],
  [10, 0],
];
export const ELO_EXAMPLE_ROWS = [300, 200, 100, 0, -100, -200, -300].map(
  (difference) => ({
    difference,
    points: ELO_EXAMPLE_RESULTS.map(
      (scores) =>
        getEloDeltas(
          [
            [{ rating: ELO_START + difference, games: ELO_MIN_GAMES }],
            [{ rating: ELO_START, games: ELO_MIN_GAMES }],
          ],
          { winner: 0, scores },
        )[0][0]!,
    ),
  }),
);
// Doppel: Treffer im Team und der jeweilige Anteil an den Punkten
export const ELO_EXAMPLE_HITS = {
  hits: [7, 3],
  factors: getHitFactors([7, 3], 2, true),
};

// ─── Verlauf ───

export type EloMode = "players" | "teams";

// Stand nach einem Spiel
export type EloPoint = {
  gameId: string;
  time: number;
  rating: number;
  delta: number;
  won: boolean;
};

export type EloEntry = {
  key: string;
  playerIds: string[]; // einer, bei festen Teams zwei
  points: EloPoint[]; // aeltestes zuerst, nie leer
  partners: Map<string, number>; // gemeinsame Spiele je Partner
};

type RatedSide = { playerId: string; hits: number }[];

// Unentschieden und Spiele ohne Spieler auf einer Seite zaehlen nicht, doppelt eingetragene Spieler werden zusammengefasst
const getRatedSides = (game: StatGame): Pair<RatedSide> | null => {
  if (!game.isRanked || getWinner(game) === null) return null;
  const sides = game.sides.map(({ players }) => {
    const hits = new Map<string, number>();
    for (const player of players)
      if (player.id)
        hits.set(player.id, (hits.get(player.id) ?? 0) + player.hits);
    return [...hits].map(([playerId, count]) => ({ playerId, hits: count }));
  }) as Pair<RatedSide>;
  if (sides.some((side) => !side.length)) return null;
  if (
    sides[0].some(({ playerId }) =>
      sides[1].some((other) => other.playerId === playerId),
    )
  )
    return null;
  return sides;
};

// Rechnet alle Spiele einmal der Reihe nach durch. Rangliste, Verlauf und Elo je Spiel lesen nur noch daraus.
export const computeElo = (
  games: StatGame[],
  mode: EloMode,
): Map<string, EloEntry> => {
  const entries = new Map<string, EloEntry>();
  const getEntry = (playerIds: string[]) => {
    const key = playerIds.join("|");
    let entry = entries.get(key);
    if (!entry)
      entries.set(
        key,
        (entry = { key, playerIds, points: [], partners: new Map() }),
      );
    return entry;
  };

  for (const game of games) {
    const sides = getRatedSides(game);
    // Teams: nur Doppel, ein Eintrag je Spielerpaar
    if (!sides || (mode === "teams" && sides.some((side) => side.length !== 2)))
      continue;

    const sideEntries = sides.map((side) =>
      mode === "teams"
        ? [getEntry(side.map(({ playerId }) => playerId).sort())]
        : side.map(({ playerId }) => getEntry([playerId])),
    ) as Pair<EloEntry[]>;
    const winner = getWinner(game)!;
    const deltas = getEloDeltas(
      sideEntries.map((list) =>
        list.map(({ points }) => ({
          rating: points.at(-1)?.rating ?? ELO_START,
          games: points.length,
        })),
      ) as Pair<EloState[]>,
      {
        winner,
        scores: game.hasScores
          ? [game.sides[0].score, game.sides[1].score]
          : undefined,
        hits:
          mode === "players" && game.hasPlayerHits
            ? (sides.map((side) => side.map(({ hits }) => hits)) as Pair<
                number[]
              >)
            : undefined,
      },
    );

    sideEntries.forEach((list, side) =>
      list.forEach((entry, index) => {
        const delta = deltas[side]![index]!;
        entry.points.push({
          gameId: game.id,
          time: game.time,
          rating: (entry.points.at(-1)?.rating ?? ELO_START) + delta,
          delta,
          won: side === winner,
        });
        if (mode === "players")
          for (const { playerId } of sides[side]!)
            if (playerId !== entry.key)
              entry.partners.set(
                playerId,
                (entry.partners.get(playerId) ?? 0) + 1,
              );
      }),
    );
  }
  return entries;
};

// ─── Rangliste ───

export type EloRankingEntry = {
  playerIds: string[];
  rank: number | null; // null = inaktiv
  trend: number | null; // Platzveraenderung, null = damals noch nicht in der Liste
  rating: number;
  ratingChange: number;
  peak: number;
  games: number;
  wins: number;
  lastPlayedAt: number;
  favoritePartnerId: string | null;
  recent: EloPoint[]; // neuestes zuerst
};

const RECENT_GAMES = 4;

export const getEloPeak = ({ points }: EloEntry) =>
  Math.max(ELO_START, ...points.map((point) => point.rating));

// Stand zu einem Zeitpunkt, null = damals noch kein Spiel
export const getEloStateAt = ({ points }: EloEntry, time: number) => {
  const count = points.filter((point) => point.time <= time).length;
  return count
    ? {
        rating: points[count - 1]!.rating,
        games: count,
        lastTime: points[count - 1]!.time,
      }
    : null;
};

const isActive = (lastTime: number, now: number) => now - lastTime <= ACTIVE_MS;

// Gleiches Rating = gleicher Platz (1, 2, 2, 4)
const getRanks = (keys: string[], ratings: Map<string, number>) => {
  const ranks = new Map<string, number>();
  keys.forEach((key, index) => {
    const previous = keys[index - 1];
    ranks.set(
      key,
      previous !== undefined && ratings.get(previous) === ratings.get(key)
        ? ranks.get(previous)!
        : index + 1,
    );
  });
  return ranks;
};

// Plaetze zu einem Zeitpunkt, bester zuerst
export const getEloRanks = (entries: EloEntry[], now: number) => {
  const states = entries
    .flatMap((entry) => {
      const state = getEloStateAt(entry, now);
      return state &&
        state.games >= ELO_MIN_GAMES &&
        isActive(state.lastTime, now)
        ? [{ key: entry.key, rating: state.rating }]
        : [];
    })
    .sort((a, b) => b.rating - a.rating);
  return getRanks(
    states.map(({ key }) => key),
    new Map(states.map(({ key, rating }) => [key, rating])),
  );
};

// getName: Bei gleichem Rating entscheidet der Name ueber die Reihenfolge
export const getEloRanking = (
  elo: Map<string, EloEntry>,
  now: number,
  getName: (playerIds: string[]) => string,
) => {
  const trendTime = now - ELO_TREND_DAYS * DAY_MS;
  const entries = [...elo.values()];
  const ranks = getEloRanks(entries, now);
  const previousRanks = getEloRanks(entries, trendTime);

  const ranking = entries
    .filter((entry) => entry.points.length >= ELO_MIN_GAMES)
    .map((entry): EloRankingEntry => {
      const { key, points, partners, playerIds } = entry;
      const last = points.at(-1)!;
      const rank = ranks.get(key) ?? null;
      const previousRank = previousRanks.get(key);
      return {
        playerIds,
        rank,
        trend:
          rank === null || previousRank === undefined
            ? null
            : previousRank - rank,
        rating: last.rating,
        ratingChange:
          last.rating - (getEloStateAt(entry, trendTime)?.rating ?? ELO_START),
        peak: getEloPeak(entry),
        games: points.length,
        wins: points.filter((point) => point.won).length,
        lastPlayedAt: last.time,
        favoritePartnerId:
          [...partners].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
        recent: points.slice(-RECENT_GAMES).reverse(),
      };
    })
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        getName(a.playerIds).localeCompare(getName(b.playerIds), "de"),
    );

  return {
    active: ranking.filter((entry) => entry.rank !== null),
    inactive: ranking.filter((entry) => entry.rank === null),
  };
};
