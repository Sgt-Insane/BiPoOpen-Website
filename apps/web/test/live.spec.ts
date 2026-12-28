import {
  getStandingCups,
  replay,
  type Game,
  type KnechtAction,
  type LiveGame,
} from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  getLiveMatchFormation,
  getLiveView,
  getRackFormation,
} from "../app/utils/live";

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 28, 20);
const hit = (player: number, cup: number): KnechtAction => ({
  type: "throw",
  player,
  outcome: "hit",
  cup,
  time: START + MINUTE,
});
const miss = (player: number): KnechtAction => ({
  type: "throw",
  player,
  outcome: "miss",
  time: START + MINUTE,
});
const side = (...names: string[]) => ({
  team: null,
  score: 0,
  players: names.map((name) => ({
    player: { id: name, name, slug: "", imageId: null },
    score: 0,
  })),
});
const view = (state: Partial<LiveGame["state"]>) =>
  getLiveView(
    {
      game: {
        cupColors: [],
        playedAt: null,
        sides: [side("Anna Alt", "Ben Bunt"), side("Cem Blau")],
      } as unknown as Game,
      state: {
        startSide: 0,
        startedAt: new Date(START),
        cupColors: [],
        actions: [],
        isPaused: false,
        pausedBy: null,
        readyDeviceIds: [],
        ...state,
      },
    } as LiveGame,
    START + 5.5 * MINUTE,
  );

it("beschreibt den Stand eines laufenden Spiels", () => {
  expect(view({ startSide: null })).toMatchObject({
    phase: "Gleich geht es los",
    standing: null,
    minute: null,
    lastThrow: null,
  });
  expect(view({ actions: [hit(0, 4)] })).toMatchObject({
    phase: "Anna & Ben werfen",
    minute: 5,
    lastThrow: "Anna: Treffer",
    standing: [10, 9],
    isOver: false,
  });
  const next = view({ actions: [hit(0, 4), miss(1)] });
  expect(next.phase).toBe("Cem wirft");
  expect(next.game.sides.map(({ score }) => score)).toEqual([1, 0]);
  expect(
    view({ actions: [hit(0, 4)], isPaused: true, pausedBy: "Ben" }).phase,
  ).toBe("Pausiert von Ben");
});

it("zeigt nach dem letzten Becher den Sieger", () => {
  const { isOver, phase, minute } = view({
    actions: [{ type: "deathcup", player: 0, time: START + 3 * MINUTE }],
  });
  expect({ isOver, phase, minute }).toEqual({
    isOver: true,
    phase: "Anna & Ben gewinnen",
    minute: 3,
  });
});

// 1 gegen 1: Team 1 trifft die Becher der Reihe nach, je Zug einen, alles andere geht daneben
const play = (cups: number[]) => {
  const actions: KnechtAction[] = [];
  const state = () =>
    replay({ playerCounts: [1, 1], startTeamIndex: 0 }, actions).state;
  const add = (action: KnechtAction) =>
    actions.push({ ...action, time: actions.length } as KnechtAction);
  for (const cup of cups) {
    while (state().activeTeamIndex !== 0 || state().round.ballsDone !== 0)
      add(miss(0));
    add(hit(0, cup));
    add(miss(0));
  }
  while (state().activeTeamIndex !== 0) add(miss(0));
  return { actions, state };
};

describe("Stellung auf der Live-Seite", () => {
  it("nennt die Stellung, solange die Becher so stehen", () => {
    expect(getRackFormation(play([]).state(), 1)).toBeNull();
    expect(getRackFormation(play([4]).state(), 1)?.name).toBe(
      "Arschlochbecher",
    );
    expect(getRackFormation(play([4]).state(), 0)).toBeNull();
    expect(getRackFormation(play([4, 0]).state(), 1)).toBeNull();
  });

  it("nennt die Merkel-Raute nur geworfen, nicht nach dem Re-Rack", () => {
    const thrown = play([3, 5, 6, 7, 8, 9]).state();
    expect(getRackFormation(thrown, 1)?.name).toBe("Merkel-Raute");
    const game = play([0, 1, 2, 3, 4, 5]);
    expect(getRackFormation(game.state(), 1)?.name).toBe("Berliner Mauer");
    game.actions.push({ type: "reRack", time: 999 });
    expect(getStandingCups(game.state().racks[1])).toEqual([0, 1, 2, 4]);
    expect(getRackFormation(game.state(), 1)).toBeNull();
  });

  it("nennt Mirror Match nicht direkt nach einem Re-Rack", () => {
    const base = play([]).state();
    const state = {
      ...base,
      racks: base.racks.map((rack) => ({
        ...rack,
        hit: [3, 4, 5, 6, 7, 8, 9],
      })) as typeof base.racks,
    };
    expect(getLiveMatchFormation(state)).toBe("mirror-match");
    expect(
      getLiveMatchFormation({
        ...state,
        markers: [{ kind: "reRack", teamIndex: 0, afterTurnIndex: 0, time: 0 }],
      }),
    ).toBeNull();
  });
});
