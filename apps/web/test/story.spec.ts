import type { GameEvent } from "@bipo/shared";
import { expect, it } from "vitest";
import {
  getCoverCrop,
  getStoryData,
  type StoryGame,
} from "../../../packages/ui/app/utils/story";

const START = Date.UTC(2026, 11, 28, 20);
const player = (name: string, score: number) => ({
  player: { id: name, name, slug: "", imageId: null },
  score,
});
const hit = (side: 0 | 1, position: number, cupIndex: number) =>
  ({
    type: "hit",
    side,
    position,
    data: { cupIndex },
    time: new Date(START),
  }) as GameEvent;
const game = (extra: Partial<StoryGame> = {}): StoryGame => ({
  cupColors: ["#111111", "#222222"],
  playedAt: new Date(START),
  endedAt: new Date(START + 95_000),
  events: [hit(0, 0, 1), hit(0, 1, 2), hit(1, 0, 1)],
  sides: [
    {
      team: null,
      score: 2,
      players: [player("Anna Alt", 1), player("Ben Bunt", 1)],
    },
    { team: null, score: 1, players: [player("Cem Blau", 1)] },
  ],
  ...extra,
});

it("fasst ein Spiel fuer das Story-Bild zusammen", () => {
  const data = getStoryData(
    game({ elo: [[{ playerId: "Anna Alt", rating: 1010, delta: 10 }], []] }),
  );
  expect(data).toMatchObject({
    winner: 0,
    result: "Anna Alt & Ben Bunt gewinnen  ·  1:35 min",
    date: "28.12.2026",
    sides: [
      { color: "#111111", score: "2" },
      { name: "Cem Blau", score: "1" },
    ],
  });
  expect(data.players).toMatchObject([
    {
      side: 0,
      name: "Anna Alt",
      hits: 1,
      throws: 1,
      accuracy: 100,
      eloDelta: 10,
    },
    { name: "Ben Bunt", eloDelta: null },
    { side: 1, name: "Cem Blau" },
  ]);
});

it("kommt ohne Sieger, Zeit und Elo aus", () => {
  const [first, second] = game().sides;
  expect(
    getStoryData(
      game({
        playedAt: null,
        endedAt: null,
        sides: [
          { ...first, score: 1.5 },
          { ...second, score: 1.5 },
        ],
      }),
    ),
  ).toMatchObject({
    winner: null,
    result: "Unentschieden",
    date: "",
    sides: [{ score: "1,5" }, {}],
  });
});

it("schneidet ein Foto mittig auf das Story-Format zu", () => {
  expect(getCoverCrop(4000, 1920)).toEqual({
    x: 1460,
    y: 0,
    width: 1080,
    height: 1920,
  });
  expect(getCoverCrop(540, 1960)).toEqual({
    x: 0,
    y: 500,
    width: 540,
    height: 960,
  });
  expect(getCoverCrop(2160, 3840)).toEqual({
    x: 0,
    y: 0,
    width: 2160,
    height: 3840,
  });
});
