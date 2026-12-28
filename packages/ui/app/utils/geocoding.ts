import type { LocationInput } from "@bipo/shared";

// Adressen suchen und einen Standort in eine Adresse uebersetzen: Photon (komoot) auf Basis von OpenStreetMap,
// ohne Schluessel nutzbar. Uebertragen werden nur Suchtext bzw. Koordinaten, keine Namen.
const PHOTON_URL = "https://photon.komoot.io";
// Suchtreffer rund um Rheda-Wiedenbrueck zuerst
const SEARCH_CENTER = { lat: "51.84", lon: "8.3" };
const TIMEOUT_MS = 6000;

type PhotonFeature = {
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    locality?: string;
    city?: string;
    postcode?: string;
  };
  geometry: { coordinates: [number, number] };
};

const request = async (
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<PhotonFeature[]> => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(
    `${PHOTON_URL}/${path}?${new URLSearchParams({ lang: "de", ...params })}`,
    { signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
  );
  if (!response.ok) throw new Error(`Photon ${response.status}`);
  return (await response.json()).features ?? [];
};
const round = (value: number, digits: number) => Number(value.toFixed(digits));

// Name (Kneipe, Verein) oder Strasse mit Hausnummer, darunter die restliche Adresse
const toExactLocation = ({
  properties,
  geometry: {
    coordinates: [lng, lat],
  },
}: PhotonFeature): LocationInput | null => {
  const street = [properties.street, properties.housenumber]
    .filter(Boolean)
    .join(" ");
  const city = [properties.postcode, properties.city].filter(Boolean).join(" ");
  const name = properties.name || street || properties.city;
  if (!name) return null;
  const address = [name !== street && street, name !== properties.city && city]
    .filter(Boolean)
    .join(", ");
  return {
    name,
    address: address || null,
    lat: round(lat, 5),
    lng: round(lng, 5),
    approx: false,
  };
};

export const searchLocations = async (query: string, signal?: AbortSignal) => {
  const found = (
    await request("api", { q: query, limit: "6", ...SEARCH_CENTER }, signal)
  ).flatMap((feature) => toExactLocation(feature) ?? []);
  return found.filter(
    ({ name, address }, index) =>
      found.findIndex(
        (other) => other.name === name && other.address === address,
      ) === index,
  );
};

// Nur der Ortsteil: gerundet auf etwa 1 km, damit kein Privathaus auf der Karte landet
export const getApproxLocation = async (
  lat: number,
  lng: number,
): Promise<LocationInput | null> => {
  const [feature] = await request("reverse", {
    lat: String(round(lat, 3)),
    lon: String(round(lng, 3)),
    radius: "2",
  });
  const { district, locality, city } = feature?.properties ?? {};
  const name = district || locality || city;
  return name
    ? {
        name,
        address: city && city !== name ? city : null,
        lat: round(lat, 2),
        lng: round(lng, 2),
        approx: true,
      }
    : null;
};

export const getExactLocation = async (
  lat: number,
  lng: number,
): Promise<LocationInput | null> => {
  const features = await request("reverse", {
    lat: String(lat),
    lon: String(lng),
    limit: "5",
  });
  // Lieber das naechste Haus als ein Bach oder eine Strasse. Die Koordinaten bleiben die des Handys
  const feature =
    features.find(({ properties }) => properties.housenumber) ?? features[0];
  const location = feature && toExactLocation(feature);
  return location
    ? { ...location, lat: round(lat, 5), lng: round(lng, 5) }
    : null;
};
