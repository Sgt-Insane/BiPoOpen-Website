import {
  gameCreateSchema,
  getEventScore,
  replay,
  type KnechtAction,
} from "@bipo/shared";
import { describe, expect, it } from "vitest";
import { getKnechtStats } from "../app/utils/knechtStats";
import { toGameCreate } from "../app/utils/saveGame";
import { getTurnLabel } from "../app/utils/turnLabels";
import { createMatch } from "./match";

const trio = createMatch(["Anna", "Ben", "Cem"], ["Dana", "Emil", "Finn"]);
const time = 1_000_500;
const hit = (player: number, cup: number): KnechtAction => ({
  type: "throw",
  player,
  outcome: "hit",
  cup,
  time,
});
const miss = (player: number): KnechtAction => ({
  type: "throw",
  player,
  outcome: "miss",
  time,
});
const game = (actions: KnechtAction[]) => ({
  match: trio,
  startSide: 0 as const,
  actions,
});
const play = (actions: KnechtAction[]) => {
  const { state, error } = replay(
    { playerCounts: [3, 3], startTeamIndex: 0 },
    actions,
  );
  expect(error).toBeNull();
  return state;
};

describe("Spiel eintragen", () => {
  it("die API nimmt auch Drittel an, wenn ein eigener Becher für ein Dreierteam zählt", () => {
    const actions: KnechtAction[] = [
      hit(0, 4),
      { type: "ownCup", team: 1, player: 0, cups: [0], time },
    ];
    play(actions);
    const parsed = gameCreateSchema.parse(
      toGameCreate(game(actions), "Schiri"),
    );
    expect(parsed.sides[0].score).toBe(2);
    expect(
      parsed.sides[0].players.some(({ score }) => score! % 0.5 !== 0),
    ).toBe(true);
    expect(parsed.recording?.actions).toEqual(actions);
  });
  it("Endstand passt zu den Ereignissen", () => {
    const { sides, events } = toGameCreate(
      game([hit(0, 0), miss(1), hit(0, 3), hit(2, 5)]),
      null,
    );
    const score = [0, 0];
    for (const event of events!) {
      const { side, cups } = getEventScore(event);
      score[side]! += cups;
    }
    expect(sides.map((side) => side.score)).toEqual(score);
  });
});

describe("Anzeige im Spiel", () => {
  it("zaehlt je Spieler", () => {
    const stats = getKnechtStats(trio, play([hit(0, 0), miss(1)]));
    expect(
      stats
        .map(({ name, points, throws }) => [name, points, throws])
        .slice(0, 2),
    ).toEqual([
      ["Anna", 1, 1],
      ["Ben", 0, 1],
    ]);
  });
  it("beschreibt Wuerfe", () => {
    const { turns } = play([
      {
        type: "throw",
        player: 0,
        outcome: "miss",
        time,
        edge: { cup: 2, side: "vorne" },
      },
      { type: "trickshot", player: 1, catcher: 2, time },
      hit(2, 1),
    ]);
    expect(
      turns.map((turn, index) => getTurnLabel(turn, trio, turns[index - 1])),
    ).toEqual([
      "Verfehlt · Kante · Becher 3",
      "Verfehlt · Ball zurück bei Cem (Trickshot)",
      "Treffer · Trickshot",
    ]);
  });
});
