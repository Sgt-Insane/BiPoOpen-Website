import {
  FINAL_STAGE_NAME,
  getByeCount,
  getCupRoundName,
  getTable,
  getWinner,
  THIRD_PLACE_STAGE_NAME,
  type CompetitionDetail,
  type Game,
  type LeagueSettings,
  type TableRow,
} from "@bipo/shared";

// "2026-27" -> "2026/27"
export const formatSeason = (season: string) => season.replace("-", "/");
export const CUP_PATH_SEGMENT = "Pokal";

// ─── Tabelle ───

const toTableGames = (games: Game[]) =>
  games.map(({ sides }) => ({
    sides: sides.map(({ team, score }) => ({
      teamId: team?.id ?? null,
      score,
    })) as [
      { teamId: string | null; score: number },
      { teamId: string | null; score: number },
    ],
  }));
export const getLeagueTable = (
  { teams }: Pick<CompetitionDetail, "teams">,
  games: Game[],
) =>
  getTable(
    teams.map(({ id }) => id),
    toTableGames(games),
    {
      withdrawnIds: teams
        .filter(({ withdrawn }) => withdrawn)
        .map(({ id }) => id),
    },
  );

const getTime = ({ playedAt }: Game) => playedAt?.getTime() ?? Infinity;
// Spiele der Hauptrunde, aelteste zuerst. Das Final 4 zaehlt nicht fuer die Tabelle
export const getSeasonGames = (games: Game[]) =>
  games
    .filter(({ stage }) => stage?.type === "season")
    .sort((a, b) => getTime(a) - getTime(b) || 0);

export const getActiveTeams = <T extends { withdrawn: boolean }>(teams: T[]) =>
  teams.filter(({ withdrawn }) => !withdrawn);
// Jeder zweimal gegen jeden
export const getSeasonGameCount = ({
  teams,
}: Pick<CompetitionDetail, "teams">) => {
  const { length } = getActiveTeams(teams);
  return length * (length - 1);
};

// Das Final 4 beginnt erst, wenn die Hauptrunde komplett gespielt ist
export const hasFinalFour = ({
  detail,
  games,
}: Pick<CompetitionData, "detail" | "games">) => {
  const gameCount = getSeasonGameCount(detail);
  return (
    !!(detail.competition.settings as LeagueSettings).finalFourSeeds &&
    gameCount > 0 &&
    getSeasonGames(games).length >= gameCount
  );
};
// Erst wenn das Finale entschieden ist
export const getWinnerName = ({
  detail,
  standings,
}: Pick<CompetitionData, "detail" | "standings">) =>
  detail.teams.find(({ id }) => id === standings.ranking[0])?.name;
// Vorschaubild: der Meister oder Pokalsieger, vorher die drei ersten der Tabelle, sonst ein Pokal
export const getLeaguePreview = (data: CompetitionData): Partial<Preview> => {
  const { detail, games, standings } = data;
  const { season, division, type } = detail.competition;
  const title = type === "cup" ? "League Cup" : `${division}. Liga`;
  const kicker = `${type === "cup" ? "Saison" : "BiPo League"} ${formatSeason(season!)}`;
  const getFace = (teamId: string | undefined) => {
    const team = detail.teams.find(({ id }) => id === teamId);
    return team && { name: team.name, imageId: team.logoId, isTeam: true };
  };
  const winner = getFace(standings.ranking[0]);
  if (winner)
    return {
      kicker: `${type === "cup" ? "Pokalsieger" : `Meister der ${division}. Liga`} ${formatSeason(season!)}`,
      title: winner.name,
      text: `Setzt sich gegen ${detail.teams.length - 1} Teams durch`,
      face: winner,
    };
  const table =
    type === "league" && games.length
      ? getLeagueTable(detail, getSeasonGames(games)).slice(0, 3)
      : [];
  return {
    kicker,
    title,
    icon: "trophy",
    ranking: table.map(({ teamId, wins }) => ({
      ...getFace(teamId)!,
      note: formatCount(wins, "Sieg", "Siege"),
    })),
  };
};
// "BiPo League 2026/27, 1. Liga"
export const getLeagueTitle = ({
  detail: { competition },
}: Pick<CompetitionData, "detail">) =>
  `BiPo League ${formatSeason(competition.season!)}, ${competition.division}. Liga`;

