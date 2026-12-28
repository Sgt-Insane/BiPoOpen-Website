import type { KnechtAction, LiveGame } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  createRecordingLog,
  type RecordingInfo,
} from "../app/utils/recordingLog";

const side = (name: string) => ({
  team: null,
  score: 0,
  players: [{ player: { id: name, name, slug: "", imageId: null }, score: 0 }],
});
const device = (id: string) => ({
  id,
  name: id,
  side: null,
  position: null,
  joinedAt: new Date(1),
});
const hit = (cup: number, time: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "hit",
  cup,
  time,
});
const miss = (time: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "miss",
  time,
});
const gameWith = (
  actions: KnechtAction[],
  state: Partial<LiveGame["state"]> = {},
  devices = [device("x")],
  id = "g",
) =>
  ({
    id,
    game: { sides: [side("Anna"), side("Ben")] },
    version: actions.length,
    status: "live",
    devices,
    state: { startSide: 0, startedAt: new Date(1), actions, ...state },
  }) as unknown as LiveGame;
const info: RecordingInfo = {
  startedAt: 100_000,
  startEventAt: 100_500,
  clock: { offsetMs: null, errorMs: null, synced: false },
  endedAt: 200_000,
  video: {
    file: "v.mp4",
    mimeType: "video/mp4",
    width: 1920,
    height: 1080,
    frameRate: 60,
  },
  camera: {
    label: "Rückkamera",
    zoom: 1,
    exposureTime: null,
    iso: null,
    focusLocked: false,
  },
  leftTeam: 0,
  interruptions: [],
};

