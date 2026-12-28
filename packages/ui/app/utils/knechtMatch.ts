import {
  KNECHT_RULES,
  type Game,
  type LocationInput,
  type TeamIndex,
} from "@bipo/shared";
import { formatScore } from "./format";
import type { EntrySide, GameEntry } from "./gameEntry";
import { getSideColor } from "./gameThrows";

// Ein Spiel im BiPo Knecht: wer gegen wen, wofuer und mit welchen Bechern. Die Wuerfe stehen getrennt davon
export type KnechtSide = {
  team: { id: string; name: string; logoId: string | null } | null;
  players: { name: string; imageId: string | null }[];
};
export type KnechtMatch = {
  id: string; // unter dieser Kennung wird es spaeter eingetragen
  stageId: string | null; // null: offenes Spiel
  matchupId: string | null;
  location: LocationInput | null;
  sides: [KnechtSide, KnechtSide];
  cupColors: string[];
  startedAt: number | null;
  rules?: number; // Regelversion (KNECHT_RULES). leer: Spiel mit der alten Wurfreihenfolge
};

export const toKnechtMatch = ({
  id,
  stage,
  matchupId,
  location,
  sides,
  cupColors,
  playedAt,
}: Pick<
  Game,
  "id" | "stage" | "matchupId" | "location" | "sides" | "cupColors" | "playedAt"
>): KnechtMatch => ({
  id,
  matchupId,
  cupColors,
  stageId: stage?.id ?? null,
  location: location && {
    name: location.name,
    address: location.address,
    lat: location.lat,
    lng: location.lng,
    approx: location.approx,
  },
  startedAt: playedAt?.getTime() ?? null,
  sides: sides.map(({ team, players }) => ({
    team: team && { id: team.id, name: team.name, logoId: team.logoId },
    players: players.map(({ player }) => ({
      name: player?.name ?? "",
      imageId: player?.imageId ?? null,
    })),
  })) as KnechtMatch["sides"],
});

// Aus "Spiel eintragen": mit den gewaehlten Teams und Spielern im Knecht weiter
type KnownPlayer = { name: string; imageId: string | null };
export const createKnechtMatch = (
  sides: EntrySide[],
  { detail, stage, matchup }: GameEntry,
  location: LocationInput | null,
  players: KnownPlayer[],
): KnechtMatch => ({
  id: crypto.randomUUID(),
  location,
  cupColors: [],
  startedAt: null,
  rules: KNECHT_RULES,
  stageId: detail && stage ? stage.id : null,
  matchupId: matchup?.id ?? null,
  sides: sides.map(({ teamId, players: names }) => {
    const team = detail?.teams.find(({ id }) => id === teamId);
    return {
      team: team ? { id: team.id, name: team.name, logoId: team.logoId } : null,
      players: names.map(({ name }) => ({
        name: name.trim(),
        imageId:
          players.find((player) => player.name === name.trim())?.imageId ??
          null,
      })),
    };
  }) as KnechtMatch["sides"],
});

export const getEnemy = (side: TeamIndex): TeamIndex => (side ? 0 : 1);
export const getPlayerNames = (match: KnechtMatch, side: TeamIndex) =>
  match.sides[side].players.map(({ name }) => name).join(" & ");
export const getTeamName = (match: KnechtMatch, side: TeamIndex) =>
  match.sides[side].team?.name ||
  getPlayerNames(match, side) ||
  `Team ${side + 1}`;
export const getPlayerName = (
  match: KnechtMatch,
  side: TeamIndex,
  position: number,
) => match.sides[side].players[position]?.name ?? "";
export const getTeamColor = (match: KnechtMatch, side: TeamIndex) =>
  getSideColor(match.cupColors, side);
export const swapCupColors = (match: KnechtMatch) => {
  match.cupColors = [getTeamColor(match, 1), getTeamColor(match, 0)];
};

// Fuer PlayerAvatar: Logo des Teams. Ohne Team das Bild des einzigen Spielers
export const getTeamImage = ({ sides }: KnechtMatch, side: TeamIndex) => {
  const { team, players } = sides[side];
  return {
    isTeam: !!team,
    imageId: team
      ? team.logoId
      : players.length === 1
        ? players[0]!.imageId
        : null,
  };
};

// Bild eines Spielers: tritt jemand allein an, zaehlt das Logo des Teams
export const getPlayerImage = (
  match: KnechtMatch,
  side: TeamIndex,
  position: number,
) =>
  match.sides[side].players.length === 1
    ? getTeamImage(match, side)
    : {
        isTeam: false,
        imageId: match.sides[side].players[position]?.imageId ?? null,
      };

// Drittel (eigener Becher des Gegners bei drei Spielern) mit zwei Stellen
export const formatPoints = (points: number) =>
  formatScore(Math.round(points * 100) / 100);
