// Liest die Daten der Live-Seite direkt ueber die oeffentliche API der alten Seite (MongoDB), ohne Zwischendatei.
// Push-Anmeldungen gibt diese API nicht heraus: Von local und staging gehen so nie Nachrichten an echte Nutzer.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readImageInfo } from "../index";
import type { LegacyCup, LegacyData } from "./legacy";
import seasons from "./league-seasons.json";
import {
  getLeagueLogoRef,
  LEAGUE_FALLBACK_LOGO,
  type LeagueTeam,
  type LegacyImages,
} from "./media";
import { stableId } from "./stableId";

const BACKEND = "https://bipoopen-backend.vercel.app";
const SITE = "https://bipoopen.de";

const get = async (path: string, optional = false) => {
  const response = await fetch(`${BACKEND}${path}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
};

export const fetchLiveData = async (): Promise<LegacyData> => {
  const [tournaments, openGames, leagueGames, shots, cups] = await Promise.all([
    get("/tournaments/get"),
    get("/openGames/get"),
    get("/leagueGames/get"),
    get("/shots/get"),
    Promise.all(
      seasons.map((season) => get(`/leagueCups/get/${season.slug}`, true)),
    ),
  ]);
  return {
    tournaments: tournaments.tournaments,
    openGames: openGames.openGames,
    leagueGames: leagueGames.leagueGames,
    shots: shots.shots,
    leagueCups: cups
      .filter(Boolean)
      .map((cup: { leagueCup: LegacyCup }) => cup.leagueCup),
  };
};

// Der Speicher der Turnierlogos ist oeffentlich, seine Adresse steht im JavaScript der alten Seite
const getLogoStorage = async () => {
  const getText = async (url: string) =>
    (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text();
  const script = (await getText(SITE)).match(
    /<script[^>]+src="([^"]+\.js)"/,
  )?.[1];
  const storage =
    script &&
    (await getText(new URL(script, SITE).href)).match(
      /https:\/\/[a-z0-9]+\.supabase\.co/,
    )?.[0];
  if (!storage) throw new Error("Adresse der Turnierlogos nicht gefunden");
  return `${storage}/storage/v1/object/public/${encodeURIComponent("BiPo Open Bilder")}`;
};

// Der Inhalt je Bild-id. Was schon in mediaFolder liegt, wird nicht noch einmal geladen: Ein neues Bild hat eine neue id.
// Die Logos der Liga liegen nicht im Netz, sondern im Ordner leagueLogos
export const fetchLiveImages = async (
  { tournaments }: LegacyData,
  leagueLogos: string,
  mediaFolder: string,
) => {
  const images: LegacyImages = { players: {}, logos: {} };
  const files = new Map<string, Uint8Array>();
  const downloads: { id: string; url: string }[] = [];

  for (const { playerName, updatedAt } of (await get("/playerImages/list")) as {
    playerName: string;
    updatedAt: number;
  }[]) {
    const id = (images.players[playerName] = stableId(
      "media",
      "player",
      playerName,
      updatedAt,
    ));
    downloads.push({
      id,
      url: `${BACKEND}/playerImages/raw/${encodeURIComponent(playerName)}?v=${updatedAt}`,
    });
  }
  const logoRefs = [
    ...new Set(
      tournaments.flatMap(({ teams }) =>
        teams.flatMap(({ logo }) => logo || []),
      ),
    ),
  ];
  if (logoRefs.length) {
    const storage = await getLogoStorage();
    for (const ref of logoRefs) {
      const id = (images.logos[ref] = stableId("media", "logo", ref));
      downloads.push({
        id,
        url: `${storage}/${ref.split("/").map(encodeURIComponent).join("/")}`,
      });
    }
  }
  for (const file of new Set(
    seasons.flatMap(({ divisions }) =>
      divisions.flatMap(({ teams }) =>
        (teams as LeagueTeam[]).flatMap(({ logo, winterLogo }) =>
          [logo, winterLogo ?? []].flat(),
        ),
      ),
    ),
  )) {
    if (file === LEAGUE_FALLBACK_LOGO) continue;
    const id = (images.logos[getLeagueLogoRef(file)] = stableId(
      "media",
      getLeagueLogoRef(file),
    ));
    files.set(id, await readFile(join(leagueLogos, file)));
  }
  for (let index = 0; index < downloads.length; index += 8)
    await Promise.all(
      downloads.slice(index, index + 8).map(async ({ id, url }) => {
        const stored = await readFile(join(mediaFolder, id)).catch(() => null);
        if (stored && readImageInfo(stored)) return files.set(id, stored);
        const response = await fetch(url, {
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok)
          return console.warn(
            `Bild nicht geladen (${response.status}): ${url}`,
          );
        files.set(id, new Uint8Array(await response.arrayBuffer()));
      }),
    );
  return { images, files };
};
