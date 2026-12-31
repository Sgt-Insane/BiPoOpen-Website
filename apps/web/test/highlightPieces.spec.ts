import {
  createLiveState,
  type KnechtAction,
  type LiveGame,
} from "@bipo/shared";
import { expect, it } from "vitest";
import { createPiecePicker } from "../app/utils/highlightPieces";

const hit = (seconds: number, cup: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "hit",
  cup,
  time: seconds * 1000,
  clock: "server",
});
const miss = (seconds: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "miss",
  time: seconds * 1000,
  clock: "server",
});
const live = (
  actions: KnechtAction[],
  status: LiveGame["status"] = "live",
  id = "a",
) =>
  ({
    id,
    status,
    nextId: null,
    game: { sides: [{ players: [{}] }, { players: [{}] }] },
    state: { ...createLiveState(), startSide: 0, actions },
  }) as unknown as LiveGame;
const piece = (from: number, to: number) => ({
  from: from * 1000,
  to: to * 1000,
});

it("nimmt nur Stuecke mit wichtigen Szenen, jedes einmal", () => {
  const picker = createPiecePicker();
  picker.observe(live([miss(10)]));
  expect(picker.take(piece(4, 16))).toEqual([]);
  picker.observe(live([miss(10), miss(13), hit(30, 0)])); // erster Treffer
  expect(picker.take(piece(4, 16))).toEqual([]);
  expect(picker.take(piece(24, 36))).toEqual(["a"]);
  expect(picker.take(piece(24, 36))).toEqual([]);
});

it("laesst neu eingetragene Wuerfe weg, deren Zeit nicht mehr stimmt", () => {
  const picker = createPiecePicker();
  picker.observe(live([miss(10), hit(20, 0)]));
  picker.observe(live([miss(10)]));
  picker.observe(live([miss(10), hit(60, 1)]));
  expect(picker.take(piece(54, 66))).toEqual([]);
  // Behaelt der Knecht die alte Zeit, passt sie weiterhin
  picker.observe(live([miss(10), hit(20, 0)]));
  expect(picker.take(piece(14, 26))).toEqual(["a"]);
});

it("ist erst fertig, wenn das Spiel eingetragen und alles aufgenommen ist", () => {
  const picker = createPiecePicker();
  picker.observe(live([hit(20, 0)]));
  expect(picker.take(piece(10, 22))).toEqual(["a"]);
  expect(picker.takeFinished(99_000)).toEqual([]);
  picker.observe(live([hit(20, 0)], "done"));
  expect(picker.takeFinished(22_000)).toEqual([]);
  expect(picker.hasOpenGame()).toBe(true);
  expect(picker.takeFinished(32_000)).toEqual(["a"]);
  expect(picker.takeFinished(32_000)).toEqual([]);
  // Nichts hochgeladen: nichts zu melden
  picker.observe(live([hit(20, 0)], "done", "b"));
  expect(picker.takeFinished(32_000)).toEqual([]);
});
