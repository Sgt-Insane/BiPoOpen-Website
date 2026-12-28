import type { GameEvent } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  buildCupChart,
  CUP_CHART,
  getCupMoments,
  getVisits,
} from "../../../packages/ui/app/utils/cupChart";
import {
  getShortNames,
  getThrowLog,
  type ThrowGame,
  type ThrowRow,
} from "../../../packages/ui/app/utils/gameThrows";

const event = (
  type: GameEvent["type"],
  side: 0 | 1,
  position: number | null,
  second: number,
  data: object = {},
) =>
  ({ type, side, position, data, time: new Date(second * 1000) }) as GameEvent;
const hit = (side: 0 | 1, position: number, second: number, cupIndex: number) =>
  event("hit", side, position, second, { cupIndex });
const NAMES = [
  ["Jonas Weck", "Leon Rose"],
  ["Matthias Weck", "Matthias Gunter"],
];
const createGame = (events: GameEvent[], names = NAMES) =>
  ({
    playedAt: new Date(0),
    endedAt: new Date(600_000),
    events,
    sides: names.map((side) => ({
      team: null,
      score: 0,
      players: side.map((name) => ({ player: { name }, score: 0 })),
    })),
  }) as unknown as ThrowGame;
// Feste Zeichenbreite statt echter Schrift
const measure = (text: string, _weight: number, size: number) =>
  text.length * size * 0.6;

describe("Bombe", () => {
  const game = createGame([
    hit(0, 0, 10, 4),
    event("bomb", 0, 1, 20, { cupIndex1: 4, cupIndex2: 1, cupIndex3: 2 }),
  ]);
  it("zaehlt je Werfer 1,5 Treffer, der Endstand bleibt ganz", () => {
    const { dots, ends } = buildCupChart(game, 360, measure)!;
    const heights = dots.map(({ y }) => (1 - y / CUP_CHART.plotHeight) * 10);
    expect(heights[0]).toBeCloseTo(1.5);
    expect(heights[1]).toBeCloseTo(3);
    expect(ends[0]!.score).toBe("3");
    const rows = getThrowLog(game) as ThrowRow[];
    expect(rows.map(({ parts }) => parts.at(-1)!.text)).toEqual([
      "Treffer +1,5",
      "Bombe +1,5",
    ]);
    expect(rows.map(({ score }) => score[0])).toEqual([1.5, 3]);
  });
});

describe("Besondere Momente", () => {
  it("zeigt nur den entscheidenden letzten Becher", () => {
    const events = [
      event("lastCup", 0, 0, 100),
      event("lastCup", 1, 0, 120),
      event("overtime", 0, null, 150),
      hit(0, 1, 200, 0),
      event("lastCup", 1, 1, 300),
    ];
    expect(
      getCupMoments(events)
        .filter(({ title }) => title === "Letzter Becher")
        .map(({ index }) => index),
    ).toEqual([4]);
  });
  it("zeigt Stellungen, die durch Wuerfe entstehen, nicht durch einen Re-Rack", () => {
    const wall = [0, 1, 2, 3, 4, 5].map((cup, index) =>
      hit(0, index % 2, 60 + index * 30, cup),
    );
    expect(getCupMoments(wall)).toEqual([
      expect.objectContaining({
        title: "Berliner Mauer",
        index: 5,
        side: 0,
        position: 1,
      }),
    ]);
    const reRack = [
      ...[0, 2, 4, 6, 8, 9].map((cup, index) =>
        hit(0, 0, 60 + index * 30, cup),
      ),
      event("reRack", 0, null, 300),
    ];
    expect(getCupMoments(reRack).map(({ title }) => title)).toEqual([
      "Re-Rack",
    ]);
  });
  it("zeigt Mirror Match und Symmetry Match beim Werfer, der sie ausloest", () => {
    const getMatches = (cup: number) =>
      getCupMoments([hit(0, 0, 10, 1), hit(1, 1, 200, cup)])
        .filter(({ title }) => title.endsWith("Match"))
        .map(({ title, side, position }) => [title, side, position]);
    expect(getMatches(2)).toEqual([["Mirror Match", 1, 1]]);
    expect(getMatches(1)).toEqual([["Symmetry Match", 1, 1]]);
    expect(getMatches(3)).toEqual([]);
  });
  it("fasst gleiche Momente desselben Spielers zusammen, der Nachwurf ist keiner", () => {
    const events = [
      event("ballsback", 1, 0, 140, { cupIndex1: 0 }),
      event("ballsback", 1, 0, 150, { cupIndex1: 1 }),
      event("ballsback", 1, 1, 160, { cupIndex1: 2 }),
      event("nachwurf", 0, null, 170),
    ];
    expect(
      getCupMoments(events).map(({ position, count }) => [position, count]),
    ).toEqual([
      [0, 2],
      [1, 1],
    ]);
  });
});

