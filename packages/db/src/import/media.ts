import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getPlayerKey } from "@bipo/shared";
import { readImageInfo, type Db } from "../index";
import seasons from "./league-seasons.json";
import type { LegacyData } from "./legacy";
import { stableId } from "./stableId";
import { getTeamId, SKIPPED_TOURNAMENTS } from "./transform";

// Aus fetchLive.ts. Die Werte sind die ids der Bilder, so heissen auch ihre Dateien
export type LegacyImages = {
  players: Record<string, string>;
  logos: Record<string, string>;
};

export type LeagueTeam = {
  teamName: string;
  playerName: string;
  logo: string;
  winterLogo?: string;
};
export const getLeagueLogoRef = (file: string) => `league/${file}`;
// Zeichen der Liga, das auf der alten Seite fuer Teams ohne eigenes Logo steht
export const LEAGUE_FALLBACK_LOGO = "BiPo-League-Logo.webp";

// Von alt nach neu: Das juengste Logo eines Teams gehoert zum Team, abweichende fruehere zum jeweiligen Wettbewerb
const getLogos = (data: LegacyData, images: LegacyImages) =>
  [
    ...seasons.flatMap((season) =>
      season.divisions.flatMap(({ league, teams }) =>
        teams.map((team) => ({
          competitionId: stableId("competition", "league", season.slug, league),
          teamId: getTeamId(team.teamName, [team.playerName]),
          logoId: images.logos[getLeagueLogoRef(team.logo)],
        })),
      ),
    ),
    ...data.tournaments
      .filter(({ name }) => !SKIPPED_TOURNAMENTS.includes(name))
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((tournament) =>
        tournament.teams.map((team) => ({
          competitionId: stableId("competition", tournament._id),
          teamId: getTeamId(team.name, team.players),
          logoId: images.logos[team.logo ?? ""],
        })),
      ),
  ].filter(
    (entry): entry is typeof entry & { logoId: string } => !!entry.logoId,
  );

// Uebernimmt Spielerbilder und Logos. Liefert, was sich nicht zuordnen liess
export const loadMedia = async (
  db: Db,
  data: LegacyData,
  images: LegacyImages,
  files: Map<string, Uint8Array>,
  to: string,
): Promise<string[]> => {
  const problems: string[] = [];
  await mkdir(to, { recursive: true });
  const media = new Map<
    string,
    { id: string; mime: string; width: number; height: number }
  >();
  for (const id of new Set([
    ...Object.values(images.players),
    ...Object.values(images.logos),
  ])) {
    const bytes = files.get(id);
    const info = bytes && readImageInfo(bytes);
    if (!info) problems.push(`Bild ${id} fehlt oder ist ungueltig`);
    else {
      await writeFile(join(to, id), bytes);
      media.set(id, { id, ...info });
    }
  }

  const logos = getLogos(data, images).filter(({ logoId }) =>
    media.has(logoId),
  );
  const latest = new Map(logos.map(({ teamId, logoId }) => [teamId, logoId]));
  await db.$transaction(
    async (tx) => {
      await tx.media.createMany({ data: [...media.values()] });
      for (const [name, imageId] of Object.entries(images.players)) {
        if (!media.has(imageId)) continue;
        const { count } = await tx.player.updateMany({
          where: { id: stableId("player", getPlayerKey(name)) },
          data: { imageId },
        });
        if (!count)
          problems.push(`Bild von "${name}": kein Spieler mit diesem Namen`);
      }
      for (const [id, logoId] of latest)
        await tx.team.updateMany({ where: { id }, data: { logoId } });
      for (const { teamName, playerName, winterLogo } of seasons.flatMap(
        ({ divisions }) =>
          divisions.flatMap(({ teams }) => teams as LeagueTeam[]),
      )) {
        const winterLogoId =
          winterLogo && images.logos[getLeagueLogoRef(winterLogo)];
        if (winterLogoId && media.has(winterLogoId))
          await tx.team.updateMany({
            where: { id: getTeamId(teamName, [playerName]) },
            data: { winterLogoId },
          });
      }
      for (const { competitionId, teamId, logoId } of logos)
        if (latest.get(teamId) !== logoId)
          await tx.competitionTeam.updateMany({
            where: { competitionId, teamId },
            data: { logoId },
          });
    },
    { timeout: 60_000 },
  );
  return problems;
};