const getTeamIds = ({ sides }: Game) => sides.map(({ team }) => team?.id ?? "");
// Das erste Spiel einer Paarung ist die Hinrunde, das zweite die Rueckrunde. games: aelteste zuerst
export const splitByRound = (games: Game[]) => {
  const counts = new Map<string, number>();
  const rounds: [Game[], Game[]] = [[], []];
  for (const game of games) {
    const key = getTeamIds(game).sort().join();
    const count = counts.get(key) ?? 0;
    counts.set(key, count + 1);
    rounds[count]?.push(game);
  }
  return rounds;
};
export const isFirstRoundDone = (
  detail: Pick<CompetitionDetail, "teams">,
  seasonGames: Game[],
) => splitByRound(seasonGames)[0].length >= getSeasonGameCount(detail) / 2;

// Ergebnisse der letzten Spiele, neuestes am Ende. Noch nicht gespielte stehen als null vorne
export const getRecentForm = (
  games: Game[],
  teamId: string,
  count = 5,
): ("W" | "L" | null)[] => {
  const results = games
    .flatMap((game): ("W" | "L")[] => {
      const side = getTeamIds(game).indexOf(teamId);
      return side < 0 ? [] : [getWinner(game) === side ? "W" : "L"];
    })
    .slice(-count);
  return [...Array<null>(count - results.length).fill(null), ...results];
};

export type Zone = "promotion" | "qualify" | "relegation" | null;
export type LeagueSlots = {
  highlightTopSlots: number;
  promotionSlots: number;
  relegationSlots: number;
};
// Aufstieg, Final 4 oder Abstieg. index ab 0
export const getZone = (
  index: number,
  rowCount: number,
  { highlightTopSlots, promotionSlots, relegationSlots }: LeagueSlots,
): Zone => {
  if (index < promotionSlots) return "promotion";
  if (index < highlightTopSlots) return "qualify";
  return rowCount - 1 - index < relegationSlots ? "relegation" : null;
};

// ─── Spieltage ───

export type Matchday = GameSession & { number: number; isFinalFour: boolean };
const MIN_MATCHDAY_GAMES = 5;
const getTeamParticipant: GetParticipants = ({ team }) =>
  team
    ? [{ id: team.id, name: team.name, imageId: team.logoId, isTeam: true }]
    : [];

// Abende nur mit Final-4-Spielen sind immer ein eigener Block und zaehlen nicht als Spieltag. Neueste zuerst
export const getMatchdays = (games: Game[]): (Matchday | GameSinglesDay)[] => {
  const isFinalFour = (evening: Game[]) =>
    evening.every(({ stage }) => stage?.type !== "season");
  const timeline = buildGameTimeline(games, {
    isSession: (evening) =>
      evening.length >= MIN_MATCHDAY_GAMES || isFinalFour(evening),
    getParticipants: getTeamParticipant,
  });
  let number = 0;
  return timeline
    .reverse()
    .map((entry) => {
      if (entry.kind === "singles") return entry;
      const isFinal = isFinalFour(entry.games);
      return { ...entry, isFinalFour: isFinal, number: isFinal ? 0 : ++number };
    })
    .reverse();
};

// change: gewonnene Plaetze, null am ersten Spieltag
export type MatchdayRow = TableRow & { change: number | null };
export const getMatchdayTable = (
  detail: Pick<CompetitionDetail, "teams">,
  seasonGames: Game[],
  { games }: Pick<GameSession, "games">,
): MatchdayRow[] => {
  const before = seasonGames.filter(
    (game) => getTime(game) < getTime(games[0]!),
  );
  const after = seasonGames.filter(
    (game) => getTime(game) <= getTime(games.at(-1)!),
  );
  const positions = new Map(
    getLeagueTable(detail, before).map(({ teamId }, index) => [teamId, index]),
  );
  return getLeagueTable(detail, after).map((row, index) => ({
    ...row,
    change: before.length ? positions.get(row.teamId)! - index : null,
  }));
};

