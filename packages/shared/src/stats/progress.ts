import type { CompetitionDetail } from "../competition";
import { FINAL_STAGE_NAME, THIRD_PLACE_STAGE_NAME } from "./stageNames";
import { getStandings } from "./standings";
import type { Pair, StatGame } from "./statGame";

// Wer steht wo in der K.o.-Runde? Gilt fuer Turniere und das Final Four der Liga.

type TeamId = string | null;
export type KoSlot = { group: number; place: number }; // beide ab 0

export const isPowerOfTwo = (value: number) =>
  Number.isInteger(Math.log2(value));

// Setzliste, in der sich die Besten erst spaet treffen: 4 -> 1-4, 2-3 · 8 -> 1-8, 4-5, 2-7, 3-6
const getBracket = (size: number): Pair<number>[] => {
  let order = [0];
  while (order.length < size)
    order = order.flatMap((seed) => [seed, order.length * 2 - 1 - seed]);
  return Array.from({ length: size / 2 }, (_, index) => [
    order[index * 2]!,
    order[index * 2 + 1]!,
  ]);
};

// Welcher Gruppenplatz in welches Spiel der ersten K.o.-Runde kommt
export const getKoSeeding = (
  groupCount: number,
  advancing: number,
): Pair<KoSlot>[] => {
  // Zwei je Gruppe: Erster gegen Zweiter einer anderen Gruppe. Wer zusammen in einer Gruppe war, trifft sich so spaet wie moeglich
  if (advancing === 2 && groupCount >= 2)
    return Array.from({ length: groupCount }, (_, index) => {
      const first = index % 2 === 0 ? index : groupCount - index;
      const second = index % 2 === 0 ? index + 1 : groupCount - index - 1;
      return [
        { group: first, place: 0 },
        { group: second, place: 1 },
      ];
    });
  const seeds = Array.from({ length: groupCount * advancing }, (_, index) => ({
    group: index % groupCount,
    place: Math.floor(index / groupCount),
  }));
  return getBracket(seeds.length).map(([first, second]) => [
    seeds[first]!,
    seeds[second]!,
  ]);
};

// Teams jeder K.o.-Paarung nach dem jetzigen Stand, null = steht noch nicht fest.
// Paarungen, ueber die sich nichts sagen laesst (z.B. von Hand angelegte Runden), fehlen.
export const getKoTeams = (
  detail: CompetitionDetail,
  games: StatGame[],
): Map<string, Pair<TeamId>> => {
  const { competition, stages, teams } = detail;
  const planned = new Map<string, Pair<TeamId>>();
  if (competition.type === "cup") return planned;

  const { tables, matchups } = getStandings(detail, games);
  const winners = new Map(
    matchups.map(({ matchupId, winnerTeamId }) => [matchupId, winnerTeamId]),
  );
  const koStages = stages.filter(
    ({ type }) => type === "ko" || type === "final_four",
  );
  const rounds = koStages
    .filter(({ name }) => name !== THIRD_PLACE_STAGE_NAME)
    .map((stage) => stage.matchups);
  const [firstRound] = rounds;
  if (!firstRound) return planned;

  // Eine Tabelle zaehlt erst, wenn alle ihre Spiele gespielt sind
  const activeCount = teams.filter((team) => !team.withdrawn).length;
  const finishedTables = tables.map(({ stageId, rows }) => {
    const stage = stages.find(({ id }) => id === stageId)!;
    const isFinished =
      stage.type === "season"
        ? activeCount > 1 &&
          games.filter((game) => game.stageId === stageId).length >=
            activeCount * (activeCount - 1)
        : stage.matchups.length > 0 &&
          stage.matchups.every(({ id }) => winners.get(id));
    return isFinished ? rows : null;
  });
  const advancing =
    competition.type === "league"
      ? competition.settings.finalFourSeeds
      : competition.settings.advancingTeamsPerGroup;
  if (firstRound.length * 2 === tables.length * advancing)
    getKoSeeding(tables.length, advancing).forEach((slots, index) =>
      planned.set(
        firstRound[index]!.id,
        slots.map(
          ({ group, place }) => finishedTables[group]?.[place]?.teamId ?? null,
        ) as Pair<TeamId>,
      ),
    );

  const getWinner = (
    matchup: (typeof firstRound)[number] | undefined,
  ): TeamId => (matchup && winners.get(matchup.id)) ?? null;
  const getLoser = (
    matchup: (typeof firstRound)[number] | undefined,
  ): TeamId => {
    const winner = getWinner(matchup);
    return (
      winner &&
      (matchup!.team1Id === winner ? matchup!.team2Id : matchup!.team1Id)
    );
  };
  rounds.slice(1).forEach((round, index) => {
    const previous = rounds[index]!;
    if (round.length * 2 === previous.length)
      round.forEach((matchup, position) =>
        planned.set(matchup.id, [
          getWinner(previous[position * 2]),
          getWinner(previous[position * 2 + 1]),
        ]),
      );
  });
  const thirdPlace = koStages.find(
    ({ name }) => name === THIRD_PLACE_STAGE_NAME,
  )?.matchups[0];
  const semiFinals = rounds.at(-2);
  if (thirdPlace && semiFinals?.length === 2)
    planned.set(thirdPlace.id, [
      getLoser(semiFinals[0]),
      getLoser(semiFinals[1]),
    ]);
  return planned;
};

