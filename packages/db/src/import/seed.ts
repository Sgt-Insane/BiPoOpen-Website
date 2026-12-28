import type { Db } from "../index";
import { fetchLiveData, fetchLiveImages } from "./fetchLive";
import { load } from "./load";
import { loadMedia } from "./media";
import { report } from "./report";
import { transform } from "./transform";

// Fuellt eine leere Datenbank direkt von der Live-Seite. Jeder Teil fuellt nur, was noch leer ist
export const seedFromLive = async (
  db: Db,
  mediaFolder: string,
  leagueLogos: string,
) => {
  const needsData = !(await db.player.count());
  const needsImages = !(await db.media.count());
  if (!needsData && !needsImages) return;
  console.log("Hole die Daten der Live-Seite ...");
  const data = await fetchLiveData();
  if (needsData) {
    await load(db, transform(data));
    const problems = await report(db, data);
    console.log(
      `Live-Daten uebernommen: ${await db.game.count()} Spiele, ${await db.player.count()} Spieler`,
    );
    console.log(
      problems.length
        ? `ABWEICHUNGEN ZUR ALTEN SEITE:\n${problems.join("\n")}`
        : "Pruefbericht: alt und neu stimmen ueberein",
    );
  }
  if (needsImages) {
    const { images, files } = await fetchLiveImages(data, leagueLogos);
    const problems = await loadMedia(db, data, images, files, mediaFolder);
    console.log(
      [`${await db.media.count()} Bilder uebernommen`, ...problems].join("\n"),
    );
  }
};
