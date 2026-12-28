import { getDistance, type Place } from "@bipo/shared";
import { formatCount } from "./player";

// Zum Zeichnen reicht die Lage und wie viele Spiele die Waerme bestimmen
export type MapPlace = Pick<
  Place,
  "id" | "name" | "lat" | "lng" | "approx" | "games"
>;

// "Batenhorst (grob)": nur der Ortsteil ist bekannt
export const getPlaceLabel = ({
  name,
  approx,
}: Pick<Place, "name" | "approx">) => (approx ? `${name} (grob)` : name);
// /Karte?ort=Stammhaus, bei doppelten Namen die Kennung
export const getPlaceKey = (
  { id, name }: Pick<Place, "id" | "name">,
  places: Pick<Place, "name">[],
) => (places.filter((place) => place.name === name).length > 1 ? id : name);
export const getPlacePath = (place: Pick<Place, "id">) => ({
  path: "/Karte",
  query: { ort: place.id },
});

// ─── Ausschnitt ───

// Orte rund um den meistgespielten: Ein Urlaubsspiel soll nicht ganz Europa zeigen
const FOCUS_METERS = 25_000;
// Einzelne Spiele am Stadtrand sollen die Orte in der Mitte nicht zusammenschieben
const FOCUS_SHARE = 0.9;
// places: meistgespielte zuerst
export const getFocusPlaces = <T extends MapPlace>(places: T[]): T[] => {
  const played = places.filter(({ games }) => games);
  const candidates = played.length ? played : places;
  const nearby = candidates
    .map((place) => ({ place, distance: getDistance(place, candidates[0]!) }))
    .filter(({ distance }) => distance <= FOCUS_METERS)
    .sort((a, b) => a.distance - b.distance)
    .map(({ place }) => place);
  // Von innen nach aussen, bis der Grossteil der Spiele im Bild ist
  const enough =
    nearby.reduce((sum, { games }) => sum + games, 0) * FOCUS_SHARE;
  let shown = 0;
  return nearby.filter(({ games }) => {
    const isInside = !enough || shown < enough;
    shown += games;
    return isInside;
  });
};

// Waerme von 0 bis 1. Wurzel, damit kleine Orte neben dem Stammhaus sichtbar bleiben
export const getHeat = ({ games }: MapPlace, places: MapPlace[]) =>
  Math.sqrt(games / Math.max(1, ...places.map((place) => place.games)));

// ─── Bilder von Esri (ohne Schluessel) ───

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
export const getTileUrl = (service: string) =>
  `${ESRI}/${service}/MapServer/tile/{z}/{y}/{x}`;
export const MAP_CREDIT =
  "Satellitenbilder: Esri, Maxar, Earthstar Geographics";

// Standbild fuer Kacheln (Startseite, Profil): ein einziges Bild statt der ganzen Kartenbibliothek
const EARTH_RADIUS = 6_378_137;
const IMAGE_WIDTH = 900;
const IMAGE_HEIGHT = 375;
export const IMAGE_RATIO = IMAGE_WIDTH / IMAGE_HEIGHT;
// Mindestens so viele Meter breit, damit ein einzelner Ort nicht nur ein Dach zeigt
const MIN_WIDTH = 2600;
// In diesem Anteil des Bildes liegen die Orte, darum herum bleibt Rand fuer die Waerme
const INNER = 0.65;
const toMercator = ({ lat, lng }: Pick<MapPlace, "lat" | "lng">) => ({
  x: (EARTH_RADIUS * lng * Math.PI) / 180,
  y: EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
});

export const getStaticMap = (places: MapPlace[]) => {
  const points = places.map(toMercator);
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const width = Math.max(
    MIN_WIDTH,
    (maxX - minX) / INNER,
    ((maxY - minY) / INNER) * IMAGE_RATIO,
  );
  const height = width / IMAGE_RATIO;
  const [left, bottom] = [
    (minX + maxX - width) / 2,
    (minY + maxY - height) / 2,
  ];
  const bbox = [left, bottom, left + width, bottom + height]
    .map(Math.round)
    .join();
  return {
    url: `${ESRI}/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=${IMAGE_WIDTH},${IMAGE_HEIGHT}&format=jpg&f=image`,
    // Lage im Bild in Prozent
    points: places.map((place, index) => ({
      place,
      left: ((points[index]!.x - left) / width) * 100,
      top: (1 - (points[index]!.y - bottom) / height) * 100,
    })),
  };
};

// Untertitel der Kachel: Heute schlaegt gesamt
export const getPlacesSummary = (places: Place[]) => {
  const [today] = places
    .filter(({ gamesToday }) => gamesToday)
    .sort((a, b) => b.gamesToday - a.gamesToday);
  if (today)
    return `Heute ${formatCount(today.gamesToday, "Spiel", "Spiele")} · ${getPlaceLabel(today)}`;
  const played = places.filter(({ games }) => games);
  if (!played.length)
    return "Trag ein Spiel ein und bring den ersten Ort auf die Karte";
  return `${formatCount(
    played.reduce((sum, { games }) => sum + games, 0),
    "Spiel",
    "Spiele",
  )} an ${formatCount(played.length, "Ort", "Orten")}`;
};