describe("Becherverlauf", () => {
  it("stellt alle Treffer eines Zugs uebereinander, eigene Becher gehoeren dazu", () => {
    const events = [
      hit(0, 0, 10, 0),
      event("owncup", 1, 0, 12, { cups: [3] }),
      event("ballsback", 0, 1, 14, { cupIndex1: 1 }),
      hit(1, 0, 40, 0),
    ];
    expect(getVisits(events)).toEqual([0, 0, 0, 1]);
    const chart = buildCupChart(createGame(events), 360, measure)!;
    const own = chart.dots.filter(({ side }) => side === 0);
    expect(own).toHaveLength(3);
    expect(new Set(own.map(({ x }) => x)).size).toBe(1);
    expect(chart.notes.find(({ icon }) => icon === "ballsback")!.lineX).toBe(
      own[0]!.x,
    );
  });
  it("nennt im Doppel den Spieler und verkleinert lange Teamnamen gemeinsam", () => {
    const game = createGame(
      [event("bomb", 0, 1, 30, { cupIndex1: 0, cupIndex2: 1 })],
      [
        ["Jonas Weck", "Linda Jahberg"],
        ["Giulia Sanio", "Leo Straub"],
      ],
    );
    const { notes, legend } = buildCupChart(game, 300, measure)!;
    expect(notes[0]).toMatchObject({ label: "Bombe · Linda", clock: "0:30" });
    expect(legend[0]!.size).toBeLessThan(12);
    expect(
      legend[1]!.textX + measure(legend[1]!.name, 700, legend[1]!.size),
    ).toBeLessThanOrEqual(300);
  });
  it("verkleinert bei vielen Momenten die unwichtigen zuerst", () => {
    const events = Array.from({ length: 30 }, (_, index) =>
      event(
        index % 3 ? "ballsback" : "bouncer",
        (index % 2) as 0 | 1,
        index % 2,
        index * 20,
        { cupIndex1: 0 },
      ),
    );
    events.push(event("deathcup", 0, 0, 590, { cups: [0, 1, 2] }));
    for (const second of [null, 700]) {
      const { notes } = buildCupChart(
        createGame(
          events.map((entry) =>
            second ? { ...entry, time: new Date(second * 1000) } : entry,
          ),
        ),
        320,
        measure,
      )!;
      expect(new Set(notes.map(({ top }) => top)).size).toBeLessThanOrEqual(
        CUP_CHART.maxNoteRows,
      );
      expect(notes.find(({ icon }) => icon === "deathcup")!.label).toContain(
        "Deathcup",
      );
    }
  });
});

describe("Wurfliste", () => {
  it("kuerzt auf den Vornamen, bei gleichen Vornamen mit Initiale", () => {
    expect(getShortNames(createGame([]).sides)).toEqual([
      ["Jonas", "Leon"],
      ["Matthias W.", "Matthias G."],
    ]);
  });
  it("nennt Wurf, Faenger und Stand", () => {
    const rows = getThrowLog(
      createGame([
        event("turnStart", 0, null, 1),
        event("trickshot", 0, 0, 5, { catcherIndex: 1 }),
        hit(0, 1, 9, 0),
        event("miss", 1, 0, 30, { edge: { cup: 1, side: "vorne", count: 2 } }),
        event("bomb", 1, 1, 95, { cupIndex1: 4, cupIndex2: 5, cupIndex3: 6 }),
        event("reRack", 1, null, 99),
      ]),
    );
    expect(
      rows.map(({ parts }) => parts.map(({ text }) => text).join(" · ")),
    ).toEqual([
      "Trickshot-Fang",
      "Trickshot",
      "Doppelkante",
      "Bombe +2",
      "Re-Rack · Matthias W. & Matthias G.",
    ]);
    expect((rows[0] as ThrowRow).name).toBe("Jonas → Leon");
    expect(rows[3]).toMatchObject({
      score: [1, 2],
      scoringSide: 1,
      clock: "1:35",
      isQuiet: false,
    });
  });
});
