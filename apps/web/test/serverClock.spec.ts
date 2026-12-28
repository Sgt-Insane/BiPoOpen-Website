import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Module werden frisch geladen, das dauert auf einem ausgelasteten Rechner laenger
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Serveruhr geht 10 Minuten vor. delays: Laufzeit je Anfrage, die Antwort entsteht genau in der Mitte
const AHEAD = 600_000;
const HOUR = 3_600_000;
let delays: number[] = [];
let extra = 0;

const load = () => {
  vi.resetModules();
  return import("../../../packages/ui/app/utils/serverClock");
};
const sync = async (clock: Awaited<ReturnType<typeof load>>) => {
  const result = clock.syncServerClock();
  await vi.runAllTimersAsync();
  return result;
};
const answerWith = (offset: number) =>
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({ time: Date.now() + offset }),
  }));

describe("Gemeinsame Uhr", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date", "performance", "setTimeout", "clearTimeout"],
      now: 1_800_000_000_000,
    });
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    delays = [];
    extra = 0;
    vi.stubGlobal("fetch", async () => {
      const delay = delays.shift();
      if (delay === undefined) throw new Error("offline");
      await new Promise((resolve) => setTimeout(resolve, delay / 2 + extra));
      const time = Date.now() + AHEAD;
      await new Promise((resolve) => setTimeout(resolve, delay / 2));
      return { ok: true, json: async () => ({ time }) };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("nimmt die schnellste Anfrage", async () => {
    const clock = await load();
    delays = [900, 300, 40, 500, 200];
    expect(await sync(clock)).toBe(true);
    expect(clock.getServerClock()).toEqual({
      offsetMs: AHEAD,
      errorMs: 20,
      synced: true,
    });
    expect(clock.serverNow()).toBe(Date.now() + AHEAD);
  });

  it("bleibt ohne Verbindung bei der Uhr des Handys und sagt es", async () => {
    const clock = await load();
    expect(await sync(clock)).toBe(false);
    expect(clock.getServerClock().synced).toBe(false);
    expect(clock.nextActionTime()).toEqual({
      time: Date.now(),
      clock: "local",
    });
  });

  it("gilt bei sehr langsamem Netz nicht als abgeglichen", async () => {
    const clock = await load();
    delays = [3000];
    await sync(clock);
    expect(clock.getServerClock().synced).toBe(false);
    expect(clock.nextActionTime().clock).toBe("local");
  });

  it("behaelt den guten Wert bei langsamer Anfrage, erkennt aber eine umgestellte Uhr", async () => {
    const clock = await load();
    delays = [40];
    await sync(clock);
    delays = [1000];
    extra = 200;
    await sync(clock);
    expect(clock.getServerClock().offsetMs).toBe(AHEAD);
    // Uhr des Handys eine Stunde vorgestellt
    vi.setSystemTime(Date.now() + HOUR);
    answerWith(AHEAD - HOUR);
    await sync(clock);
    expect(clock.getServerClock().offsetMs).toBe(AHEAD - HOUR);
  });

  it("merkt sich den Abgleich ueber das Neuladen", async () => {
    const first = await load();
    delays = [40];
    await sync(first);
    const { time } = first.nextActionTime();
    const second = await load();
    expect(second.getServerClock().synced).toBe(true);
    expect(second.nextActionTime()).toEqual({
      time: time + 1,
      clock: "server",
    });
  });

  it("vergibt aufsteigende, eindeutige Zeiten", async () => {
    const clock = await load();
    delays = [40];
    await sync(clock);
    const now = clock.serverNow();
    const times = [1, 2, 3].map(
      () => clock.nextActionTime((time) => time === now + 1).time,
    );
    expect(times).toEqual([now, now + 2, now + 3]);
  });

  it("springt mitten im Spiel nicht zurueck, wenn die Uhr des Handys vorging", async () => {
    const clock = await load();
    answerWith(-HOUR);
    const before = clock.nextActionTime();
    await sync(clock);
    vi.advanceTimersByTime(5000);
    expect(clock.nextActionTime()).toEqual({
      time: before.time + 5000,
      clock: "local",
    });
    // Naechstes Spiel: gemeinsame Uhr
    clock.resetActionTimes();
    expect(clock.nextActionTime()).toEqual({
      time: Date.now() - HOUR,
      clock: "server",
    });
  });

  it("rechnet den Moment der Beruehrung um, nicht den des Eintrags", async () => {
    const clock = await load();
    answerWith(AHEAD);
    await sync(clock);
    const touched = Date.now();
    vi.advanceTimersByTime(2000);
    expect(clock.nextActionTime(() => false, touched)).toEqual({
      time: touched + AHEAD,
      clock: "server",
    });
    expect(clock.toDeviceTime(touched + AHEAD)).toBe(touched);
  });
});
