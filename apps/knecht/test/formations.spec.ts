import { describe, it, expect } from "vitest";
import {
  applyAction,
  createInitialState,
  findFormation,
  FORMATIONS,
} from "@bipo/shared";
import {
  getCelebrations,
  getNewFormations,
} from "../../../packages/ui/app/composables/useKnechtGame";

const indices = (...numbers: number[]) => numbers.map((number) => number - 1);

describe("Formationen", () => {
  it("erkennt benannte Formationen der stehenden Becher", () => {
    expect(findFormation(indices(7, 8, 9, 10))?.name).toBe("Berliner Mauer");
    expect(findFormation(indices(2, 3))?.name).toBe("Twin Towers");
    expect(findFormation(indices(2, 3, 4, 6, 8, 9))?.name).toBe("Donut");
    expect(findFormation(indices(1, 2, 3, 4, 6, 7, 8, 9, 10))?.name).toBe(
      "Arschlochbecher",
    );
    expect(findFormation(indices(1, 2, 3))).toBeNull();
  });

  it("erkennt gespiegelte Formationen mit demselben Namen", () => {
    // Gazastreifen: alle ausser 3-5-8, gespiegelt alle ausser 2-5-9
    expect(findFormation(indices(1, 2, 4, 6, 7, 9, 10))?.name).toBe(
      "Gazastreifen",
    );
    expect(findFormation(indices(1, 3, 4, 7, 9, 10))?.name).toBe("Sharingan");
    expect(findFormation(indices(1, 2, 6, 7, 8, 10))?.name).toBe("Sharingan");
    expect(findFormation(indices(1, 3, 4, 5, 7, 9, 10))?.name).toBe(
      "Bierpong Swastika",
    );
    expect(findFormation(indices(1, 2, 5, 6, 7, 8, 10))?.name).toBe(
      "Bierpong Swastika",
    );
    expect(findFormation(indices(1, 3, 4, 6, 7, 8, 10))?.name).toBe(
      "Gazastreifen",
    );
  });

  it("erkennt den Mauerfall von beiden Seiten und trennt Borat, Arbeitsamt und A-Team", () => {
    expect(findFormation(indices(7, 8, 10))?.name).toBe("Mauerfall");
    expect(findFormation(indices(7, 9, 10))?.name).toBe("Mauerfall");
    expect(findFormation(indices(1, 2, 3, 4, 6, 7, 10))?.name).toBe("Borat");
    expect(findFormation(indices(1, 2, 3, 4, 6, 9, 10))?.name).toBe(
      "Arbeitsamt",
    );
    expect(findFormation(indices(1, 2, 3, 4, 6, 7, 8))?.name).toBe(
      "Arbeitsamt",
    );
    expect(findFormation(indices(1, 2, 3, 4, 5, 6, 7, 10))?.name).toBe(
      "A-Team",
    );
    expect(findFormation(indices(1, 2, 3, 4, 7, 8))?.name).toBe("Nord Stream");
    expect(findFormation(indices(1, 2, 3, 6, 9, 10))?.name).toBe("Nord Stream");
  });

  it("erkennt Twin Towers und Merkel-Raute an jedem Platz im Dreieck", () => {
    [
      [2, 3],
      [4, 5],
      [5, 6],
      [7, 8],
      [8, 9],
      [9, 10],
    ].forEach((cups) =>
      expect(findFormation(indices(...cups))).toMatchObject({
        name: "Twin Towers",
        cups,
      }),
    );
    [
      [1, 2, 3, 5],
      [2, 4, 5, 8],
      [3, 5, 6, 9],
    ].forEach((cups) =>
      expect(findFormation(indices(...cups))).toMatchObject({
        name: "Merkel-Raute",
        cups,
        onlyByThrows: true,
      }),
    );
    // Nicht nebeneinander in einer Reihe
    [
      [4, 6],
      [7, 9],
      [6, 7],
      [1, 2],
    ].forEach((cups) => expect(findFormation(indices(...cups))).toBeNull());
  });

  it("erkennt den BH, wenn genau die Merkel-Raute fehlt", () => {
    expect(findFormation(indices(4, 6, 7, 8, 9, 10))?.name).toBe("BH");
  });

  it("hat keine doppelten Formationen", () => {
    const keys = FORMATIONS.map((formation) =>
      [...formation.cups].sort((a, b) => a - b).join(),
    );
    expect(new Set(keys).size).toBe(keys.length);
    // Auch gespiegelt gehoert jede Stellung nur zu einer Formation
    FORMATIONS.forEach((formation) =>
      expect(findFormation(indices(...formation.cups))?.name).toBe(
        formation.name,
      ),
    );
  });

  it("meldet eine Formation, sobald sie durch einen Treffer entsteht", () => {
    const before = createInitialState({
      playerCounts: [1, 1],
      startTeamIndex: 0,
    });
    const next = applyAction(before, {
      type: "throw",
      player: 0,
      outcome: "hit",
      cup: 4,
      time: 1,
    });
    // Becher 5 getroffen: Team 2 hat jetzt den Arschlochbecher
    expect(getNewFormations(before, next)).toEqual([
      {
        rackIndex: 1,
        formation: expect.objectContaining({ name: "Arschlochbecher" }),
      },
    ]);
    expect(getNewFormations(next, next)).toEqual([]);
  });

  it("zeigt die Merkel-Raute nur, wenn Wuerfe sie stehen lassen, nicht nach einem Re-Rack", () => {
    expect(findFormation(indices(1, 2, 3, 5))?.name).toBe("Merkel-Raute");
    // Stand vorher: 1 2 3 5 6 stehen bei Team 2 (Rack 1)
    const before = createInitialState({
      playerCounts: [1, 1],
      startTeamIndex: 0,
    });
    before.racks[1] = { hit: indices(4, 7, 8, 9, 10), pending: [] };
    const thrown = {
      ...before,
      racks: [
        before.racks[0],
        { hit: indices(4, 6, 7, 8, 9, 10), pending: [] },
      ],
    } as typeof before;
    const hit = {
      type: "throw",
      player: 0,
      outcome: "hit",
      cup: 5,
      time: 1,
    } as const;
    expect(
      getCelebrations(before, thrown, hit).formations.map(
        (entry) => entry.formation.name,
      ),
    ).toEqual(["Merkel-Raute"]);
    // Gleiche Stellung, aber vom Re-Rack aufgestellt
    expect(
      getCelebrations(before, thrown, { type: "reRack", time: 1 }).formations,
    ).toEqual([]);
  });
});
