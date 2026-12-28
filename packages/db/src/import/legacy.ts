// Datenformat der alten API (MongoDB), nur fuer den Import

export type LegacyTurn = {
  playerIndex: number;
  teamIndex: number;
  type: string;
  data?: unknown;
  time: number;
};
export type LegacyMarker = {
  kind: string;
  teamIndex: number;
  afterTurnIndex: number;
  time?: number;
};
export type LegacyLocation = {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  approx?: boolean;
};
export type LegacySide = { players: { name: string; score: number }[] };

export type LegacyGame = {
  _id: string;
  team1: LegacySide;
  team2: LegacySide;
  time?: number;
  endTime?: number;
  season?: string;
  league?: number;
  cupId?: string;
  cupRound?: number;
  referee?: string;
  cupColors?: string[];
  location?: LegacyLocation | null;
  turns?: LegacyTurn[];
  events?: LegacyMarker[];
};

export type LegacyTournamentMatch = {
  _id: string;
  team1ID?: string;
  team2ID?: string;
  time?: number;
  result?: {
    team1Score: number;
    team2Score: number;
    team1Player1Score?: number;
    team1Player2Score?: number;
    team2Player1Score?: number;
    team2Player2Score?: number;
  };
};

export type LegacyTournament = {
  _id: string;
  name: string;
  teams: { _id: string; name: string; players: string[]; logo?: string }[];
  groupPhase: {
    groups: { teams: { teamID: string }[] }[];
    matches: LegacyTournamentMatch[][];
  };
  koPhase: { matches: LegacyTournamentMatch[][] };
  settings: {
    trackPlayerShots: boolean;
    fixedGroupAmmount: number | string;
    advancingTeamsPerGroup: number | string;
  };
};

export type LegacyCup = {
  _id: string;
  season: string;
  name: string;
  participants: { teamName: string; league: number }[];
  rounds: {
    name: string;
    bestOf: number;
    pairings: { team1: string; team2: string }[];
    byes: string[];
  }[];
};

export type LegacyShot = {
  _id: string;
  name: string;
  teamName?: string;
  opponentName?: string;
  reason?: string;
  gameTime?: number;
  createdAt: number;
  drunkAt?: number | null;
};

export type LegacyData = {
  tournaments: LegacyTournament[];
  openGames: LegacyGame[];
  leagueGames: LegacyGame[];
  leagueCups: LegacyCup[];
  shots: LegacyShot[];
};
