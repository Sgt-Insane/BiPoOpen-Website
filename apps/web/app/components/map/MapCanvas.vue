<script setup lang="ts">
// Satellitenkarte mit Waerme-Flecken und einem Marker je Ort. MapLibre laedt erst hier im Browser.
// padding: Pixel, die Kopfzeile und Liste verdecken, damit der gewaehlte Ort im freien Bereich landet
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const props = defineProps<{
  places: MapPlace[];
  selectedId: string | null;
  padding: { top: number; bottom: number; left: number; right: number };
}>();
const emit = defineEmits<{ select: [id: string | null] }>();
const PLACE_ZOOM = 16.5;
const APPROX_ZOOM = 13.5;

const container = useTemplateRef("container");
const hasFailed = ref(false);
let library: typeof import("maplibre-gl");
let map: MapLibreMap | undefined;
let isDestroyed = false;
let isStill = false; // Geraet moechte weniger Bewegung

const getHeatData = () => ({
  type: "FeatureCollection" as const,
  features: props.places
    .filter(({ games }) => games)
    .map((place) => ({
      type: "Feature" as const,
      properties: { heat: getHeat(place, props.places) },
      geometry: { type: "Point" as const, coordinates: [place.lng, place.lat] },
    })),
});

// ─── Marker ───
type PlaceMarker = {
  marker: Marker;
  element: HTMLButtonElement;
  label: HTMLElement;
};
const markers = new Map<string, PlaceMarker>();
const createMarker = ({ id, lat, lng }: MapPlace): PlaceMarker => {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "map-marker";
  element.addEventListener("click", (event) => {
    event.stopPropagation();
    emit("select", id);
  });
  const label = document.createElement("span");
  label.className = "map-label";
  const dot = document.createElement("span");
  dot.className = "map-dot";
  element.append(label, dot);
  return {
    marker: new library.Marker({ element, anchor: "bottom", offset: [0, 7] })
      .setLngLat([lng, lat])
      .addTo(map!),
    element,
    label,
  };
};
const updateMarkers = () => {
  if (!map) return;
  for (const [id, { marker }] of markers) {
    if (props.places.some((place) => place.id === id)) continue;
    marker.remove();
    markers.delete(id);
  }
  for (const place of props.places) {
    const entry = markers.get(place.id) ?? createMarker(place);
    markers.set(place.id, entry);
    entry.label.textContent = getPlaceLabel(place);
    entry.element.setAttribute(
      "aria-label",
      `${getPlaceLabel(place)}, ${formatCount(place.games, "Spiel", "Spiele")}`,
    );
    entry.element.classList.toggle(
      "is-selected",
      place.id === props.selectedId,
    );
  }
  updateLabels();
};
// Schilder, die sich ueberdecken wuerden, verschwinden: Das gewaehlte bleibt zuerst, dann die meistgespielten.
// Auch Punkte zaehlen, kein Schild verdeckt den Punkt eines anderen
type Box = { left: number; right: number; top: number; bottom: number };
const updateLabels = () => {
  const taken: Box[] = [];
  const isTaken = (box: Box) =>
    taken.some(
      (other) =>
        box.left < other.right &&
        box.right > other.left &&
        box.top < other.bottom &&
        box.bottom > other.top,
    );
  for (const { id, lat, lng } of [...props.places].sort(
    (a, b) =>
      Number(b.id === props.selectedId) - Number(a.id === props.selectedId) ||
      b.games - a.games,
  )) {
    const entry = markers.get(id);
    if (!entry || !map) continue;
    const { x, y } = map.project([lng, lat]);
    const width = entry.label.offsetWidth / 2 + 4;
    const boxes = [
      { left: x - width, right: x + width, top: y - 44, bottom: y - 8 },
      { left: x - 7, right: x + 7, top: y - 7, bottom: y + 7 },
    ];
    const isHidden = boxes.some(isTaken);
    entry.element.classList.toggle("is-quiet", isHidden);
    if (!isHidden) taken.push(...boxes);
  }
};

// ─── Ausschnitt ───
const showOverview = (animate: boolean) => {
  const focus = getFocusPlaces(props.places);
  if (!map || !focus.length) return;
  const bounds = new library.LngLatBounds();
  for (const { lat, lng } of focus) bounds.extend([lng, lat]);
  const { top, bottom, left, right } = props.padding;
  // Links und rechts mehr Rand fuer die Namensschilder
  map.fitBounds(bounds, {
    padding: {
      top: top + 50,
      bottom: bottom + 40,
      left: left + 80,
      right: right + 80,
    },
    maxZoom: 15.5,
    animate: animate && !isStill,
  });
};
// offset statt padding: Das merkt sich die Karte und wuerde es bei fitBounds doppelt rechnen
const flyTo = (
  { lat, lng }: { lat: number; lng: number },
  zoom: number,
  animate = true,
) => {
  const { left, right, top, bottom } = props.padding;
  const target = {
    center: [lng, lat] as [number, number],
    zoom,
    offset: [(left - right) / 2, (top - bottom) / 2] as [number, number],
  };
  if (animate && !isStill) map?.flyTo({ ...target, duration: 1100 });
  // flyTo laesst den Versatz ohne Bewegung weg
  else map?.easeTo({ ...target, animate: false });
};
const show = (animate: boolean) => {
  const place = props.places.find(({ id }) => id === props.selectedId);
  if (place) flyTo(place, place.approx ? APPROX_ZOOM : PLACE_ZOOM, animate);
  else showOverview(animate);
};

