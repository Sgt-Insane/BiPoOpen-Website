import { getPlayerKey, type LobbyKind, type Pair } from "@bipo/shared";
import { getCompetitionStandings } from "../stats/service";
import type { StatsData } from "../stats/store";

// Was die Spieler einer Lobby gerade spielen koennen: immer ein offenes Spiel, dazu das noch offene Liga-Spiel
// und die offene Pokal-Paarung ihrer Teams. Dafuer muss auf jeder Seite genau ein Team stehen

const LEAGUE_GAMES_PER_PAIR = 2;

export type LobbyOption = {
  kind: LobbyKind;
  title: string;
  detail: string;
  stageId?: string;
  matchupId?: string;
  teamIds?: Pair<string>;
};

export const getLobbyOptions = (
  data: StatsData,
  sides: Pair<string[]>,
): LobbyOption[] => {
  const options: LobbyOption[] = [
    {
      kind: "open",
      title: "Offenes Spiel",
      detail: "Zählt für die Weltrangliste",
    },
  ];
  const keys = sides.map((names) =>
    names.map(getPlayerKey).sort().join("|"),
  ) as Pair<string>;
  if (keys.some((key) => !key)) return options;
  const season = data.competitions
    .flatMap(({ competition }) => competition.season ?? [])
    .sort()
    .at(-1);

  for (const detail of data.competitions) {
    const { competition, teams, stages } = detail;
    if (!season || competition.season !== season) continue;
    const [team1, team2] = keys.map((key) =>
      teams.find(
        (team) =>
          !team.withdrawn &&
          team.players
            .map(({ name }) => getPlayerKey(name))
            .sort()
            .join("|") === key,
      ),
    );
    if (!team1 || !team2 || team1.id === team2.id) continue;
    const teamIds: Pair<string> = [team1.id, team2.id];
    const isPair = (ids: (string | null)[]) =>
      teamIds.every((id) => ids.includes(id));

    if (competition.type === "league") {
      const stage = stages.find(({ type }) => type === "season");
      const played = data.games.filter(
        (game) =>
          game.stageId === stage?.id &&
          isPair(game.sides.map(({ teamId }) => teamId)),
      ).length;
      if (stage && played < LEAGUE_GAMES_PER_PAIR)
        options.push({
          kind: "league",
          title: "Liga-Spiel",
          detail: `${competition.division}. Liga · ${played ? "Rückspiel" : "Hinspiel"}`,
          stageId: stage.id,
          teamIds,
        });
    } else if (competition.type === "cup") {
      const results = getCompetitionStandings(data, competition.slug).matchups;
      const isOpen = (id: string) =>
        !results.find(({ matchupId }) => matchupId === id)?.winnerTeamId;
      for (const stage of stages) {
        const matchup = stage.matchups.find(
          ({ id, isBye, team1Id, team2Id }) =>
            !isBye && isPair([team1Id, team2Id]) && isOpen(id),
        );
        if (matchup)
          options.push({
            kind: "cup",
            title: "Cup-Spiel",
            detail: `${stage.name}${stage.bestOf > 1 ? ` · Best of ${stage.bestOf}` : ""}`,
            stageId: stage.id,
            matchupId: matchup.id,
            teamIds,
          });
      }
    }
  }
  return options;
};
