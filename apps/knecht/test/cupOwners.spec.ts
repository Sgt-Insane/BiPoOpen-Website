import { describe, expect, it } from "vitest";
import {
  applyAction,
  createInitialState,
  type KnechtAction,
} from "@bipo/shared";
import {
  getCupOwners,
  getDrinkText,
} from "../../../packages/ui/app/utils/knechtCupOwners";

const play = (
  playerCounts: [number, number],
  actions: Omit<KnechtAction, "time">[],
) => {
  let state = createInitialState({ playerCounts, startTeamIndex: 0 });
  actions.forEach((action, index) => {
    state = applyAction(state, {
      ...action,
      time: 1000 + index,
    } as KnechtAction);
  });
  return state;
};
const hit = (player: number, cup: number) =>
  ({
    type: "throw",
    player,
    outcome: "hit",
    cup,
    bouncer: false,
    extraCups: [],
  }) as const;
const miss = (player: number) =>
  ({ type: "throw", player, outcome: "miss" }) as const;

describe("Becher: Werfer und Trinker", () => {
  it("merkt sich den Werfer auf dem Platz des Bechers", () => {
    const state = play([2, 2], [hit(1, 3), miss(0)]);
    const owners = getCupOwners(state);
    expect(owners.racks[1].get(3)?.thrower).toEqual({
      teamIndex: 0,
      playerIndex: 1,
    });
  });

  it("laesst im getroffenen Team abwechselnd trinken, beginnend mit dem ersten Werfer", () => {
    // Team 1 wirft im eigenen Zug mit Spieler 1 zuerst - der trinkt den ersten Becher
    const state = play(
      [2, 2],
      [
        hit(0, 0),
        miss(1),
        miss(1),
        miss(0),
        hit(0, 1),
        miss(1),
        miss(1),
        miss(0),
        hit(1, 2),
        miss(0),
      ],
    );
    const drinkers = getCupOwners(state)
      .removals.filter((removal) => removal.rackTeam === 1)
      .map((removal) => removal.drinker);
    expect(drinkers).toEqual([1, 0, 1]);
  });

  it("behaelt nach einem Re-Rack alle Werfer auf den freien Feldern", () => {
    // Team 0 raeumt 1-4 ab (Spieler 0, 1, 0, 1), dann Re-Rack: 6 Becher stehen vorne (Felder 0-5)
    const state = play(
      [2, 2],
      [
        hit(0, 0),
        miss(1),
        miss(0),
        miss(1),
        hit(1, 1),
        miss(0),
        miss(0),
        miss(1),
        hit(0, 2),
        miss(1),
        miss(0),
        miss(1),
        hit(1, 3),
        miss(0),
        miss(0),
        miss(1),
        { type: "reRack" },
      ],
    );
    const rack = getCupOwners(state).racks[1];
    // Die Felder 0-3 sind wieder besetzt, die vier Werfer stehen auf den freien Feldern 6-9
    expect([...rack.keys()].sort()).toEqual([6, 7, 8, 9]);
    expect([...rack.values()].map((removal) => removal.cup).sort()).toEqual([
      0, 1, 2, 3,
    ]);
  });

  it("nennt im Hinweis immer die Namen der Trinker", () => {
    expect(getDrinkText(["Janine"])).toBe("Janine trinkt den Becher");
    expect(getDrinkText(["Janine", "Janine"])).toBe("Janine trinkt 2 Becher");
    expect(getDrinkText(["Janine", "Simon", "Janine"])).toBe(
      "Janine & Simon trinken 3 Becher",
    );
  });
});
