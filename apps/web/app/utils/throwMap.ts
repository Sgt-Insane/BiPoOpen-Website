import { CUP_SPOTS, type ThrowSpot } from "@bipo/shared";

// Trefferkarte im Spielerprofil: Filter und Auswertung der Wuerfe (siehe getThrowMap in packages/shared)

type Point = { x: number; y: number };

// ─── Filter ───
export type ThrowFilter = {
  games: "all" | "recent";
  standing: "all" | "many" | "some" | "few";
  kind: "all" | ThrowSpot["kind"];
};

export const RECENT_GAMES = 10;
const STANDING_RANGES = { many: [7, 10], some: [4, 6], few: [1, 3] } as const;

export const filterThrows = (throws: ThrowSpot[], filter: ThrowFilter) =>
  throws.filter(({ game, kind, standing }) => {
    if (filter.games === "recent" && game >= RECENT_GAMES) return false;
    if (filter.kind !== "all" && kind !== filter.kind) return false;
    if (filter.standing === "all") return true;
    const [from, to] = STANDING_RANGES[filter.standing];
    return standing !== null && standing >= from && standing <= to;
  });

// ─── Auswertung fuer die Karte ───
// Mit weniger Stellen wuerde eine Heatmap ein Muster vortaeuschen: dann einzelne Punkte
export const MIN_HEAT_SPOTS = 15;
export const HEAT_RADIUS = 0.75; // Becherdurchmesser

// Deckkraft je Fleck, damit die dichteste Stelle immer gleich kraeftig ist, egal ob 20 oder 2000 Wuerfe
export const getHeatOpacity = (spots: Point[]) => {
  const cells = new Map<string, number>();
  for (const { x, y } of spots) {
    const key = `${Math.round(x / HEAT_RADIUS)}:${Math.round(y / HEAT_RADIUS)}`;
    cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  return 1 - 0.1 ** (1 / Math.max(2, ...cells.values()));
};

// Flecken fuer die Karte: fast gleiche Stellen zusammenfassen. Viele hauchduenne Schichten uebereinander gaeben sonst Ringe
export const getHeatBlobs = (spots: Point[]) => {
  const single = getHeatOpacity(spots);
  const blobs = new Map<string, Point & { count: number }>();
  for (const spot of spots) {
    const x = Math.round(spot.x * 5) / 5;
    const y = Math.round(spot.y * 5) / 5;
    const key = `${x}:${y}`;
    blobs.set(key, { x, y, count: (blobs.get(key)?.count ?? 0) + 1 });
  }
  return [...blobs].map(([key, { x, y, count }]) => ({
    key,
    x,
    y,
    opacity: 1 - (1 - single) ** count,
  }));
};

// "meist zu kurz und zu weit links": nur wenn es deutlich ist (ab 60 %) und genug Stellen da sind
export const getMissTendency = (throws: ThrowSpot[]) => {
  const misses = throws.flatMap(({ result, spot, aim }) =>
    result === "miss" && spot && aim ? [{ spot, aim }] : [],
  );
  if (misses.length < MIN_HEAT_SPOTS) return null;
  const getShare = (test: (miss: (typeof misses)[number]) => boolean) =>
    misses.filter(test).length / misses.length;
  const short = getShare(({ spot, aim }) => spot.y < aim.y);
  const left = getShare(({ spot, aim }) => spot.x < aim.x);
  const parts = [
    short >= 0.6 ? "zu kurz" : short <= 0.4 ? "zu lang" : "",
    left >= 0.6 ? "zu weit links" : left <= 0.4 ? "zu weit rechts" : "",
  ].filter(Boolean);
  return parts.length
    ? `Fehlwürfe meist ${parts.join(" und ")}`
    : "Fehlwürfe verteilen sich gleichmäßig";
};

// Treffer je Becher (0-9)
export const getHitCounts = (throws: ThrowSpot[]) =>
  CUP_SPOTS.map((_, cup) => throws.filter((entry) => entry.cup === cup).length);

// Kartenausschnitt: das Tischfeld wie im Knecht, rund fuenf Becher breit, Becher hinten
export const MAP_SIZE = 5.2;
export const MAP_BACK = CUP_SPOTS.at(-1)!.y + 0.75;
export const isOnMap = ({ x, y }: Point) =>
  Math.abs(x) <= MAP_SIZE / 2 && y <= MAP_BACK && y >= MAP_BACK - MAP_SIZE;
