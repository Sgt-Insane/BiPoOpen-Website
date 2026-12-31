import type { Competition } from "./competition";
import type { Player } from "./player";

// Adressen der Webseite, die auch die API braucht (Benachrichtigungen)
export const getPlayerPath = ({ slug }: Pick<Player, "slug">) =>
  `/Spieler/${slug}`;

// "weck-bipo-open-2026" -> "/2026", andere Turniere mit ihrem ganzen Namen
export const getTournamentPath = (slug: string) =>
  `/${slug.replace(/^weck-bipo-open-(?=\d{4}$)/, "")}`;

type Stage = { type: string; name: string };
// Seite, auf der das Ergebnis einer Runde steht
export const getStagePath = (
  {
    type,
    slug,
    season,
    division,
  }: Pick<Competition, "type" | "slug" | "season" | "division">,
  stage: Stage,
) => {
  if (type === "cup") return `/League/${season}/Pokal`;
  if (type === "league")
    return `/League/${season}/${division}/${stage.type === "final_four" ? "Final-4" : "Spiele"}`;
  const group = stage.name.match(/^Gruppe (\w)$/)?.[1];
  return `${getTournamentPath(slug)}/${group ? `Gruppenphase?gruppe=${group}` : "K.o.Phase"}`;
};
// Seite eines Spiels: live, danach mit Ergebnis und Spielverlauf unter derselben Kennung
export const getLivePath = (id: string) => `/Live/${id}`;

export const LOBBY_PATH = "/Mitspielen";
export const PROFILE_PATH = "/Profil";
export const ADMIN_PATH = "/admin/";
export const KNECHT_PATH = "/Knecht/";
// Einem laufenden Spiel beitreten. Ohne Seite fragt der Knecht, wofuer das Handy eintraegt. lobby: PIN fuer den Weg zurueck
export const getKnechtJoinPath = ({
  code,
  side,
  position,
  lobby,
}: {
  code: string;
  side?: number | null;
  position?: number | null;
  lobby?: string;
}) =>
  `${KNECHT_PATH}?${new URLSearchParams({ join: code, ...(side != null && { side: String(side) }), ...(position != null && { position: String(position) }), ...(lobby && { lobby }) })}`;
