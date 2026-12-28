import type { Place } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  getFocusPlaces,
  getPlaceKey,
  getPlacesSummary,
  getStaticMap,
} from "../app/utils/places";

const place = (
  name: string,
  games: number,
  lat = 51.85,
  lng = 8.3,
  extra: Partial<Place> = {},
): Place => ({
  id: `id-${name}`,
  name,
  address: null,
  lat,
  lng,
  approx: false,
  isFixed: false,
  radius: null,
  games,
  gamesToday: 0,
  ...extra,
});
const getNames = (places: Place[]) =>
  getFocusPlaces(places).map(({ name }) => name);

describe("Ausschnitt der Karte", () => {
  it("richtet sich nicht nach weit entfernten Orten und nicht nach wenigen Spielen am Rand", () => {
    expect(
      getNames([place("Kneipe", 2), place("Mallorca", 1, 39.5, 2.7)]),
    ).toEqual(["Kneipe"]);
    expect(
      getNames([
        place("Kneipe", 8),
        place("Nebenan", 6, 51.848),
        place("Rand", 1, 51.8),
      ]),
    ).toEqual(["Kneipe", "Nebenan"]);
  });
  it("zeigt ohne Spiele die bekannten Orte", () =>
    expect(getNames([place("A", 0), place("B", 0)])).toEqual(["A", "B"]));
  it("legt einen einzelnen Ort in die Mitte des Standbilds", () => {
    const [point] = getStaticMap([place("Kneipe", 1)]).points;
    expect(point!.left).toBeCloseTo(50);
    expect(point!.top).toBeCloseTo(50);
  });
});

describe("Beschriftung der Orte", () => {
  it("nimmt den Namen in die Adresse, bei doppelten die Kennung", () => {
    const [a, b, c] = [
      place("A", 1),
      place("B", 1),
      place("B", 1, 52, 8, { id: "zwei" }),
    ];
    expect(getPlaceKey(a, [a, b, c])).toBe("A");
    expect(getPlaceKey(c, [a, b, c])).toBe("zwei");
  });
  it("nennt heute vor gesamt", () => {
    expect(getPlacesSummary([place("A", 5), place("B", 0)])).toBe(
      "5 Spiele an 1 Ort",
    );
    expect(
      getPlacesSummary([
        place("A", 5),
        place("Batenhorst", 3, 51, 8, { gamesToday: 1, approx: true }),
      ]),
    ).toBe("Heute 1 Spiel · Batenhorst (grob)");
    expect(getPlacesSummary([place("A", 0)])).toContain("ersten Ort");
  });
});
