import { mkdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadSnapshot, type Db, type Snapshot } from "@bipo/db";

const PARALLEL = 8;

const get = async (url: string) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
};

// Ein neues Bild hat immer eine neue id: Was schon da ist, wird nicht noch einmal geladen
const fetchImages = async (liveUrl: string, folder: string, ids: string[]) => {
  await mkdir(folder, { recursive: true });
  const load = async (id: string) => {
    const path = join(folder, id);
    if (await stat(path).catch(() => null)) return;
    const response = await get(`${liveUrl}/api/media/${id}`);
    await writeFile(path, new Uint8Array(await response.arrayBuffer()));
  };
  for (let index = 0; index < ids.length; index += PARALLEL)
    await Promise.all(
      ids
        .slice(index, index + PARALLEL)
        .map((id) =>
          load(id).catch((error) => console.warn("Bild fehlt:", error)),
        ),
    );
};

// Bringt die Datenbank auf den Stand der Live-Seite. Was nur hier angelegt wurde, geht dabei verloren.
// Klappt es nicht, geht es mit dem bisherigen Stand weiter: Die Live-Seite kann weg sein oder noch eine aeltere Version haben
export const syncFromLive = async (
  db: Db,
  mediaFolder: string,
  liveUrl: string,
) => {
  console.log(`Hole die Daten von ${liveUrl} ...`);
  try {
    const response = await get(`${liveUrl}/api/snapshot`);
    const snapshot = (await response.json()) as Snapshot;
    await fetchImages(
      liveUrl,
      mediaFolder,
      snapshot.media.map(({ id }) => id!),
    );
    await loadSnapshot(db, snapshot);
    console.log(
      `Live-Daten uebernommen: ${snapshot.games.length} Spiele, ${snapshot.players.length} Spieler, ${snapshot.media.length} Bilder`,
    );
  } catch (error) {
    console.error("Live-Daten nicht geladen, der alte Stand bleibt:", error);
  }
};