let ownMarker: Marker | undefined;
const showPosition = (point: { lat: number; lng: number }) => {
  if (!map) return;
  ownMarker?.remove();
  const element = document.createElement("div");
  element.className = "map-own";
  ownMarker = new library.Marker({ element })
    .setLngLat([point.lng, point.lat])
    .addTo(map);
  flyTo(point, 15);
};
defineExpose({ showPosition });

const toTiles = (service: string) => ({
  type: "raster" as const,
  tiles: [getTileUrl(service)],
  tileSize: 256,
  maxzoom: 19,
});
onMounted(async () => {
  isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    library = await import("maplibre-gl");
    if (isDestroyed) return;
    const [start] = props.places;
    map = new library.Map({
      container: container.value!,
      center: start ? [start.lng, start.lat] : [8.3, 51.84],
      zoom: 13,
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false, // steht auf der Seite, die Liste wuerde sie sonst verdecken
      style: {
        version: 8,
        sources: {
          satellite: toTiles("World_Imagery"),
          roads: toTiles("Reference/World_Transportation"),
          names: toTiles("Reference/World_Boundaries_and_Places"),
          // buffer: Flecken reichen weit ueber den Rand einer Kachel, sonst werden sie dort abgeschnitten
          games: { type: "geojson", data: getHeatData(), buffer: 256 },
        },
        layers: [
          { id: "satellite", type: "raster", source: "satellite" },
          {
            id: "roads",
            type: "raster",
            source: "roads",
            paint: { "raster-opacity": 0.7 },
          },
          { id: "names", type: "raster", source: "names" },
          {
            id: "heat",
            type: "heatmap",
            source: "games",
            paint: {
              "heatmap-weight": ["get", "heat"],
              // Ein einzelner Punkt erreicht hoechstens 0,4: Der Faktor bringt den meistgespielten Ort auf 1
              "heatmap-intensity": 2.5,
              "heatmap-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                9,
                ["+", 8, ["*", 10, ["get", "heat"]]],
                14,
                ["+", 20, ["*", 32, ["get", "heat"]]],
                18,
                ["+", 60, ["*", 90, ["get", "heat"]]],
              ],
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(255, 220, 90, 0)",
                0.15,
                "rgba(255, 215, 80, 0.4)",
                0.4,
                "rgba(255, 165, 60, 0.65)",
                0.7,
                "rgba(255, 90, 60, 0.75)",
                1,
                "rgba(255, 35, 65, 0.85)",
              ],
              // Nah dran soll man das Haus sehen
              "heatmap-opacity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                15,
                1,
                18,
                0.45,
              ],
            },
          },
        ],
      },
    });
  } catch {
    hasFailed.value = true; // z.B. ohne WebGL
    return;
  }
  map.touchZoomRotate.disableRotation();
  map.on("click", () => emit("select", null));
  map.on("move", updateLabels);
  updateMarkers();
  show(false);
});
onBeforeUnmount(() => {
  isDestroyed = true;
  map?.remove();
});

watch(
  () => props.places,
  () => {
    const update = () =>
      map?.getSource<GeoJSONSource>("games")?.setData(getHeatData());
    if (map?.isStyleLoaded()) update();
    else map?.once("load", update);
    updateMarkers();
  },
);
// Nach einer Auswahl aendert auch die Liste ihre Hoehe: dann einmal nachruecken, danach gehoert die Karte dem Nutzer
let followsPanel = false;
watch(
  () => props.selectedId,
  () => {
    updateMarkers();
    followsPanel = true;
    show(true);
  },
);
watch(
  () => props.padding,
  () => {
    if (!followsPanel) return;
    followsPanel = false;
    show(true);
  },
);
</script>

<template>
  <div class="MapCanvas">
    <div ref="container" class="container" />
    <p v-if="hasFailed" class="failed">
      Die Karte lässt sich auf diesem Gerät nicht anzeigen.
    </p>
  </div>
</template>

<style scoped>
.MapCanvas {
  /* Eigene Ebene: Der z-index der Marker gilt nur in der Karte, sonst laegen sie ueber der Liste */
  isolation: isolate;
  background: #2e3a2d;
}
.MapCanvas,
.container {
  width: 100%;
  height: 100%;
}
.failed {
  position: absolute;
  top: 30%;
  width: 100%;
  padding: 20px;
  color: white;
  text-align: center;
}
</style>

<!-- Marker entstehen ausserhalb des Templates, daher nicht scoped -->
<style>
.map-marker {
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: none;
}
.map-label {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--bp-surface);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
  color: var(--bp-text-strong);
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    Roboto,
    sans-serif;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  white-space: nowrap;
}
.map-dot {
  width: 14px;
  height: 14px;
  border: 2px solid white;
  border-radius: 50%;
  background: #1d1f23;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
}
.map-marker.is-selected {
  z-index: 2;
}
.map-marker.is-selected .map-label {
  background: var(--main-color);
  color: white;
}
.map-marker.is-selected .map-dot {
  background: var(--main-color);
}
.map-marker.is-quiet {
  z-index: 0;
}
.map-marker.is-quiet .map-label {
  visibility: hidden;
}
.map-own {
  width: 16px;
  height: 16px;
  border: 3px solid white;
  border-radius: 50%;
  background: #2f6fe4;
  box-shadow: 0 0 0 6px rgba(47, 111, 228, 0.3);
}
</style>
