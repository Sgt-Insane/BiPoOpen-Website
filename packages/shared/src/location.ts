import { z } from "zod";

type Point = { lat: number; lng: number };

// Umkreis eines festen Ortes in Metern, falls keiner angegeben ist
export const DEFAULT_PLACE_RADIUS = 60;

// Ungefaehrer Ort (approx): Die Koordinaten werden auf etwa 1 km gerundet, damit sie keine Adresse verraten
const APPROX_DIGITS = 2;
const EXACT_DIGITS = 5;

export const locationInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    address: z.string().trim().max(160).nullish(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    approx: z.boolean().default(false),
  })
  .transform((location) => {
    const round = (value: number) =>
      Number(value.toFixed(location.approx ? APPROX_DIGITS : EXACT_DIGITS));
    return {
      ...location,
      address: location.address || null,
      lat: round(location.lat),
      lng: round(location.lng),
    };
  });

export const locationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  address: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  approx: z.boolean(),
});

export type LocationInput = z.infer<typeof locationInputSchema>;

// ─── Verwalten ───

// isFixed: bekannter Ort. Spiele im Umkreis bekommen seinen Namen, auch die schon eingetragenen
export const placeInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().max(160).nullish(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isFixed: z.boolean(),
  radius: z.number().int().min(10).max(1000).nullish(),
});
export type PlaceInput = z.infer<typeof placeInputSchema>;
export const placeMergeSchema = z.object({ intoPlaceId: z.uuid() });

// Genaue Orte mit gleichem Namen, die naeher beieinander liegen, sind derselbe Ort: GPS schwankt im Haus um einige Meter
export const SAME_PLACE_METERS = 40;

// Entfernung in Metern, fuer kurze Strecken genau genug
export const getDistance = (a: Point, b: Point) => {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371000;
};

// Naechster bekannter Ort, in dessen Umkreis der Punkt liegt. tolerance: zusaetzliche Meter fuer ungenaues GPS
export const findPlace = <T extends Point & { radius?: number | null }>(
  point: Point,
  places: T[],
  tolerance = 0,
) =>
  places
    .map((place) => ({ place, distance: getDistance(point, place) }))
    .filter(
      ({ place, distance }) =>
        distance <= (place.radius ?? DEFAULT_PLACE_RADIUS) + tolerance,
    )
    .sort((a, b) => a.distance - b.distance)[0]?.place;
