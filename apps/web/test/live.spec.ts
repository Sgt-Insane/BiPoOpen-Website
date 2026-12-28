import type { Game, KnechtAction, LiveGame } from "@bipo/shared";
import { expect, it } from "vitest";
import { getLiveView } from "../app/utils/live";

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
    minute: null,
    lastThrow: null,
  });
  expect(view({ actions: [hit(0, 4)] })).toMatchObject({
    phase: "Anna & Ben werfen",
    minute: 5,
    lastThrow: "Anna: Treffer",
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
