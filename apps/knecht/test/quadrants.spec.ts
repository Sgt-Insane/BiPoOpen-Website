import { describe, it, expect } from "vitest";
import {
  getQuadrantRect,
  type RackGeometry,
} from "../../../packages/ui/app/utils/knechtEdges";
import {
  CUP_SPOTS,
  getAirballSide,
  getGameEvents,
  getMissQuadrants,
  getMissSpot,
  getQuadrant,
  replay,
  type GameEvent,
  type KnechtAction,
} from "@bipo/shared";

const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const turn = (
  side: 0 | 1,
  type: GameEvent["type"],
  data: object = {},
  position: number | null = 0,
) => ({ type, side, position, data, time: new Date(0) }) as GameEvent;

describe("Quadranten", () => {
  it("teilt um den Schwerpunkt der stehenden Becher", () => {
    // Volles Dreieck: Schwerpunkt in der dritten Reihe (y = 2 Schritte)
    expect(getQuadrant({ x: -1, y: 1 }, all)).toBe("kurz-links");
    expect(getQuadrant({ x: 1, y: 3 }, all)).toBe("lang-rechts");
    // Nur noch Becher 7 (hinten links): dieselbe Stelle ist jetzt kurz und rechts davon
    expect(getQuadrant({ x: -1, y: 3 }, all)).toBe("lang-links");
    expect(getQuadrant({ x: -1, y: 3 }, [6])).toBe("kurz-rechts");
    expect(getQuadrant({ x: 0, y: 0 }, [])).toBeNull();
  });

  it("nimmt ohne Landestelle die Kante", () => {
    expect(getMissSpot({ edge: { cup: 0, side: "vorne" } })).toEqual({
      x: 0,
      y: -0.5,
    });
    expect(
      getMissSpot({ edge: { cup: 9, side: "vorne", angle: 90 } })!.x,
    ).toBeCloseTo(CUP_SPOTS[9].x + 0.5);
    expect(getMissSpot({})).toBeNull();
    expect(getMissSpot(null)).toBeNull();
  });

  it("Restbecher an der Spitze umgeworfen, bevor jemand geworfen hat: das Spiel zaehlt trotzdem", () => {
    const turns = [
      turn(1, "miss", { spot: { x: 1, y: 0 } }),
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cup) =>
        turn(1, "hit", { cupIndex: cup }),
      ),
      turn(0, "miss"),
      turn(0, "miss"),
      turn(0, "owncup", { cups: [0] }), // Becher 10 steht seit dem Zugwechsel an der Spitze
    ];
    expect(getMissQuadrants(turns).get(0)).toBe("kurz-rechts");
  });

  it("spielt alte Spiele nach: Treffer, Re-Rack und einzelner Becher an der Spitze", () => {
    const spot = { x: 0.1, y: 2.5 };
    const turns = [
      turn(0, "miss", { spot }), // alle stehen: lang
      turn(0, "miss"), // ohne Stelle
      turn(1, "deathcup", { cups: [] }),
      ...[0, 1, 2, 3].map((cup) => turn(0, "hit", { cupIndex: cup })),
      turn(1, "miss"),
      turn(0, "miss", { spot }), // hinten stehen noch 6: kurz
    ];
    const quadrants = getMissQuadrants(turns);
    expect([...quadrants]).toEqual([
      [0, "lang-rechts"],
      [8, "kurz-links"],
    ]);
    // Re-Rack auf 6 vorne: wieder lang
    expect(
      getMissQuadrants([
        ...turns.slice(0, 8),
        turn(0, "reRack", {}, null),
        ...turns.slice(8),
      ]).get(9),
    ).toBe("lang-rechts");

    // Nur Becher 7 bleibt: im selben Zug noch hinten links, im naechsten an der Spitze
    const last = [
      ...[0, 1, 2, 3, 4, 5, 7, 8, 9].map((cup) =>
        turn(0, "hit", { cupIndex: cup }),
      ),
      turn(0, "miss", { spot: { x: -1, y: 1 } }),
      turn(1, "miss"),
      turn(0, "miss", { spot: { x: -1, y: 1 } }),
    ];
    expect([...getMissQuadrants(last).values()]).toEqual([
      "kurz-rechts",
      "lang-links",
    ]);
  });

  it("zaehlt nichts, wenn der Verlauf nicht zusammenpasst", () => {
    expect(
      getMissQuadrants([
        turn(0, "miss", { spot: { x: 0, y: 0 } }),
        turn(0, "hit", { cupIndex: 0 }),
        turn(0, "hit", { cupIndex: 0 }),
      ]).size,
    ).toBe(0);
  });

  it("kommt beim Nachspielen auf dieselben Becher wie das Regelwerk (Bombe, letzter Becher)", () => {
    const actions: KnechtAction[] = [
      { type: "throw", player: 0, outcome: "hit", cup: 4, time: 1 },
      {
        type: "throw",
        player: 1,
        outcome: "hit",
        cup: 4,
        extraCups: [0, 1],
        time: 2,
      },
      {
        type: "throw",
        player: 0,
        outcome: "miss",
        time: 3,
        spot: { x: 0, y: 2.6 },
      },
    ];
    const { state, error } = replay(
      { playerCounts: [2, 2], startTeamIndex: 0 },
      actions,
    );
    expect(error).toBeNull();
    expect([...getMissQuadrants(getGameEvents(state))]).toEqual([
      [2, "kurz-links"],
    ]);
  });

  it("legt das Feld auch gedreht und quer an die richtige Stelle", () => {
    const centers = CUP_SPOTS.map(({ x, y }) => ({
      x: 100 + x * 20,
      y: 150 - y * 20,
    }));
    const bounds = { left: 0, top: 0, right: 200, bottom: 200 };
    const upright: RackGeometry = { centers, radius: 10, standing: all };
    const middle = 150 - 2 * 1.14 * 20;
    const rect = getQuadrantRect("kurz-links", all, upright, bounds)!;
    expect(rect).toMatchObject({ left: 0, bottom: 200 });
    expect(rect.right).toBeCloseTo(100);
    expect(rect.top).toBeCloseTo(middle);
    const rotated = getQuadrantRect(
      "kurz-links",
      all,
      {
        ...upright,
        centers: centers.map((c) => ({ x: 200 - c.x, y: 200 - c.y })),
      },
      bounds,
    )!;
    expect(rotated).toMatchObject({ top: 0, right: 200 });
    // Schiri, linker Tisch: der Werfer steht rechts, links von ihm ist unten
    const sideways = getQuadrantRect(
      "kurz-links",
      all,
      { ...upright, centers: centers.map((c) => ({ x: c.y, y: 200 - c.x })) },
      bounds,
    )!;
    expect(sideways).toMatchObject({ right: 200, bottom: 200 });
  });

  it("merkt sich beim Airball links oder rechts", () => {
    expect(getAirballSide({ x: -0.2, y: 5 }, all)).toBe("links");
    expect(getAirballSide({ x: -0.2, y: 5 }, [6])).toBe("rechts");
    const { state } = replay({ playerCounts: [1, 1], startTeamIndex: 0 }, [
      { type: "throw", player: 0, outcome: "airball", side: "links", time: 1 },
    ]);
    expect(state.turns[0].data).toEqual({ side: "links" });
  });
});
