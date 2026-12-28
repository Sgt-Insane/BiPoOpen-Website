import {
  getKoTeams,
  getStandings,
  type CompetitionDetail,
  type Pair,
  type StatGame,
} from "@bipo/shared";
import type { Prisma } from "@bipo/db";
import { ApiError } from "../errors";
import { loadGames } from "../stats/store";
import { detailInclude, toDetail } from "./service";

type Tx = Prisma.TransactionClient;
type State = { detail: CompetitionDetail; games: StatGame[] };

const loadState = async (tx: Tx, competitionId: string): Promise<State> => {
  const competition = await tx.competition.findUniqueOrThrow({
    where: { id: competitionId },
    include: detailInclude,
  });
  return {
    detail: toDetail(competition),
    games: await loadGames(tx, { stage: { competitionId } }),
  };
};

// Sperrt den Wettbewerb bis zum Ende der Transaktion: Gleichzeitige Aenderungen laufen nacheinander
export const lockCompetition = async (
  tx: Tx,
  competitionId: string,
): Promise<State> => {
  await tx.$queryRaw`SELECT id FROM competitions WHERE id = ${competitionId}::uuid FOR UPDATE`;
  return loadState(tx, competitionId);
};

export const requireCompetition = async (tx: Tx, id: string) => {
  if (
    !(await tx.competition.findUnique({ where: { id }, select: { id: true } }))
  )
    throw new ApiError(404, "Diesen Wettbewerb gibt es nicht");
  return lockCompetition(tx, id);
};

const getName = ({ teams }: CompetitionDetail, id: string | null) =>
  teams.find((team) => team.id === id)?.name ?? "offen";

// Sieger im Pokal stehen in der naechsten Runde, die der Admin von Hand festlegt. Aendern darf sie sich danach nicht mehr
const checkCup = (before: State, after: State) => {
  const lastStage = before.detail.stages.at(-1);
  const winners = new Map(
    getStandings(after.detail, after.games).matchups.map(
      ({ matchupId, winnerTeamId }) => [matchupId, winnerTeamId],
    ),
  );
  for (const { matchupId, winnerTeamId } of getStandings(
    before.detail,
    before.games,
  ).matchups)
    if (
      winnerTeamId !== winners.get(matchupId) &&
      !lastStage?.matchups.some(({ id }) => id === matchupId)
    )
      throw new ApiError(
        409,
        "Die nächste Pokalrunde steht schon fest, der Sieger lässt sich nicht mehr ändern",
      );
};

// Traegt Teams in die K.o.-Runde ein. Geaendert wird nur, was sich durch die Aenderung verschiebt:
// Von Hand festgelegte Paarungen (auch die alter Turniere) bleiben so erhalten.
const advanceTeams = async (tx: Tx, before: State, after: State) => {
  if (before.detail.competition.type === "cup") return checkCup(before, after);

  const oldPlan = getKoTeams(before.detail, before.games);
  let { detail } = after;
  // Jede Runde haengt von der vorherigen ab, deshalb so oft rechnen, bis sich nichts mehr aendert
  for (const _round of detail.stages) {
    const changes = [...getKoTeams(detail, after.games)].flatMap(
      ([matchupId, teams]) => {
        const oldTeams = oldPlan.get(matchupId);
        const matchup = detail.stages
          .flatMap((stage) => stage.matchups)
          .find(({ id }) => id === matchupId)!;
        const current: Pair<string | null> = [matchup.team1Id, matchup.team2Id];
        const next = teams.map((team, side) =>
          oldTeams && oldTeams[side] === team ? current[side] : team,
        ) as Pair<string | null>;
        return next[0] === current[0] && next[1] === current[1]
          ? []
          : [{ matchupId, teams: next }];
      },
    );
    if (!changes.length) return;
    for (const {
      matchupId,
      teams: [team1Id, team2Id],
    } of changes) {
      if (after.games.some((game) => game.matchupId === matchupId))
        throw new ApiError(
          409,
          `Dadurch würde sich eine schon gespielte Paarung ändern (${getName(detail, team1Id)} gegen ${getName(detail, team2Id)})`,
        );
      await tx.matchup.update({
        where: { id: matchupId },
        data: { team1Id, team2Id },
      });
    }
    const teamsById = new Map(
      changes.map(({ matchupId, teams }) => [matchupId, teams]),
    );
    detail = {
      ...detail,
      stages: detail.stages.map((stage) => ({
        ...stage,
        matchups: stage.matchups.map((matchup) => {
          const teams = teamsById.get(matchup.id);
          return teams
            ? { ...matchup, team1Id: teams[0], team2Id: teams[1] }
            : matchup;
        }),
      })),
    };
  }
};

// Fuehrt eine Aenderung aus, die Ergebnisse betrifft, und zieht die folgenden Runden nach
export const withProgress = async <T>(
  tx: Tx,
  competitionIds: (string | null | undefined)[],
  change: () => Promise<T>,
): Promise<T> => {
  const before: State[] = [];
  // Feste Reihenfolge, damit sich zwei Aenderungen nicht gegenseitig blockieren
  for (const id of [...new Set(competitionIds)].filter((id) => !!id).sort())
    before.push(await lockCompetition(tx, id!));
  const result = await change();
  for (const state of before)
    await advanceTeams(
      tx,
      state,
      await loadState(tx, state.detail.competition.id),
    );
  return result;
};