describe("Aufnahme: Wuerfe im Video finden", () => {
  it("gleicht verschieden gehende Uhren ueber die schnellste Uebertragung aus", () => {
    const log = createRecordingLog();
    // Das eintragende Handy geht 50 s nach
    const actions = [miss(60_000), miss(65_000), hit(4, 70_000)];
    log.observe(gameWith([]), 100_000);
    log.observe(gameWith(actions.slice(0, 1)), 110_900);
    log.observe(gameWith(actions.slice(0, 2)), 115_100);
    log.observe(gameWith(actions), 124_000);
    const game = log.build(info).games[0]!;
    expect(game.clockOffsetMs).toBe(50_100);
    expect(game.actions.map((action) => action.videoSeconds)).toEqual([
      10.1, 15.1, 20.1,
    ]);
  });

  it("nennt Team, Spieler und die Becher vor dem Wurf", () => {
    const log = createRecordingLog();
    log.observe(gameWith([]), 100_000);
    log.observe(gameWith([hit(4, 1), miss(2), hit(0, 3)]), 101_000);
    const { actions } = log.build(info).games[0]!;
    expect(actions.map((action) => [action.team, action.playerName])).toEqual([
      [0, "Anna"],
      [0, "Anna"],
      [1, "Ben"],
    ]);
    expect(actions[1]!.pendingCups).toEqual([4]);
    expect(actions[1]!.standingCups).not.toContain(4);
    expect(actions[2]!.standingCups).toHaveLength(10);
  });

  it("laesst Wuerfe vor dem Start und zurueckgenommene Wuerfe weg", () => {
    const log = createRecordingLog();
    log.observe(gameWith([miss(90_000)]), 100_000);
    log.observe(gameWith([miss(90_000), hit(1, 110_000)]), 110_100);
    log.observe(gameWith([miss(90_000)]), 112_000);
    log.observe(gameWith([miss(90_000), hit(2, 113_000)]), 113_100);
    const { actions, undone } = log.build(info).games[0]!;
    expect(actions.map((action) => action.videoSeconds)).toEqual([null, 13.1]);
    // Der zurueckgenommene bleibt als Zeitpunkt erhalten: Dort ist keine Szene ohne Wurf
    expect(undone).toEqual([
      { type: "throw", time: 110_000, videoSeconds: 10.1 },
    ]);
    expect(actions[1]!).toMatchObject({ cup: 2 });
  });

  it("nimmt mit mehreren Handys die Ankunftszeit", () => {
    const log = createRecordingLog();
    const devices = [device("x"), device("y")];
    log.observe(gameWith([], {}, devices), 100_000);
    log.observe(gameWith([miss(500_000)], {}, devices), 110_000);
    log.observe(gameWith([miss(500_000), miss(20_000)], {}, devices), 120_000);
    const game = log.build(info).games[0]!;
    expect(game.clockOffsetMs).toBeNull();
    expect(game.actions.map((action) => action.videoSeconds)).toEqual([10, 20]);
  });

  it("bleibt bei einem wiederholten Anwurf beim selben Spiel", () => {
    const log = createRecordingLog();
    log.observe(gameWith([]), 100_000);
    log.observe(gameWith([miss(110_000)]), 110_000);
    log.observe(gameWith([], { startSide: null }), 111_000);
    log.observe(gameWith([miss(120_000)], { startedAt: new Date(2) }), 120_000);
    expect(log.build(info).games.map((game) => game.actions[0]!.time)).toEqual([
      120_000,
    ]);
  });

  // Kamera-Handy: Seine Uhr geht 5 s nach (Serverzeit = Uhrzeit + 5000)
  const synced = { offsetMs: 5000, errorMs: 20, synced: true };
  const onServer = (action: KnechtAction): KnechtAction => ({
    ...action,
    clock: "server",
  });
  const devices = [device("x"), device("y")];
  const getTimes = (
    log: ReturnType<typeof createRecordingLog>,
    recording: RecordingInfo,
  ) =>
    log
      .build(recording)
      .games[0]!.actions.map(({ timeSource, videoSeconds }) => [
        timeSource,
        videoSeconds,
      ]);

  it("findet mit abgeglichenen Uhren auch bei mehreren Handys die genaue Videozeit", () => {
    const log = createRecordingLog();
    const actions = [miss(104_000), miss(115_000), miss(125_250)].map(onServer);
    // Der erste Wurf war vor der Aufnahme. Die anderen kommen verschieden spaet an
    log.observe(gameWith(actions.slice(0, 1), {}, devices), 100_000);
    log.observe(gameWith(actions.slice(0, 2), {}, devices), 112_000);
    log.observe(gameWith(actions, {}, devices), 121_000);
    expect(getTimes(log, { ...info, clock: synced })).toEqual([
      ["server", null],
      ["server", 10],
      ["server", 20.25],
    ]);
  });

  it("schaetzt ohne Abgleich des Kamera-Handys eine gemeinsame Uhr fuer alle abgeglichenen Handys", () => {
    const log = createRecordingLog();
    const actions = [miss(115_000), miss(125_000)].map(onServer);
    log.observe(gameWith([], {}, devices), 100_000);
    log.observe(gameWith(actions.slice(0, 1), {}, devices), 110_100);
    log.observe(gameWith(actions, {}, devices), 123_000);
    expect(getTimes(log, info)).toEqual([
      ["estimated", 10.1],
      ["estimated", 20.1],
    ]);
  });

  it("nimmt nur fuer das Handy ohne Abgleich die Ankunftszeit", () => {
    const log = createRecordingLog();
    const first = onServer(miss(115_000));
    log.observe(gameWith([], {}, devices), 100_000);
    log.observe(gameWith([first], {}, devices), 111_000);
    log.observe(
      gameWith([first, { ...miss(999_000), clock: "local" }], {}, devices),
      120_000,
    );
    expect(getTimes(log, { ...info, clock: synced })).toEqual([
      ["server", 10],
      ["arrival", 20],
    ]);
  });

  it("schreibt bei einer Revanche unter neuer Kennung ein zweites Spiel", () => {
    const log = createRecordingLog();
    log.observe(gameWith([]), 100_000);
    log.observe(
      gameWith([{ type: "deathcup", player: 0, time: 110_000 }]),
      110_000,
    );
    log.observe(gameWith([], { startSide: null }, undefined, "h"), 112_000);
    log.observe(gameWith([miss(120_000)], {}, undefined, "h"), 120_000);
    expect(log.build(info).games.map(({ liveId }) => liveId)).toEqual([
      "g",
      "h",
    ]);
  });
});
