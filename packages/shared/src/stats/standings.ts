import type { CompetitionDetail } from "../competition";
import { FINAL_STAGE_NAME, THIRD_PLACE_STAGE_NAME } from "./stageNames";
import { getWinner, type Pair, type StatGame, type StatSide } from "./statGame";

// Mehr braucht eine Tabelle nicht, damit rechnet auch der Browser direkt mit den gelesenen Spielen
export type TableGame = { sides: Pair<Pick<StatSide, "teamId" | "score">> };

export type TableRow = {
  teamId: string;
  place: number; // gleiche Werte = gleicher Platz
  games: number;
  wins: number;
  losses: number;
  hits: number;
  hitsAgainst: number;
  withdrawn: boolean;
};

export type MatchupResult = {
  matchupId: string;
  wins: Pair<number>;
  winnerTeamId: string | null;
};

type Stage = CompetitionDetail["stages"][number];

const getTeamRow = (teamId: string, games: TableGame[]) => {
  const row = { teamId, games: 0, wins: 0, losses: 0, hits: 0, hitsAgainst: 0 };
  for (const game of games) {
    const side = game.sides.findIndex(({ teamId: id }) => id === teamId);
    if (side < 0) continue;
    const winner = getWinner(game);
    row.games++;
    if (winner === side) row.wins++;
    else if (winner !== null) row.losses++;
    row.hits += game.sides[side]!.score;
    row.hitsAgainst += game.sides[1 - side]!.score;
  }
  return row;
};

// Reihenfolge: Siege, Trefferdifferenz, in Turniergruppen der direkte Vergleich, eigene Treffer
export const getTable = (
  teamIds: string[],
  games: TableGame[],
  { useDirectComparison = false, withdrawnIds = [] as string[] } = {},
): TableRow[] => {
  const isDuel = (game: TableGame, a: string, b: string) =>
    [a, b].every((id) => game.sides.some(({ teamId }) => teamId === id));
  const compare = (
    a: ReturnType<typeof getTeamRow>,
    b: ReturnType<typeof getTeamRow>,
  ) => {
    const difference =
      b.wins - a.wins || b.hits - b.hitsAgainst - (a.hits - a.hitsAgainst);
    if (difference) return difference;
    if (useDirectComparison) {
      const duels = games.filter((game) => isDuel(game, a.teamId, b.teamId));
      const duelDifference =
        getTeamRow(b.teamId, duels).wins - getTeamRow(a.teamId, duels).wins;
      if (duelDifference) return duelDifference;
    }
    return b.hits - a.hits;
  };

  const rows = teamIds
    .filter((id) => !withdrawnIds.includes(id))
    .map((id) => getTeamRow(id, games))
    .sort(compare);
  const table: TableRow[] = [];
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    table.push({
      ...row,
      place:
        previous && compare(previous, row) === 0
          ? table[index - 1]!.place
          : index + 1,
      withdrawn: false,
    });
  });
  // Ausgestiegene Teams stehen ohne Spiele fest am Ende
  teamIds
    .filter((id) => withdrawnIds.includes(id))
    .forEach((id, index) =>
      table.push({
        ...getTeamRow(id, []),
        place: rows.length + index + 1,
        withdrawn: true,
      }),
    );
  return table;
};

// Wer zuerst mehr als die Haelfte der moeglichen Spiele gewinnt, ist weiter
export const getMatchupResult = (
  matchup: Stage["matchups"][number],
  bestOf: number,
  games: StatGame[],
): MatchupResult => {
  const teams = [matchup.team1Id, matchup.team2Id] as const;
  const wins: Pair<number> = [0, 0];
  if (matchup.isBye)
    return { matchupId: matchup.id, wins, winnerTeamId: matchup.team1Id };
  for (const game of games) {
    if (game.matchupId !== matchup.id) continue;
    const winner = getWinner(game);
    if (winner !== null) wins[teams[0] === game.sides[winner].teamId ? 0 : 1]++;
  }
  const index = wins.findIndex((count) => count > bestOf / 2);
  return {
    matchupId: matchup.id,
    wins,
    winnerTeamId: index < 0 ? null : teams[index]!,
  };
};

// Tabellen, Ergebnisse der Paarungen und Endstand eines Wettbewerbs
export const getStandings = (
  { teams, stages }: CompetitionDetail,
  allGames: StatGame[],
) => {
  const stageIds = new Set(stages.map((stage) => stage.id));
  const games = allGames.filter(
    (game) => game.stageId && stageIds.has(game.stageId),
  );
  const withdrawnIds = teams
    .filter((team) => team.withdrawn)
    .map((team) => team.id);

  const tables = stages.flatMap((stage) => {
    const stageGames = games.filter((game) => game.stageId === stage.id);
    if (stage.type === "group")
      return [
        {
          stageId: stage.id,
          rows: getTable(stage.teamIds, stageGames, {
            useDirectComparison: true,
          }),
        },
      ];
    if (stage.type === "season")
      return [
        {
          stageId: stage.id,
          rows: getTable(
            teams.map((team) => team.id),
            stageGames,
            { withdrawnIds },
          ),
        },
      ];
    return [];
  });

  const results = new Map(
    stages.flatMap((stage) =>
      stage.matchups.map(
        (matchup) =>
          [matchup.id, getMatchupResult(matchup, stage.bestOf, games)] as const,
      ),
    ),
  );

  // Sieger zuerst. Leer, solange noch kein Finale entschieden ist
  const getPlaces = (stageName: string) => {
    const matchup = stages.find((stage) => stage.name === stageName)
      ?.matchups[0];
    const winner = matchup && results.get(matchup.id)!.winnerTeamId;
    return winner
      ? [
          winner,
          (matchup.team1Id === winner ? matchup.team2Id : matchup.team1Id)!,
        ]
      : [];
  };
  const ranking = getPlaces(FINAL_STAGE_NAME);
  const season = tables.find(
    ({ stageId }) =>
      stages.find((stage) => stage.id === stageId)?.type === "season",
  );
  if (ranking.length && season) {
    // Liga: Hinter dem Finale zaehlt die Tabelle, erst die Verlierer der Halbfinals, dann der Rest
    const semiFinalists = stages
      .filter((stage) => stage.type === "final_four")
      .flatMap((stage) =>
        stage.matchups.flatMap(({ team1Id, team2Id }) => [team1Id, team2Id]),
      );
    const rest = season.rows
      .map((row) => row.teamId)
      .filter((id) => !ranking.includes(id));
    ranking.push(
      ...rest.filter((id) => semiFinalists.includes(id)),
      ...rest.filter((id) => !semiFinalists.includes(id)),
    );
  } else if (ranking.length)
    ranking.push(...getPlaces(THIRD_PLACE_STAGE_NAME).slice(0, 1));

  return { tables, matchups: [...results.values()], ranking };
};
