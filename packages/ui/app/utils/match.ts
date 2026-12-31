import type { CompetitionDetail, Game, GameUpdate } from "@bipo/shared";

type GameSide = Game["sides"][number];
export type MatchSide = {
  team: GameSide["team"];
  players: GameSide["players"];
  score: number | null;
};

// Was MatchElement anzeigt: ein gespieltes Spiel oder eine Paarung ohne Ergebnis
export type Match = Pick<
  Game,
  | "competition"
  | "playedAt"
  | "location"
  | "cupColors"
  | "hasEvents"
  | "hasVideo"
  | "elo"
> & { id?: string; sides: [MatchSide, MatchSide] };

export const isTeamMatch = ({ sides }: Pick<Match, "sides">) =>
  sides.some(({ players }) => players.length > 1);
// Mit dem BiPo Knecht gezaehlt: Es gibt einen Spielverlauf zum Nachladen
export const hasMatchTimeline = ({ id, hasEvents }: Match) => hasEvents && !!id;
export const isWinningSide = ({ sides }: Pick<Match, "sides">, side: 0 | 1) => {
  const own = sides[side].score;
  const other = sides[side ? 0 : 1].score;
  return own !== null && other !== null && own > other;
};

export type Team = CompetitionDetail["teams"][number];
export type Stage = CompetitionDetail["stages"][number];
export type Matchup = Stage["matchups"][number];

const toSide = (team: Team | undefined): MatchSide => ({
  team: team ?? null,
  score: null,
  players: team?.players.map((player) => ({ player, score: null })) ?? [],
});

export const toOpenMatch = (
  { teams }: CompetitionDetail,
  { team1Id, team2Id }: Pick<Matchup, "team1Id" | "team2Id">,
): Match => ({
  competition: null,
  playedAt: null,
  location: null,
  cupColors: [],
  hasEvents: false,
  elo: null,
  sides: [
    toSide(teams.find(({ id }) => id === team1Id)),
    toSide(teams.find(({ id }) => id === team2Id)),
  ],
});

// Geloescht oder nie eingetragen. Ohne Treffer war der Platz einfach leer
export const UNKNOWN_PLAYER = "Unbekannt";
export const getSideName = ({ team, players }: MatchSide) =>
  team?.name ??
  players
    .flatMap(
      ({ player, score }) =>
        player?.name ?? (score === null ? [] : UNKNOWN_PLAYER),
    )
    .join(" & ");

// Ein gelesenes Spiel als Eingabe zum Bearbeiten
export const toGameUpdate = (game: Game): GameUpdate => ({
  stageId: game.stage?.id,
  matchupId: game.matchupId,
  playedAt: game.playedAt,
  endedAt: game.endedAt,
  location: game.location && {
    name: game.location.name,
    address: game.location.address,
    lat: game.location.lat,
    lng: game.location.lng,
    approx: game.location.approx,
  },
  referee: game.referee,
  cupColors: game.cupColors,
  sides: game.sides.map(({ team, score, players }) => ({
    teamId: team?.id,
    score,
    players: players.map(({ player, score }) => ({
      name: player?.name ?? "",
      score,
    })),
  })) as GameUpdate["sides"],
});
