// Einstellungen der Kamera (Zoom, Belichtung, Fokus). Was davon geht, haengt von Handy und Browser ab: Android meist
// alles, iPhone hoechstens der Zoom. Weitwinkel ist je nach Handy ein Zoom unter 1 oder eine eigene Kamera in der Auswahl.
// Die Typen fehlen in den DOM-Typen (Erweiterung "Image Capture").

export type ControlRange = { min: number; max: number; step: number };
type Capabilities = {
  zoom?: Partial<ControlRange>;
  exposureMode?: string[];
  exposureTime?: Partial<ControlRange>;
  iso?: Partial<ControlRange>;
  focusMode?: string[];
};
type ControlSettings = {
  zoom?: number;
  exposureMode?: string;
  exposureTime?: number;
  iso?: number;
  focusMode?: string;
  focusDistance?: number;
};

export type CameraControls = {
  zoom: ControlRange | null;
  exposureTimes: number[]; // waehlbare Belichtungszeiten in 100 µs, leer = nur automatisch
  iso: ControlRange | null;
  focusLock: boolean;
};
// exposureTime null = automatisch
export type ControlValues = {
  zoom: number | null;
  exposureTime: number | null;
  iso: number | null;
  focusLocked: boolean;
};

// 1/60 bis 1/1000 s: je kuerzer, desto weniger verwischt der Ball, desto mehr Licht braucht es
const EXPOSURE_TIMES = [60, 125, 250, 500, 1000].map((part) => 10000 / part);

const toRange = (range?: Partial<ControlRange>): ControlRange | null =>
  range?.min !== undefined && range.max !== undefined && range.max > range.min
    ? {
        min: range.min,
        max: range.max,
        step: range.step || (range.max - range.min) / 100,
      }
    : null;

export const readControls = (
  track: MediaStreamTrack,
): { controls: CameraControls; values: ControlValues } => {
  const capabilities = (track.getCapabilities?.() ?? {}) as Capabilities;
  const settings = track.getSettings() as ControlSettings;
  const zoom = toRange(capabilities.zoom);
  const time = capabilities.exposureMode?.includes("manual")
    ? toRange(capabilities.exposureTime)
    : null;
  const exposureTimes = time
    ? EXPOSURE_TIMES.filter((value) => value >= time.min && value <= time.max)
    : [];
  const iso = exposureTimes.length ? toRange(capabilities.iso) : null;
  return {
    controls: {
      zoom,
      exposureTimes,
      iso,
      focusLock:
        !!capabilities.focusMode?.includes("manual") &&
        capabilities.focusMode.includes("continuous"),
    },
    values: {
      zoom: zoom ? (settings.zoom ?? zoom.min) : null,
      exposureTime: null,
      iso: iso ? (settings.iso ?? iso.min) : null,
      focusLocked: false,
    },
  };
};

export const toConstraints = (
  controls: CameraControls,
  values: ControlValues,
  settings: ControlSettings,
) => ({
  ...(controls.zoom && values.zoom !== null && { zoom: values.zoom }),
  ...(controls.exposureTimes.length &&
    (values.exposureTime === null
      ? { exposureMode: "continuous" }
      : {
          exposureMode: "manual",
          exposureTime: values.exposureTime,
          ...(controls.iso && values.iso !== null && { iso: values.iso }),
        })),
  ...(controls.focusLock &&
    (values.focusLocked
      ? // Auf der jetzigen Entfernung festhalten
        {
          focusMode: "manual",
          ...(settings.focusDistance !== undefined && {
            focusDistance: settings.focusDistance,
          }),
        }
      : { focusMode: "continuous" })),
});

// base: Aufloesung und Bildrate. Chrome erlaubt sie nicht zusammen mit Zoom & Co. und behaelt sie von sich aus.
// Stellt ein anderer Browser dabei die Aufloesung um, bekommt er beides zusammen.
export const applyControls = async (
  track: MediaStreamTrack,
  controls: CameraControls,
  values: ControlValues,
  base: MediaTrackConstraints,
) => {
  const before = track.getSettings();
  const advanced = [
    toConstraints(
      controls,
      values,
      before as ControlSettings,
    ) as MediaTrackConstraintSet,
  ];
  await track.applyConstraints({ advanced });
  const after = track.getSettings();
  if (
    after.width !== before.width ||
    after.height !== before.height ||
    after.frameRate !== before.frameRate
  )
    await track.applyConstraints({ ...base, advanced });
};
