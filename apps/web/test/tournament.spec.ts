import type { CompetitionDetail, Game } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import { getTournamentPath, getTournamentSlug } from "../app/utils/links";
import { getKoRounds, getMvpList } from "../app/utils/tournament";

const getPlayer = (id: string) => ({ id, name: id, slug: id, imageId: null });
const game = (...sides: [string, number | null][][]) =>
  ({
    sides: sides.map((players) => ({
      score: players.reduce((sum, [, score]) => sum + (score ?? 0), 0),
      players: players.map(([id, score]) => ({ player: getPlayer(id), score })),
    })),
  }) as unknown as Game;

describe("Turnier", () => {
  it("findet Turniere ueber kurze und alte Adressen", () => {
    expect(
      ["2026", "Weck BiPo Open 2026", "SCW 3 Ostern 2024"].map(
        getTournamentSlug,
      ),
    ).toEqual([
      "weck-bipo-open-2026",
      "weck-bipo-open-2026",
      "scw-3-ostern-2024",
    ]);
    expect(
      ["weck-bipo-open-2026", "kirmes-2023"].map(getTournamentPath),
    ).toEqual(["/2026", "/kirmes-2023"]);
  });

  it("ordnet die MVP-Liste nach Schnitt, dann nach getrunkenen Bechern", () => {
    const list = getMvpList([
      game(
        [
          ["A", 6],
          ["B", 4],
        ],
        [
          ["C", 5],
          ["D", 4],
        ],
      ),
      game(
        [
          ["E", 5],
          ["F", 5],
        ],
        [
          ["G", 2],
          ["H", null],
        ],
      ),
    ]);
    expect(
      list.map(({ player, place, average, drunkCups }) => [
        player.id,
        place,
        average,
        drunkCups,
      ]),
    ).toEqual([
      ["A", 1, 6, 5],
      ["C", 2, 5, 6],
      ["E", 3, 5, 1],
      ["F", 3, 5, 1],
      ["D", 5, 4, 6],
      ["B", 6, 4, 5],
      ["G", 7, 2, 9],
    ]);
  });

  it("nennt offene Plaetze der K.o.-Phase", () => {
    const stage = (type: string, name: string, count: number) => ({
      id: name,
      type,
      name,
      bestOf: 1,
      teamIds: [],
      matchups: Array.from({ length: count }, (_, index) => ({
        id: `${name}${index}`,
      })),
    });
    const { rounds, thirdPlace } = getKoRounds({
      competition: {
        type: "tournament",
        settings: { groupCount: 2, advancingTeamsPerGroup: 2 },
      },
      stages: [
        stage("group", "Gruppe A", 3),
        stage("group", "Gruppe B", 3),
        stage("ko", "Halbfinale", 2),
        stage("ko", "Spiel um Platz 3", 1),
        stage("ko", "Finale", 1),
      ],
    } as unknown as CompetitionDetail);
    expect(
      rounds.map(({ matches }) =>
        matches.map(({ placeholders }) => placeholders),
      ),
    ).toEqual([
      [
        ["1. Gruppe A", "2. Gruppe B"],
        ["1. Gruppe B", "2. Gruppe A"],
      ],
      [["Sieger Halbfinale 1", "Sieger Halbfinale 2"]],
    ]);
    expect(thirdPlace!.matches[0]!.placeholders).toEqual([
      "Verlierer Halbfinale 1",
      "Verlierer Halbfinale 2",
    ]);
  });
});
