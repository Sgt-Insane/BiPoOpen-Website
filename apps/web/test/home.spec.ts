import type { Highlights } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import { getCountdown, getHomeSlides } from "../app/utils/home";

const team = (name: string, place: number) => ({
  name,
  logoId: null,
  place,
  wins: 3,
  losses: 1,
  difference: 4,
});
const empty: Highlights = {
  leagues: [],
  cup: null,
  month: null,
  next: null,
  registrations: [],
  tournament: null,
  miles: null,
};
const cup: NonNullable<Highlights["cup"]> = {
  season: "2026-27",
  round: "2. Runde",
  bestOf: 1,
  decided: 1,
  total: 8,
  winnerName: null,
  lastGame: null,
};
const startsAt = new Date("2027-06-26T12:00Z");
const later = startsAt.getTime();
const next = {
  name: "Weck BiPo Open 2027",
  slug: "weck-bipo-open-2027",
  startsAt,
  isRegistrationOpen: false,
};
const getTitles = (highlights: Partial<Highlights>) =>
  getHomeSlides({ ...empty, ...highlights }, later).map(({ title }) => title);

describe("Kacheln der Startseite", () => {
  it("zeigt nur, wozu es etwas gibt", () => {
    expect(getHomeSlides(empty, later)).toEqual([]);
    expect(getHomeSlides({ ...empty, next }, later)).toEqual([]);
    expect(getHomeSlides({ ...empty, next }, later - 1)).toMatchObject([
      {
        kind: "countdown",
        kicker: "BiPo Open 2027",
        subtitle: "Samstag, 26.06.2027 · 14:00 Uhr",
        link: { to: "/2027" },
      },
    ]);
    expect(
      getHomeSlides(
        { ...empty, next: { ...next, isRegistrationOpen: true } },
        later - 1,
      )[0]!.link,
    ).toEqual({ to: "/2027/Anmeldung", label: "Team anmelden" });
  });
  it("nennt den Stand der Liga", () => {
    const league = {
      season: "2026-27",
      division: 1,
      winnerName: null,
      top: [team("A", 1), team("B", 2)],
    };
    expect(
      getTitles({
        leagues: [
          league,
          { ...league, top: [team("A", 1), team("B", 1)] },
          { ...league, winnerName: "B" },
        ],
      }),
    ).toEqual([
      "A führt",
      "Kopf-an-Kopf an der Spitze",
      "B holt die Meisterschaft",
    ]);
  });
  it("nennt den Stand im Cup", () => {
    expect(getTitles({ cup })).toEqual(["1 von 8 Spielen gespielt"]);
    expect(getTitles({ cup: { ...cup, bestOf: 3 } })).toEqual([
      "1 von 8 Duellen entschieden",
    ]);
    expect(getTitles({ cup: { ...cup, winnerName: "A" } })).toEqual([
      "A holt den Cup",
    ]);
  });
  it("nennt offene Spiele und den Turniersieger", () => {
    expect(
      getTitles({ month: { month: 2, isCurrent: false, games: 1, top: [] } }),
    ).toEqual(["1 Spiel im März"]);
    const podium = [
      { name: "A", players: ["Anna", "Ben"] },
      { name: "B", players: [] },
    ];
    expect(
      getHomeSlides(
        {
          ...empty,
          tournament: {
            name: "Weck BiPo Open 2026",
            slug: "weck-bipo-open-2026",
            podium,
          },
        },
        later,
      ),
    ).toMatchObject([
      {
        kicker: "BiPo Open 2026",
        title: "A holt den Titel",
        subtitle: "Anna & Ben",
        others: ["B"],
        link: { to: "/2026/Fotos" },
      },
    ]);
  });
  it("zeigt den Stand der nackten Meilen", () => {
    const miles = { open: 1, done: 2, top: null, lastRun: null };
    expect(getTitles({ miles })).toEqual(["1 Meile noch offen"]);
    expect(getTitles({ miles: { ...miles, open: 0 } })).toEqual([
      "Alle Meilen gelaufen",
    ]);
  });
  it("zaehlt herunter", () => {
    expect(
      getCountdown((((2 * 24 + 3) * 60 + 4) * 60 + 5) * 1000).map(
        ({ value }) => value,
      ),
    ).toEqual([2, 3, 4, 5]);
    expect(getCountdown(-1).map(({ value }) => value)).toEqual([0, 0, 0, 0]);
  });
});
