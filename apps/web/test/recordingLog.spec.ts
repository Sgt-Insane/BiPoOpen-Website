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
    const { actions } = log.build(info).games[0]!;
    expect(actions.map((action) => action.videoSeconds)).toEqual([null, 13.1]);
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

  it("behaelt bei einer Revanche das fertige Spiel, aber kein zurueckgesetztes", () => {
    const log = createRecordingLog();
    const finished: KnechtAction[] = [
      { type: "deathcup", player: 0, time: 110_000 },
    ];
    log.observe(gameWith([]), 100_000);
    log.observe(gameWith(finished), 110_000);
    log.observe(gameWith([], { startSide: null }), 115_000);
    log.observe(gameWith([], { startedAt: new Date(2) }), 116_000);
    log.observe(gameWith([miss(120_000)], { startedAt: new Date(2) }), 120_000);
    expect(log.build(info).games.map((game) => game.actions.length)).toEqual([
      1, 1,
    ]);

    // Zurueck bis vor den Anwurf: kein eigenes Spiel
    const reset = createRecordingLog();
    reset.observe(gameWith([]), 100_000);
    reset.observe(gameWith([miss(110_000)]), 110_000);
    reset.observe(gameWith([], { startSide: null }), 111_000);
    reset.observe(
      gameWith([miss(120_000)], { startedAt: new Date(2) }),
      120_000,
    );
    expect(
      reset.build(info).games.map((game) => game.actions[0]!.time),
    ).toEqual([120_000]);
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
