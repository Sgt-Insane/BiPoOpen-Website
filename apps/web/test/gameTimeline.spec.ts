import type { Game } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  buildGameTimeline,
  getSessionHighlights,
  getSessionRecords,
  type GameSession,
} from "../app/utils/gameTimeline";

const split = (score: number, count: number, index: number) =>
  index
    ? Math.floor(score / count)
    : score - (count - 1) * Math.floor(score / count);
let gameId = 0;
// team: spielt fuer dieses Liga-Team
type SideInput = {
  names: string[];
  score: number;
  team?: string;
  hits?: number[];
};
const game = (time: string, side1: SideInput, side2: SideInput): Game => ({
  id: String(++gameId),
  stage: null,
  matchupId: null,
  playedAt: new Date(time),
  endedAt: null,
  location: null,
  referee: null,
  cupColors: [],
  hasEvents: false,
  elo: null,
  deletedAt: null,
  competition: side1.team
    ? {
        id: "l",
        type: "league",
        name: "Liga",
        slug: "liga",
        startsAt: null,
        isRanked: true,
      }
    : null,
  sides: [side1, side2].map(({ names, score, team, hits }) => ({
    score,
    team: team ? { id: team, name: team, shortName: null, logoId: null } : null,
    players: names.map((name, index) => ({
      player: { id: name, name, slug: name, imageId: null },
      score: hits?.[index] ?? split(score, names.length, index),
    })),
  })) as Game["sides"],
});
const s = (
  names: string,
  score: number,
  more: Partial<SideInput> = {},
): SideInput => ({ names: names.split("&"), score, ...more });
const isSession = (games: Game[]) => games.length >= 5;

describe("buildGameTimeline", () => {
  it("macht aus einem Abend mit vielen Spielen einen Block, neueste zuerst", () => {
    const timeline = buildGameTimeline(
      [
        game("2026-11-18T19:00", s("A", 10), s("B", 5)),
        ...[20, 21, 22, 23].map((hour) =>
          game(`2026-11-19T${hour}:00`, s("A&B", 10), s("C&D", 8)),
        ),
        game("2026-11-20T00:30", s("C&D", 10), s("A&B", 9)),
      ],
      { isSession },
    );
    expect(
      timeline.map(({ kind, games, day }) => [
        kind,
        games.length,
        day?.getDate(),
      ]),
    ).toEqual([
      ["session", 5, 19],
      ["singles", 1, 18],
    ]);
  });

  it("zaehlt kleine Runden nicht als Abend", () => {
    const games = [18, 19, 20, 21, 22, 23].map((hour) =>
      game(`2026-11-19T${hour}:00`, s("A", 10), s("B", 8)),
    );
    expect(buildGameTimeline(games)[0]!.kind).toBe("singles");
  });

  it("zaehlt Spiele nach Mitternacht nur zum Abend, wenn jemand schon gespielt hat", () => {
    const evening = game("2026-11-21T22:00", s("Jonas", 10), s("Simon", 8));
    const sameNight = game(
      "2026-11-22T00:25",
      s("Jonas", 10, { team: "Hopfenstreife" }),
      s("X", 8, { team: "Sgt." }),
    );
    const others = game("2026-11-22T00:25", s("Y", 10), s("Z", 8));
    expect(buildGameTimeline([evening, sameNight])).toMatchObject([
      { kind: "singles", games: { length: 2 } },
    ]);
    expect(
      buildGameTimeline([evening, others]).map(({ day }) => day?.getDate()),
    ).toEqual([22, 21]);
  });
});

describe("Bilanz und Schlagzeilen", () => {
  it("fuehrt Spieler und Liga-Team zusammen, ein Unentschieden zaehlt fuer niemanden", () => {
    const records = getSessionRecords([
      game("2026-11-14T18:00", s("Jonas", 10), s("Simon", 8)),
      game(
        "2026-11-14T19:00",
        s("Jonas", 10, { team: "Hopfenstreife" }),
        s("Matthias", 8, { team: "Sgt." }),
      ),
      game(
        "2026-11-14T20:00",
        s("Jonas", 15, { team: "Hopfenstreife" }),
        s("Matthias", 16, { team: "Sgt." }),
      ),
      game("2026-11-14T21:00", s("Jonas", 9), s("Simon", 9)),
    ]);
    const jonas = records.find(({ entity }) => entity.name === "Jonas")!;
    expect(jonas).toMatchObject({
      wins: 2,
      losses: 1,
      results: ["W", "W", "L", "D"],
      aliases: [
        { label: "Liga", team: { name: "Hopfenstreife" }, wins: 1, losses: 1 },
      ],
    });
    expect(records).toHaveLength(3);
  });

  const getTexts = (games: Game[], noun = "Spieler") => {
    const [session] = buildGameTimeline(games, {
      isSession: () => true,
    }) as GameSession[];
    return getSessionHighlights(session!, noun).map(({ text }) => text);
  };

  it("nennt Serie, nackte Meile, Ungeschlagene, Krimi und Deklassierung", () => {
    const day = (hour: number) => `2026-11-19T${hour}:00`;
    const wins = [18, 19, 20].map((hour) =>
      game(day(hour), s("A", 10), s("B", 8)),
    );
    expect(getTexts(wins)).toEqual([
      "A bleibt ungeschlagen (3\u2060–\u20600)",
      "B geht leer aus (0\u2060–\u20603)",
    ]);
    expect(
      getTexts([
        ...wins,
        game(day(21), s("A", 10), s("B", 8)),
        game(day(22), s("B", 10), s("A", 9)),
      ]),
    ).toEqual(["A gewinnt 4 Spiele in Folge"]);
    expect(
      getTexts([game(day(18), s("A&C", 10), s("B&D", 4, { hits: [4, 0] }))]),
    ).toEqual([
      "Nackte Meile für D",
      "Deklassierung: A & C schlagen B & D 10:4",
    ]);
    expect(
      getTexts([
        game(day(18), s("A", 13), s("B", 12)),
        game(day(19), s("A", 11), s("B", 10)),
      ]),
    ).toEqual(["Krimi: A schlägt B 13:12 n. V. (2× Verlängerung)"]);
    expect(getTexts([game(day(18), s("A", 10), s("B", 0))])).toEqual([
      "Nackte Meile für B",
      "Zu Null: A schlägt B 10:0",
    ]);
  });
});
