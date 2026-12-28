import { onBeforeUnmount, onMounted } from "vue";
import { readSetting, writeSetting } from "./settings";

// Gemeinsame Uhr: Jedes Handy schaetzt, wie weit seine Uhr von der des Servers abweicht. Alle Zeiten im Spiel sind
// dadurch zwischen den Handys und mit dem Video vergleichbar.
//
// Abgleich: ein paar kurze Anfragen, die schnellste zaehlt. Die Serverzeit gilt fuer die Mitte zwischen Senden und
// Empfangen, der Fehler ist hoechstens die halbe Laufzeit. Der Wert wird gemerkt und regelmaessig erneuert.
// Ohne Verbindung gilt die Uhr des Handys, die Aktion traegt dann clock: "local".

export type ActionClock = "server" | "local";
export type ServerClock = {
  offsetMs: number | null; // Serverzeit minus Uhrzeit dieses Handys, null: noch nie abgeglichen
  errorMs: number | null; // so weit kann der Wert hoechstens danebenliegen (mit Gangabweichung seit dem Abgleich)
  synced: boolean; // genau genug fuer die gemeinsame Zeitachse
};

type Sample = { offset: number; rtt: number; at: number }; // at: Uhrzeit dieses Handys

const STORAGE_KEY = "bipo_server_clock";
const SAMPLES = 5;
const TIMEOUT_MS = 4000;
const REPEAT_MS = 5 * 60 * 1000;
const RETRY_MS = 30 * 1000; // nach einem Fehlschlag, solange es noch keinen Abgleich gibt
const DRIFT = 50e-6; // so stark laufen Handy-Uhren hoechstens auseinander (0,2 s je Stunde)
const MAX_ERROR_MS = 500;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

let sample: Sample | null = null;
let lastActionTime = 0;

const load = () => {
  try {
    const stored = JSON.parse(readSetting(STORAGE_KEY) ?? "null") as {
      sample?: Sample;
      last?: number;
    } | null;
    const age = Date.now() - (stored?.sample?.at ?? 0);
    if (
      stored?.sample &&
      [stored.sample.offset, stored.sample.rtt].every(Number.isFinite) &&
      age >= 0 &&
      age < MAX_AGE_MS
    )
      sample = stored.sample;
    if (Number.isFinite(stored?.last)) lastActionTime = stored!.last!;
  } catch {
    /* beim naechsten Abgleich neu */
  }
};
const store = () =>
  writeSetting(STORAGE_KEY, JSON.stringify({ sample, last: lastActionTime }));
load();

const getError = ({ rtt, at }: Sample) =>
  rtt / 2 + Math.abs(Date.now() - at) * DRIFT;

export const getServerClock = (): ServerClock =>
  sample
    ? {
        offsetMs: Math.round(sample.offset),
        errorMs: Math.round(getError(sample)),
        synced: getError(sample) <= MAX_ERROR_MS,
      }
    : { offsetMs: null, errorMs: null, synced: false };

// Aktuelle Serverzeit, ohne Abgleich die Uhrzeit dieses Handys
export const toServerTime = (time: number) =>
  Math.round(time + (sample?.offset ?? 0));
export const toDeviceTime = (time: number) =>
  Math.round(time - (sample?.offset ?? 0));
export const serverNow = () => toServerTime(Date.now());

const measure = async (): Promise<Sample> => {
  const sentAt = Date.now();
  const started = performance.now();
  const response = await fetch("/api/health", {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const rtt = performance.now() - started;
  const time = response.ok
    ? ((await response.json()) as { time?: unknown }).time
    : null;
  if (typeof time !== "number") throw new Error("Keine Serverzeit");
  return { offset: time - (sentAt + rtt / 2), rtt, at: sentAt + rtt };
};

let running: Promise<boolean> | null = null;
export const syncServerClock = () =>
  (running ??= (async () => {
    const samples: Sample[] = [];
    for (let attempt = 0; attempt < SAMPLES; attempt++) {
      try {
        samples.push(await measure());
      } catch {
        break;
      }
    }
    if (!samples.length) return false;
    const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    // Ein schlechtes Netz verdraengt keinen guten Wert, ausser die Uhr des Handys wurde inzwischen gestellt
    if (
      !sample ||
      getError(best) <= getError(sample) ||
      Math.abs(best.offset - sample.offset) > getError(best) + getError(sample)
    )
      sample = best;
    store();
    return true;
  })().finally(() => {
    running = null;
  }));

// ─── Zeitstempel der Aktionen ───
// Auf einem Handy immer aufsteigend und im ganzen Spiel eindeutig, die Zeit ist zugleich der Schluessel einer Aktion.
// Kommt der erste Abgleich mitten im Spiel und die Uhr ging bisher vor, bleibt es bei der Uhr des Handys: Sonst
// laegen neue Wuerfe vor den alten.
const JITTER_MS = 500;
// at: Moment der Aktion nach der Uhr dieses Handys (z.B. Finger beruehrt das Feld)
export const nextActionTime = (
  isTaken: (time: number) => boolean = () => false,
  at = Date.now(),
): { time: number; clock: ActionClock } => {
  const isServer = !!sample && serverNow() > lastActionTime - JITTER_MS;
  let time = Math.max(isServer ? toServerTime(at) : at, lastActionTime + 1);
  while (isTaken(time)) time++;
  lastActionTime = time;
  store();
  return {
    time,
    clock: isServer && getServerClock().synced ? "server" : "local",
  };
};
// Neues Spiel: Die Reihenfolge beginnt von vorn
export const resetActionTimes = () => {
  lastActionTime = 0;
};

// Solange die Seite offen ist, abgeglichen halten (auch wieder nach Standby oder Funkloch)
export const useServerClock = () => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isAlive = false;
  const run = async () => {
    clearTimeout(timer);
    const isSynced = await syncServerClock();
    if (!isAlive) return;
    clearTimeout(timer);
    timer = setTimeout(run, isSynced || sample ? REPEAT_MS : RETRY_MS);
  };
  const onVisible = () => {
    if (!document.hidden) void run();
  };
  onMounted(() => {
    isAlive = true;
    void run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", run);
  });
  onBeforeUnmount(() => {
    isAlive = false;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", run);
  });
};
