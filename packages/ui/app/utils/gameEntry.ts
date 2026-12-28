import {
  ELO_START,
  getEloDeltas,
  getPlayerKey,
  type CompetitionDetail,
  type EloState,
  type Game,
  type Pair,
} from "@bipo/shared";

// Was die Eintragen-Maske bekommt: ein Spiel zum Bearbeiten, eine feste Paarung oder eine Ligarunde mit freier Teamwahl.
// Ohne Angaben ein neues offenes Spiel
export type GameEntry = {
  game?: Game;
  detail?: CompetitionDetail;
  stage?: Stage;
  matchup?: Matchup;
};

export type EntryPlayer = { name: string; score: number | null };
export type EntrySide = {
  teamId: string | null;
  score: number | null;
  players: EntryPlayer[];
};

// Endstand einer Seite, null = noch nicht vollstaendig
export const getEntryScore = (
  { score, players }: EntrySide,
  hasPlayerScores: boolean,
): number | null => {
  if (!hasPlayerScores) return score;
  return !players.length || players.some((player) => player.score === null)
    ? null
    : players.reduce((sum, player) => sum + player.score!, 0);
};

// datetime-local rechnet in der Zeit des Geraets, ohne Zeitzone
export const toLocalInput = (date: Date | null) =>
  date
    ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
    : "";

export type EloChange = { name: string; before: number; delta: number };
type RatedPlayer = { name: string; elo: EloState | null };
// Gleiche Rechnung wie die Weltrangliste. Leer, solange kein Sieger feststeht, ein Name fehlt oder doppelt vorkommt
export const getEloPreview = (
  sides: EntrySide[],
  totals: (number | null)[],
  hasPlayerScores: boolean,
  players: RatedPlayer[],
): EloChange[] => {
  const [score1, score2] = totals;
  const keys = sides.flatMap((side) =>
    side.players.map(({ name }) => getPlayerKey(name)),
  );
  if (
    score1 == null ||
    score2 == null ||
    score1 === score2 ||
    sides.some((side) => !side.players.length) ||
    keys.some((key) => !key) ||
    new Set(keys).size < keys.length
  )
    return [];
  const ratings = new Map(
    players.map(({ name, elo }) => [getPlayerKey(name), { name, elo }]),
  );
  const states = sides.map((side) =>
    side.players.map(
      ({ name }) =>
        ratings.get(getPlayerKey(name))?.elo ?? { rating: ELO_START, games: 0 },
    ),
  ) as Pair<EloState[]>;
  const deltas = getEloDeltas(states, {
    winner: score1 > score2 ? 0 : 1,
    scores: [score1, score2],
    hits: hasPlayerScores
      ? (sides.map((side) =>
          side.players.map(({ score }) => score ?? 0),
        ) as Pair<number[]>)
      : undefined,
  });
  return sides.flatMap((side, index) =>
    side.players.map(({ name }, position) => ({
      name: ratings.get(getPlayerKey(name))?.name ?? name.trim(),
      before: states[index]![position]!.rating,
      delta: deltas[index]![position]!,
    })),
  );
};
