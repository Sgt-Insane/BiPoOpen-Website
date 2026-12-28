// Bildschirm-Helfer fuer den BiPo Knecht: Vollbild und Querformat (Schiedsrichter).
// Alles wird still ignoriert, wo der Browser es nicht unterstuetzt.

// force: auch im Entwicklungsmodus (Knopf im Menue); automatisch nur auf der echten Seite
export const enterFullscreen = (force = false) => {
  if ((import.meta.env.DEV && !force) || document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.().catch(() => {});
};

// iPhones kennen kein Vollbild fuer Webseiten: dort gibt es den Knopf nicht
export const isFullscreenSupported = () => !!document.fullscreenEnabled;
export const isFullscreen = () => !!document.fullscreenElement;

export const exitFullscreen = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};

// Querformat sperren klappt nur im Vollbild (Android). Sonst dreht der Knecht das Feld selbst.
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};

export const lockLandscape = () => {
  (screen.orientation as LockableOrientation | undefined)
    ?.lock?.("landscape")
    .catch(() => {});
};

export const unlockOrientation = () => {
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* nicht unterstuetzt */
  }
};