// ─── Neue Runden ───

const KO_ROUND_NAMES: Record<number, string> = {
  1: FINAL_STAGE_NAME,
  2: "Halbfinale",
  4: "Viertelfinale",
  8: "Achtelfinale",
};
export const getKoRoundName = (matchCount: number) =>
  KO_ROUND_NAMES[matchCount] ?? `Runde der letzten ${matchCount * 2}`;

// Leere K.o.-Runden fuer so viele Teams, das Spiel um Platz 3 steht vor dem Finale
export const getKoRounds = (teamCount: number) => {
  const rounds: { name: string; matchCount: number }[] = [];
  for (let matchCount = teamCount / 2; matchCount >= 1; matchCount /= 2) {
    if (matchCount === 1 && teamCount >= 4)
      rounds.push({ name: THIRD_PLACE_STAGE_NAME, matchCount: 1 });
    rounds.push({ name: getKoRoundName(matchCount), matchCount });
  }
  return rounds;
};

// Spielplan einer Gruppe: jeder gegen jeden, moeglichst ohne zwei Spiele hintereinander. Dreiergruppen mit Rueckrunde
const FIXED_SCHEDULES: Record<number, Pair<number>[]> = {
  3: [
    [0, 1],
    [0, 2],
    [1, 2],
    [0, 1],
    [0, 2],
    [1, 2],
  ],
  4: [
    [0, 1],
    [2, 3],
    [0, 3],
    [2, 1],
    [0, 2],
    [1, 3],
  ],
  5: [
    [0, 1],
    [2, 3],
    [0, 4],
    [1, 3],
    [2, 4],
    [0, 3],
    [1, 2],
    [3, 4],
    [0, 2],
    [1, 4],
  ],
};
export const getGroupSchedule = (teamIds: string[]): Pair<string>[] => {
  const fixed = FIXED_SCHEDULES[teamIds.length];
  if (fixed) return fixed.map(([a, b]) => [teamIds[a]!, teamIds[b]!]);
  // Ein Team bleibt sitzen, die anderen ruecken nach jeder Runde weiter. null = spielfrei
  let table: TeamId[] = teamIds.length % 2 ? [...teamIds, null] : [...teamIds];
  const schedule: Pair<string>[] = [];
  for (let round = 1; round < table.length; round++) {
    for (let index = 0; index < table.length / 2; index++) {
      const [team1, team2] = [table[index]!, table[table.length - 1 - index]!];
      if (team1 && team2) schedule.push([team1, team2]);
    }
    table = [table[0]!, table.at(-1)!, ...table.slice(1, -1)];
  }
  return schedule;
};

// Pokal: so viele Freilose, dass danach eine 2er-Potenz uebrig bleibt. 25 Teams -> 9 Spiele + 7 Freilose -> 16 Teams
export const getByeCount = (teamCount: number) => {
  if (teamCount < 2) return 0;
  const powerOfTwo = 2 ** Math.floor(Math.log2(teamCount));
  return powerOfTwo === teamCount ? 0 : 2 * powerOfTwo - teamCount;
};
export const getCupRoundName = (teamCount: number, roundIndex: number) =>
  teamCount === 2 || teamCount === 4 || teamCount === 8
    ? getKoRoundName(teamCount / 2)
    : `${roundIndex + 1}. Runde`;
export const CUP_FINAL_BEST_OF = 3;
export const FINAL_FOUR_BEST_OF = 3;

// Teams, die in der naechsten Pokalrunde stehen. isComplete: Alle Paarungen der letzten Runde sind entschieden
export const getRemainingCupTeams = (
  detail: CompetitionDetail,
  games: StatGame[],
) => {
  const lastRound = detail.stages.at(-1);
  if (!lastRound)
    return {
      teamIds: detail.teams
        .filter((team) => !team.withdrawn)
        .map((team) => team.id),
      isComplete: true,
    };
  const winners = new Map(
    getStandings(detail, games).matchups.map(({ matchupId, winnerTeamId }) => [
      matchupId,
      winnerTeamId,
    ]),
  );
  const teamIds = lastRound.matchups.flatMap(({ id }) => winners.get(id) ?? []);
  return { teamIds, isComplete: teamIds.length === lastRound.matchups.length };
};
