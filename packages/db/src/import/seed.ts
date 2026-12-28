import type { Db } from "../index";
import { fetchLiveData, fetchLiveImages } from "./fetchLive";
import { load } from "./load";
import { loadMedia } from "./media";
import { report } from "./report";
import { transform } from "./transform";

const fetchAll = async (mediaFolder: string, leagueLogos: string) => {
  const data = await fetchLiveData();
  return {
    data,
    rows: transform(data),
    ...(await fetchLiveImages(data, leagueLogos, mediaFolder)),
  };
};

// Bringt die Datenbank auf den Stand der Live-Seite. Was nur hier angelegt wurde, geht dabei verloren
export const syncFromLive = async (
  db: Db,
  mediaFolder: string,
  leagueLogos: string,
) => {
  console.log("Hole die Daten der Live-Seite ...");
  // Erst alles holen, dann ersetzen: Ist die Live-Seite nicht erreichbar, geht es mit dem alten Stand weiter
  let live;
  try {
    live = await fetchAll(mediaFolder, leagueLogos);
  } catch (error) {
    if (!(await db.player.count())) throw error;
    console.error("Live-Seite nicht geladen, der alte Stand bleibt:", error);
    return;
  }
  const { data, rows, images, files } = live;
  await load(db, rows);
  const problems = await report(db, data);
  console.log(
    `Live-Daten uebernommen: ${await db.game.count()} Spiele, ${await db.player.count()} Spieler`,
  );
  console.log(
    problems.length
      ? `ABWEICHUNGEN ZUR ALTEN SEITE:\n${problems.join("\n")}`
      : "Pruefbericht: alt und neu stimmen ueberein",
  );
  const imageProblems = await loadMedia(db, data, images, files, mediaFolder);
  console.log(
    [`${await db.media.count()} Bilder uebernommen`, ...imageProblems].join(
      "\n",
    ),
  );
};