const MIN_JUMP = 3;
// Teams spielen pro Spieltag nur 2 bis 4 Spiele, da ist 2–0 schon eine Geschichte.
// table: Tabelle nach dem Spieltag, leer bei Final-4-Abenden
export const getMatchdayHighlights = (
  { games, records }: Pick<GameSession, "games" | "records">,
  table: MatchdayRow[],
  teams: CompetitionDetail["teams"],
) => {
  const toEntity = (teamId: string): Entity => {
    const team = teams.find(({ id }) => id === teamId)!;
    return { id: team.id, name: team.name, imageId: team.logoId, isTeam: true };
  };
  let unbeaten = getUnbeaten(records, 2, "Teams");
  let leader: SessionHighlight | null = null;
  if ((table[0]?.change ?? 0) > 0) {
    const entity = toEntity(table[0]!.teamId);
    // Bleibt nur der neue Tabellenfuehrer ungeschlagen, reicht eine Zeile
    const isUnbeaten =
      unbeaten?.entities.length === 1 && unbeaten.entities[0]!.id === entity.id;
    const wins =
      records.find((record) => record.entity.id === entity.id)?.wins ?? 0;
    leader = {
      kind: "leader",
      entities: [entity],
      text: isUnbeaten
        ? `${entity.name} übernimmt ungeschlagen die Tabellenführung ${formatRecord(wins, 0)}`
        : `${entity.name} übernimmt die Tabellenführung`,
    };
    if (isUnbeaten) unbeaten = null;
  }
  const namedIds = [
    ...(leader?.entities ?? []),
    ...(unbeaten?.entities ?? []),
  ].map(({ id }) => id);
  const [jump] = table
    .filter(
      ({ teamId, change }) =>
        (change ?? 0) >= MIN_JUMP && !namedIds.includes(teamId),
    )
    .sort((a, b) => b.change! - a.change!);
  const jumper = jump && toEntity(jump.teamId);
  return pickHighlights([
    getNakedMiles(games),
    leader,
    unbeaten,
    getThriller(games),
    jumper
      ? {
          kind: "jump",
          entities: [jumper],
          text: `${jumper.name} springt ${jump.change} Plätze nach oben`,
        }
      : null,
    getBlowout(games),
    getStreak(records, 3),
    getWinless(records, 2),
  ]);
};

// ─── Paarungen (Final 4 und Pokal) ───

export type Series = {
  id: string;
  title: string;
  bestOf: number;
  teams: [Team | undefined, Team | undefined];
  placeholders: [string, string];
  wins: [number, number];
  winner: 0 | 1 | null;
  games: Game[]; // aelteste zuerst
  match: Match; // Paarung ohne Ergebnis
};
export const getSeries = (
  { detail, standings, games }: CompetitionData,
  stage: Stage,
  matchup: Matchup,
  title: string,
  placeholders: [string, string] = ["Noch offen", "Noch offen"],
): Series => {
  const result = standings.matchups.find(
    ({ matchupId }) => matchupId === matchup.id,
  );
  const ids = [matchup.team1Id, matchup.team2Id];
  const winner = result?.winnerTeamId ? ids.indexOf(result.winnerTeamId) : -1;
  return {
    id: matchup.id,
    title,
    placeholders,
    bestOf: stage.bestOf,
    teams: ids.map((id) =>
      detail.teams.find((team) => team.id === id),
    ) as Series["teams"],
    wins: result?.wins ?? [0, 0],
    winner: winner < 0 ? null : (winner as 0 | 1),
    games: games
      .filter(({ matchupId }) => matchupId === matchup.id)
      .sort((a, b) => getTime(a) - getTime(b) || 0),
    match: toOpenMatch(detail, matchup),
  };
};

// Halbfinale 1. gegen 4. und 2. gegen 3., danach Finale und Spiel um Platz 3
export const getFinalFour = (data: CompetitionData) => {
  const stages = data.detail.stages.filter(({ type }) => type === "final_four");
  const semiFinals = stages.find(
    ({ name }) => name !== FINAL_STAGE_NAME && name !== THIRD_PLACE_STAGE_NAME,
  );
  const getOne = (stageName: string, noun: string) => {
    const stage = stages.find(({ name }) => name === stageName);
    return (
      stage?.matchups[0] &&
      getSeries(data, stage, stage.matchups[0], stageName, [
        `${noun} Halbfinale 1`,
        `${noun} Halbfinale 2`,
      ])
    );
  };
  return {
    semiFinals:
      semiFinals?.matchups.map((matchup, index) =>
        getSeries(data, semiFinals, matchup, `Halbfinale ${index + 1}`, [
          `${index + 1}. der Tabelle`,
          `${4 - index}. der Tabelle`,
        ]),
      ) ?? [],
    final: getOne(FINAL_STAGE_NAME, "Sieger"),
    thirdPlace: getOne(THIRD_PLACE_STAGE_NAME, "Verlierer"),
  };
};

// Alle Runden, auch die noch nicht ausgelosten: 25 Teams -> 1. Runde, 2. Runde, Viertelfinale, Halbfinale, Finale
export const getCupRounds = (teamCount: number) => {
  const rounds: { name: string; teamCount: number }[] = [];
  for (
    let count = teamCount;
    count >= 2;
    count = (count + getByeCount(count)) / 2
  )
    rounds.push({
      name: getCupRoundName(count, rounds.length),
      teamCount: count,
    });
  return rounds;
};
