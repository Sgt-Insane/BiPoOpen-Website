import { readdir } from "node:fs/promises";
import {
  getMediaUrl,
  type CompetitionDetail,
  type GameCreate,
} from "@bipo/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApi, type Api } from "./server";

let api: Api;
let db: Api["db"];
let guest: Api["guest"];
let admin: Api["admin"];
beforeAll(async () => {
  api = await startApi();
  ({ db, guest, admin } = api);
});
afterAll(() => api?.stop());

// Antwort auspacken, Fehler als "409: Text" werfen
const ok = async <T>(
  request: Promise<{
    data: T;
    error: { status: unknown; value: unknown } | null;
  }>,
) => {
  const { data, error } = await request;
  if (error)
    throw new Error(
      `${error.status}: ${(error.value as { message?: string }).message}`,
    );
  return data as NonNullable<T>;
};

const settings = {
  groupCount: 2,
  advancingTeamsPerGroup: 2,
  trackPlayerShots: false,
  hasScores: true,
};
const createTournament = async (name: string, teams: string[]) => {
  let detail = await ok(
    admin.manage.competitions.post({ type: "tournament", name, settings }),
  );
  for (const team of teams)
    detail = await ok(
      admin.manage
        .competitions({ id: detail.competition.id })
        .teams.post({ name: team, players: [`${team} Eins`, `${team} Zwei`] }),
    );
  return detail;
};
const getTeam = (detail: CompetitionDetail, name: string) =>
  detail.teams.find((team) => team.name === name)!;
const getStage = (detail: CompetitionDetail, name: string) =>
  detail.stages.find((stage) => stage.name === name)!;
const reload = async (detail: CompetitionDetail) =>
  ok(guest.competitions({ slug: detail.competition.slug }).get());

const play = (
  detail: CompetitionDetail,
  stageName: string,
  winner: string,
  loser: string,
) => {
  const stage = getStage(detail, stageName);
  const [team1, team2] = [getTeam(detail, winner), getTeam(detail, loser)];
  const matchup = stage.matchups.find(({ team1Id, team2Id }) =>
    [team1.id, team2.id].every((id) => id === team1Id || id === team2Id),
  );
  const toSide = (team: typeof team1, score: number) => ({
    teamId: team.id,
    score,
    players: team.players.map(() => ({ name: "", score: null })),
  });
  const [side1, side2] = [toSide(team1, 10), toSide(team2, 5)];
  // Seiten in der Reihenfolge der Paarung
  const sides: GameCreate["sides"] =
    !matchup || matchup.team1Id === team1.id ? [side1, side2] : [side2, side1];
  return ok(
    admin.games.post({
      playedAt: new Date(),
      cupColors: [],
      stageId: stage.id,
      matchupId: matchup?.id,
      sides,
    }),
  );
};
const getPairs = (detail: CompetitionDetail, stageName: string) => {
  const getName = (id: string | null) =>
    detail.teams.find((team) => team.id === id)?.name ?? null;
  return getStage(detail, stageName).matchups.map(({ team1Id, team2Id }) => [
    getName(team1Id),
    getName(team2Id),
  ]);
};

describe("Turnier verwalten", () => {
  let detail: CompetitionDetail;
  const manage = () => admin.manage.competitions({ id: detail.competition.id });
  const draw = (groups: string[][]) =>
    ok(
      manage().groups.put({
        groups: groups.map((group) =>
          group.map((name) => getTeam(detail, name).id),
        ),
        advancingTeamsPerGroup: 2,
      }),
    );

  it("darf nur der Admin", async () => {
    expect(
      (
        await guest.manage.competitions.post({
          type: "tournament",
          name: "Fremd",
          settings,
        })
      ).status,
    ).toBe(401);
    detail = await createTournament("Test Open", ["A", "B", "C", "D"]);
    expect(
      (await guest.manage.competitions({ id: detail.competition.id }).delete())
        .status,
    ).toBe(401);
    await expect(
      ok(
        admin.manage.competitions.post({
          type: "tournament",
          name: "test open",
          settings,
        }),
      ),
    ).rejects.toThrow("409");
  });

  it("laesst einen Spieler nur in einem Team zu", async () => {
    await expect(
      ok(manage().teams.post({ name: "E", players: ["a eins", "Neu"] })),
    ).rejects.toThrow("409");
    await expect(
      ok(manage().teams.post({ name: "E", players: ["Neu", "neu"] })),
    ).rejects.toThrow("400");
    expect(await db.player.count({ where: { name: "Neu" } })).toBe(0);
  });

  it("lost aus und legt den ganzen Spielplan an", async () => {
    await expect(draw([["A", "B", "C"]])).rejects.toThrow("400");
    await draw([
      ["A", "C"],
      ["B", "D"],
    ]);
    detail = await draw([
      ["A", "B"],
      ["C", "D"],
    ]);
    expect(detail.stages.map((stage) => stage.name)).toEqual([
      "Gruppe A",
      "Gruppe B",
      "Halbfinale",
      "Spiel um Platz 3",
      "Finale",
    ]);
    expect(getPairs(detail, "Halbfinale")).toEqual([
      [null, null],
      [null, null],
    ]);
    await expect(
      ok(
        manage()
          .teams({ teamId: getTeam(detail, "A").id })
          .delete(),
      ),
    ).rejects.toThrow("409");
    await expect(
      ok(manage().patch({ settings: { ...settings, groupCount: 4 } })),
    ).rejects.toThrow("409");
    expect(
      (
        await ok(
          manage().patch({
            name: "Test Open 2027",
            startsAt: new Date("2027-07-10T12:00Z"),
          }),
        )
      ).competition,
    ).toMatchObject({
      name: "Test Open 2027",
      slug: "test-open",
      startsAt: new Date("2027-07-10T12:00Z"),
    });
  });

  it("traegt die Teams in die K.o.-Runde ein und nimmt sie wieder heraus", async () => {
    await play(detail, "Gruppe A", "A", "B");
    const last = await play(detail, "Gruppe B", "C", "D");
    expect(getPairs(await reload(detail), "Halbfinale")).toEqual([
      ["A", "D"],
      ["C", "B"],
    ]);

    await ok(admin.games({ id: last.id }).delete());
    expect(getPairs(await reload(detail), "Halbfinale")).toEqual([
      ["A", null],
      [null, "B"],
    ]);
    await ok(admin.games({ id: last.id }).restore.post());

    detail = await reload(detail);
    await play(detail, "Halbfinale", "A", "D");
    await play(detail, "Halbfinale", "B", "C");
    detail = await reload(detail);
    expect(getPairs(detail, "Finale")).toEqual([["A", "B"]]);
    expect(getPairs(detail, "Spiel um Platz 3")).toEqual([["D", "C"]]);

    // Das Halbfinale ist gespielt, die Gruppe darf sich nicht mehr drehen
    await expect(ok(admin.games({ id: last.id }).delete())).rejects.toThrow(
      "409",
    );
    expect(
      (await db.game.findUniqueOrThrow({ where: { id: last.id } })).deletedAt,
    ).toBeNull();
    await expect(
      draw([
        ["A", "B"],
        ["C", "D"],
      ]),
    ).rejects.toThrow("409");
    await expect(ok(manage().delete())).rejects.toThrow("409");
  });

  it("behaelt von Hand festgelegte Paarungen", async () => {
    const [final] = getStage(detail, "Finale").matchups;
    const [a, c] = [getTeam(detail, "A").id, getTeam(detail, "C").id];
    await ok(
      manage()
        .matchups({ matchupId: final!.id })
        .put({ team1Id: a, team2Id: c }),
    );
    await play(detail, "Spiel um Platz 3", "D", "C");
    expect(getPairs(await reload(detail), "Finale")).toEqual([["A", "C"]]);

    // Der Sieger steht erst nach dem Finale in der Liste
    const getWinner = async () =>
      (await ok(admin.competitions.get())).find(
        ({ id }) => id === detail.competition.id,
      )?.winnerName;
    expect(await getWinner()).toBeNull();
    detail = await reload(detail);
    const { id } = await play(detail, "Finale", "A", "C");
    expect(await getWinner()).toBe("A");
    await ok(admin.games({ id }).delete());
    const [semiFinal] = getStage(detail, "Halbfinale").matchups;
    await expect(
      ok(
        manage()
          .matchups({ matchupId: semiFinal!.id })
          .put({ team1Id: a, team2Id: c }),
      ),
    ).rejects.toThrow("409");
  });

  it("aendert ein Team nur in diesem Wettbewerb", async () => {
    const oldTeam = getTeam(detail, "A");
    const other = await ok(
      admin.manage.competitions.post({
        type: "tournament",
        name: "Anderes",
        settings,
        teamIds: [oldTeam.id],
      }),
    );
    detail = await ok(
      manage()
        .teams({ teamId: oldTeam.id })
        .put({ name: "A neu", players: ["A Eins", "Ersatz"] }),
    );
    const newTeam = getTeam(detail, "A neu");
    expect(newTeam.id).not.toBe(oldTeam.id);
    expect((await reload(other)).teams).toMatchObject([
      { id: oldTeam.id, name: "A" },
    ]);
    expect(getPairs(detail, "Gruppe A")).toEqual([["A neu", "B"]]);

    // Gruppe und Halbfinale wandern zum neuen Spieler mit
    expect(
      await db.gamePlayer.count({
        where: { player: { name: "Ersatz" }, game: { deletedAt: null } },
      }),
    ).toBe(2);
    await expect(
      ok(
        manage()
          .teams({ teamId: newTeam.id })
          .put({ name: "A neu", players: ["A Eins"] }),
      ),
    ).rejects.toThrow("409");

    // Zurueck zum alten Team: Das neue wird nicht mehr gebraucht
    detail = await ok(
      manage()
        .teams({ teamId: newTeam.id })
        .put({
          name: "A",
          players: oldTeam.players.map((player) => player.name),
        }),
    );
    expect(getTeam(detail, "A").id).toBe(oldTeam.id);
    expect(await db.team.count({ where: { id: newTeam.id } })).toBe(0);
    await ok(admin.manage.competitions({ id: other.competition.id }).delete());
    expect(
      (await guest.competitions({ slug: other.competition.slug }).get()).status,
    ).toBe(404);
  });
});

describe("Liga verwalten", () => {
  it("spielt Hin- und Rueckrunde und danach das Final Four", async () => {
    const league = await ok(
      admin.manage.competitions.post({
        type: "league",
        name: "Liga",
        season: "2030-31",
        division: 1,
        settings: {
          finalFourSeeds: 4,
          highlightTopSlots: 4,
          promotionSlots: 0,
          relegationSlots: 0,
        },
      }),
    );
    const manage = admin.manage.competitions({ id: league.competition.id });
    const names = ["L1", "L2", "L3", "L4", "L5"];
    for (const name of names)
      await ok(manage.teams.post({ name, players: [`Liga ${name}`] }));
    let detail = await reload(league);
    // L5 steigt aus, solange es noch kein Spiel hat
    const fifth = getTeam(detail, "L5");
    detail = await ok(
      manage
        .teams({ teamId: fifth.id })
        .put({ name: "L5", players: ["Liga L5"], withdrawn: true }),
    );
    await expect(play(detail, "Hauptrunde", "L1", "L5")).rejects.toThrow("400");

    for (let first = 0; first < 4; first++)
      for (let second = first + 1; second < 4; second++) {
        await play(detail, "Hauptrunde", names[first]!, names[second]!);
        await play(detail, "Hauptrunde", names[first]!, names[second]!);
      }
    await expect(play(detail, "Hauptrunde", "L2", "L1")).rejects.toThrow("409");
    detail = await reload(detail);
    expect(getPairs(detail, "Halbfinale")).toEqual([
      ["L1", "L4"],
      ["L2", "L3"],
    ]);

    // Best of 3: Erst mit dem zweiten Sieg steht der Finalist fest
    await play(detail, "Halbfinale", "L1", "L4");
    expect(getPairs(await reload(detail), "Finale")).toEqual([[null, null]]);
    await play(detail, "Halbfinale", "L1", "L4");
    expect(getPairs(await reload(detail), "Finale")).toEqual([["L1", null]]);
    await expect(play(detail, "Halbfinale", "L4", "L1")).rejects.toThrow("409");
  }, 20_000);
});

describe("Pokal verwalten", () => {
  it("legt Runden an und schuetzt schon genutzte Ergebnisse", async () => {
    let cup = await ok(
      admin.manage.competitions.post({
        type: "cup",
        name: "Pokal",
        season: "2030-31",
      }),
    );
    const manage = admin.manage.competitions({ id: cup.competition.id });
    for (const name of ["P1", "P2", "P3"])
      cup = await ok(manage.teams.post({ name, players: [`Pokal ${name}`] }));
    const [p1, p2, p3] = ["P1", "P2", "P3"].map(
      (name) => getTeam(cup, name).id,
    ) as [string, string, string];

    await expect(
      ok(manage.rounds.post({ pairings: [[p1, p2]], byes: [] })),
    ).rejects.toThrow("400");
    await ok(manage.rounds.post({ pairings: [[p1, p2]], byes: [p3] }));
    await ok(manage.rounds.last.delete());
    cup = await ok(manage.rounds.post({ pairings: [[p1, p2]], byes: [p3] }));
    await expect(
      ok(manage.rounds.post({ pairings: [[p1, p3]], byes: [] })),
    ).rejects.toThrow("409");

    const game = await play(cup, "1. Runde", "P1", "P2");
    await expect(
      ok(manage.rounds.post({ pairings: [[p2, p3]], byes: [] })),
    ).rejects.toThrow("400");
    cup = await ok(manage.rounds.post({ pairings: [[p1, p3]], byes: [] }));
    expect(cup.stages.at(-1)).toMatchObject({ name: "Finale", bestOf: 3 });
    await expect(ok(admin.games({ id: game.id }).delete())).rejects.toThrow(
      "409",
    );
    await ok(manage.rounds.last.delete());
    await ok(admin.games({ id: game.id }).delete());
    // Ausgeblendete Spiele lassen sich wiederherstellen, die Runde bleibt deshalb
    await expect(ok(manage.rounds.last.delete())).rejects.toThrow(
      "ausgeblendet",
    );
  });
});

describe("Spieler verwalten", () => {
  const playOpen = (name1: string, name2: string) =>
    ok(
      guest.games.post({
        playedAt: new Date(),
        cupColors: [],
        sides: [
          { score: 10, players: [{ name: name1, score: 10 }] },
          { score: 3, players: [{ name: name2, score: 3 }] },
        ],
      }),
    );
  const getId = async (name: string) =>
    (await db.player.findFirstOrThrow({ where: { name } })).id;

  it("benennt um, der alte Name fuehrt weiter zum Spieler", async () => {
    await playOpen("Tipp Fehler", "Gegner");
    const id = await getId("Tipp Fehler");
    expect(
      (await guest.manage.players({ id }).patch({ name: "X" })).status,
    ).toBe(401);
    expect(
      await ok(admin.manage.players({ id }).patch({ name: "Tipp Richtig" })),
    ).toMatchObject({ id, name: "Tipp Richtig", slug: "tipp-richtig" });
    expect(
      (await playOpen("tipp fehler", "Gegner")).sides[0].players[0]!.player!.id,
    ).toBe(id);
    await expect(
      ok(admin.manage.players({ id }).patch({ name: "Gegner" })),
    ).rejects.toThrow("409");
    // Zurueckbenennen geht auch
    await ok(admin.manage.players({ id }).patch({ name: "Tipp Fehler" }));
    expect(
      (await playOpen("Tipp Richtig", "Gegner")).sides[0].players[0]!.player!
        .id,
    ).toBe(id);
  });

  it("fuehrt doppelte Spieler samt gleicher Teams zusammen", async () => {
    await playOpen("René Doppel", "Gegner");
    const names = ["Rene Doppel", "René Doppel"];
    const competitions: CompetitionDetail[] = [];
    for (const [index, name] of names.entries()) {
      const created = await ok(
        admin.manage.competitions.post({
          type: "tournament",
          name: `Merge ${index}`,
          settings,
        }),
      );
      competitions.push(
        await ok(
          admin.manage
            .competitions({ id: created.competition.id })
            .teams.post({ name: "Duo", players: [name, "Partner"] }),
        ),
      );
    }
    expect(competitions[0]!.teams[0]!.id).not.toBe(
      competitions[1]!.teams[0]!.id,
    );

    const [from, into] = [await getId(names[0]!), await getId(names[1]!)];
    await ok(
      admin.manage.players({ id: from }).merge.post({ intoPlayerId: into }),
    );
    const [first, second] = [
      await reload(competitions[0]!),
      await reload(competitions[1]!),
    ];
    expect(first.teams[0]!.id).toBe(second.teams[0]!.id);
    expect(
      (await playOpen("Rene Doppel", "Gegner")).sides[0].players[0]!.player!.id,
    ).toBe(into);
    await expect(
      ok(
        admin.manage
          .players({ id: into })
          .merge.post({ intoPlayerId: await getId("Gegner") }),
      ),
    ).rejects.toThrow("409");
    await expect(
      ok(
        admin.manage
          .players({ id: into })
          .merge.post({ intoPlayerId: await getId("Partner") }),
      ),
    ).rejects.toThrow("409");
  });
});

describe("Bilder", () => {
  // 1 x 1 Pixel, color macht den Inhalt unterschiedlich
  const png = (color = 0) =>
    new File(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
        new Uint8Array([color]),
      ],
      "bild.png",
      { type: "image/png" },
    );

  it("speichert das Bild eines Spielers und raeumt das alte weg", async () => {
    const { id } = await db.player.create({
      data: { name: "Bild Person", slug: "bild-person" },
    });
    const first = await ok(
      guest["player-images"]({ id }).put({ image: png() }),
    );
    const response = await fetch(`${api.baseUrl}/api/media/${first.imageId}`);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(
      Buffer.from(await response.arrayBuffer()).equals(
        Buffer.from(await png().arrayBuffer()),
      ),
    ).toBe(true);

    // Mit Endung (getMediaUrl) kommt dasselbe Bild
    const cached = await fetch(api.baseUrl + getMediaUrl(first.imageId));
    expect(cached.status).toBe(200);
    expect(cached.headers.get("content-type")).toBe("image/png");
    const invalid = await fetch(`${api.baseUrl}/api/media/quatsch.webp`);
    expect(invalid.status).toBeGreaterThanOrEqual(400);
    expect(invalid.status).toBeLessThan(500);

    const second = await ok(
      guest["player-images"]({ id }).put({ image: png(1) }),
    );
    expect(
      (await fetch(`${api.baseUrl}/api/media/${first.imageId}`)).status,
    ).toBe(404);
    expect(
      (await ok(guest.players.get())).find((player) => player.id === id)
        ?.imageId,
    ).toBe(second.imageId);
    expect(await readdir(api.mediaFolder)).toEqual([second.imageId]);

    await ok(guest["player-images"]({ id }).delete());
    expect(await readdir(api.mediaFolder)).toEqual([]);
  });

  it("lehnt ab, was kein Bild oder zu gross ist", async () => {
    const { id } = await db.player.findFirstOrThrow({
      where: { name: "Bild Person" },
    });
    const fake = new File(["<script>alert(1)</script>"], "bild.png", {
      type: "image/png",
    });
    await expect(
      ok(guest["player-images"]({ id }).put({ image: fake })),
    ).rejects.toThrow("400");
    const big = new File([png(), new Uint8Array(2 * 1024 * 1024)], "bild.png", {
      type: "image/png",
    });
    await expect(
      ok(guest["player-images"]({ id }).put({ image: big })),
    ).rejects.toThrow("422");
    await expect(
      ok(
        guest["player-images"]({ id: crypto.randomUUID() }).put({
          image: png(),
        }),
      ),
    ).rejects.toThrow("404");
    expect(await readdir(api.mediaFolder)).toEqual([]);
    expect(await db.media.count()).toBe(0);
  });

  it("laesst frueheren Jahren ihr Logo", async () => {
    const old = await ok(
      admin.manage.competitions.post({
        type: "cup",
        name: "Alt",
        season: "2040-41",
      }),
    );
    const {
      teams: [team],
    } = await ok(
      admin.manage
        .competitions({ id: old.competition.id })
        .teams.post({ name: "Logo", players: ["Logo Person"] }),
    );
    const upload = (id: string, color: number) =>
      ok(
        admin.manage
          .competitions({ id })
          .teams({ teamId: team!.id })
          .logo.put({ image: png(color) }),
      );
    const { imageId: oldLogo } = await upload(old.competition.id, 0);
    const current = await ok(
      admin.manage.competitions.post({
        type: "cup",
        name: "Neu",
        season: "2041-42",
        teamIds: [team!.id],
      }),
    );
    const { imageId: newLogo } = await upload(current.competition.id, 1);
    expect((await reload(old)).teams[0]!.logoId).toBe(oldLogo);
    expect((await reload(current)).teams[0]!.logoId).toBe(newLogo);
    expect(
      (
        await guest.manage
          .competitions({ id: old.competition.id })
          .teams({ teamId: team!.id })
          .logo.put({ image: png() })
      ).status,
    ).toBe(401);

    for (const { competition } of [old, current])
      await ok(admin.manage.competitions({ id: competition.id }).delete());
    expect(await db.team.count({ where: { id: team!.id } })).toBe(0);
    expect(await readdir(api.mediaFolder)).toEqual([]);
  });
});

describe("Shots", () => {
  it("merkt offene Shots, auch vor dem Speichern des Spiels", async () => {
    const gameId = crypto.randomUUID();
    const shots = await ok(
      guest.shots.post({
        shots: [{ name: "Shot Eins", teamName: "Team" }, { name: "Shot Zwei" }],
        gameId,
        isDrunk: false,
      }),
    );
    expect(shots).toHaveLength(2);
    await ok(
      guest.shots.post({ shots: [{ name: "Shot Eins" }], isDrunk: true }),
    );
    await ok(guest.shots({ id: shots[0]!.id }).patch({ isDrunk: true }));
    expect(
      (await ok(guest.shots.get({ query: { open: true } }))).map(
        (shot) => shot.player.name,
      ),
    ).toEqual(["Shot Zwei"]);
    expect(await ok(guest.shots.get({ query: {} }))).toHaveLength(3);
    await ok(guest.shots({ id: shots[0]!.id }).patch({ isDrunk: false }));
    expect(await ok(guest.shots.get({ query: { open: true } }))).toHaveLength(
      2,
    );
    expect(
      (await guest.shots({ id: gameId }).patch({ isDrunk: true })).status,
    ).toBe(404);
  });
});

describe("Orte verwalten", () => {
  const place = {
    name: "Neue Bude",
    address: "Weg 1",
    lat: 40,
    lng: 5,
    isFixed: true,
    radius: 80,
  };
  const playAt = (name: string, lat: number, playedAt = new Date()) =>
    ok(
      guest.games.post({
        playedAt,
        cupColors: [],
        location: { name, address: null, lat, lng: 5, approx: false },
        sides: [
          { score: 10, players: [{ name: "Platz Eins", score: 10 }] },
          { score: 4, players: [{ name: "Platz Zwei", score: 4 }] },
        ],
      }),
    );
  const getPlace = async (name: string) =>
    (await ok(guest.places.get())).find((entry) => entry.name === name);

  it("nimmt Spiele im Umkreis auf, auch schon eingetragene", async () => {
    expect((await guest.manage.places.post(place)).status).toBe(401);
    await playAt("Weg 1", 40.0003);
    await playAt("Fern", 41);
    const { id } = await ok(admin.manage.places.post(place));
    await playAt("Weg 3", 40.0004);
    expect(await getPlace("Neue Bude")).toMatchObject({
      id,
      games: 2,
      isFixed: true,
      radius: 80,
    });
    expect(await getPlace("Weg 1")).toBeUndefined();
    await expect(
      ok(admin.manage.places.post({ ...place, name: "neue bude", lat: 10 })),
    ).rejects.toThrow("409");
  });
  it("benennt um, fuehrt zusammen und loescht nur unbenutzte Orte", async () => {
    const [bude, far] = [
      (await getPlace("Neue Bude"))!,
      (await getPlace("Fern"))!,
    ];
    await ok(
      admin.manage.places({ id: bude.id }).put({ ...place, name: "Alte Bude" }),
    );
    await expect(
      ok(admin.manage.places({ id: bude.id }).delete()),
    ).rejects.toThrow("409");
    await ok(
      admin.manage.places({ id: far.id }).merge.post({ intoPlaceId: bude.id }),
    );
    expect(await getPlace("Alte Bude")).toMatchObject({ games: 3 });
    expect(await getPlace("Fern")).toBeUndefined();
    const { id } = await ok(
      admin.manage.places.post({ ...place, name: "Leer", lat: 20 }),
    );
    await ok(admin.manage.places({ id }).delete());
    expect(await getPlace("Leer")).toBeUndefined();
  });
  it("gibt Turnierspielen den Ort des Turniers", async () => {
    const { id } = (await getPlace("Alte Bude"))!;
    let detail = await createTournament("Orts Open", ["O", "P", "Q", "R"]);
    const manage = admin.manage.competitions({ id: detail.competition.id });
    await expect(
      ok(manage.patch({ locationId: crypto.randomUUID() })),
    ).rejects.toThrow("400");
    await ok(manage.patch({ locationId: id }));
    detail = await ok(
      manage.groups.put({
        groups: [
          ["O", "P"],
          ["Q", "R"],
        ].map((names) => names.map((name) => getTeam(detail, name).id)),
        advancingTeamsPerGroup: 2,
      }),
    );
    const game = await play(detail, "Gruppe A", "O", "P");
    expect(game.location).toMatchObject({ id, name: "Alte Bude" });
    expect((await getPlace("Alte Bude"))!.games).toBe(4);
    expect(
      (await ok(guest.games.get({ query: { locationId: id } }))).total,
    ).toBe(4);
    // Beim Bearbeiten bleibt der Ort am Turnier haengen
    const { name, address, lat, lng } = game.location!;
    await ok(
      admin.games({ id: game.id }).put({
        stageId: game.stage!.id,
        matchupId: game.matchupId,
        playedAt: game.playedAt,
        cupColors: [],
        location: { name, address, lat, lng, approx: false },
        sides: game.sides.map(({ team, players }, index) => ({
          teamId: team!.id,
          score: index ? 6 : 10,
          players: players.map(() => ({ name: "", score: null })),
        })) as GameCreate["sides"],
      }),
    );
    expect(
      (await db.game.findUniqueOrThrow({ where: { id: game.id } })).locationId,
    ).toBeNull();
  });
});

describe("Nackte Meilen", () => {
  it("ergeben sich aus Spielen ohne Treffer und werden als gelaufen eingetragen", async () => {
    const create = (score: number) =>
      ok(
        guest.games.post({
          playedAt: new Date(),
          cupColors: [],
          sides: [
            { score: 10, players: [{ name: "Meilen Sieger", score: 10 }] },
            { score, players: [{ name: "Meilen Läufer", score }] },
          ],
        }),
      );
    const [first, second] = [await create(0), await create(0)];
    await create(1);
    const getOpen = async () =>
      (await ok(guest.miles.get())).open.find(
        ({ player }) => player.name === "Meilen Läufer",
      );
    const { player, gameIds } = (await getOpen())!;
    expect(gameIds).toEqual([second.id, first.id]);
    expect(
      (await ok(guest.games.get({ query: { ids: gameIds } }))).games
        .map(({ id }) => id)
        .sort(),
    ).toEqual([...gameIds].sort());
    expect(
      (await ok(guest.games.get({ query: { ids: [first.id] } }))).total,
    ).toBe(1);

    const run = {
      playerId: player.id,
      gameId: first.id,
      completedAt: "2026-12-24",
    };
    expect((await guest.manage.miles.post(run)).status).toBe(401);
    await expect(
      ok(admin.manage.miles.post({ ...run, completedAt: "2999-01-01" })),
    ).rejects.toThrow("400");
    const { runs } = await ok(admin.manage.miles.post(run));
    expect(runs[0]).toMatchObject({
      player: { name: "Meilen Läufer" },
      gameId: first.id,
      completedAt: new Date("2026-12-24"),
    });
    await expect(ok(admin.manage.miles.post(run))).rejects.toThrow("409");
    expect((await getOpen())!.gameIds).toEqual([second.id]);
    await ok(
      guest.shots.post({ shots: [{ name: "Meilen Läufer" }], isDrunk: false }),
    );
    expect(await ok(guest.players({ slug: player.slug }).debts.get())).toEqual({
      miles: 1,
      shots: 1,
    });
    expect((await ok(guest.highlights.get())).miles).toMatchObject({
      done: 1,
      lastRun: { player: { name: "Meilen Läufer" } },
    });
    await ok(admin.manage.miles({ id: runs[0]!.id }).delete());
    expect((await getOpen())!.gameIds).toHaveLength(2);
  });
});

const LOGO = new File(
  [
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  ],
  "logo.png",
  { type: "image/png" },
);

describe("Naechstes Turnier und Anmeldung", () => {
  const tomorrow = new Date(Date.now() + 86_400_000);
  const register = (
    slug: string,
    teamName: string,
    player1: string,
    player2: string,
    logo?: File,
  ) =>
    ok(
      guest
        .competitions({ slug })
        .registrations.post({ teamName, player1, player2, logo }),
    );

  it("nimmt nur bei offener Anmeldung Teams an und macht daraus Teams", async () => {
    const detail = await createTournament("Anmelde Open", ["Schon Da"]);
    const { id, slug } = detail.competition;
    const manage = admin.manage.competitions({ id });
    await expect(register(slug, "Neu", "Reg Eins", "Reg Zwei")).rejects.toThrow(
      "409",
    );
    await expect(ok(manage.patch({ isNext: true }))).rejects.toThrow("400");
    await ok(
      manage.patch({
        isNext: true,
        isRegistrationOpen: true,
        startsAt: tomorrow,
        info: "Mit Hotdogs",
      }),
    );
    expect(await db.competition.count({ where: { isNext: true } })).toBe(1);
    const highlights = await ok(guest.highlights.get());
    expect(highlights.next).toMatchObject({
      slug,
      isRegistrationOpen: true,
      startsAt: tomorrow,
    });
    expect(highlights.registrations).toMatchObject([{ slug, place: null }]);

    await register(slug, "Neu", "Reg Eins", "Reg Zwei", LOGO);
    const logoId = (
      await db.registration.findFirstOrThrow({ where: { competitionId: id } })
    ).logoId!;
    await expect(register(slug, "neu", "Reg Drei", "Reg Vier")).rejects.toThrow(
      "409",
    );
    await expect(
      register(slug, "Schon da", "Reg Drei", "Reg Vier"),
    ).rejects.toThrow("409");
    await expect(
      register(slug, "Anders", "reg eins", "Reg Vier"),
    ).rejects.toThrow("Team angemeldet");
    await expect(
      register(slug, "Anders", "Reg Drei", "reg drei"),
    ).rejects.toThrow("400");
    const [first, second] = await register(
      slug,
      "Zweite",
      "Reg Drei",
      "Reg Vier",
    );
    // Erst mit dem Annehmen entstehen Spieler
    expect(
      await db.player.count({ where: { name: { startsWith: "Reg " } } }),
    ).toBe(0);

    expect(
      (await guest.manage.registrations({ id: first!.id }).accept.post())
        .status,
    ).toBe(401);
    const accepted = await ok(
      admin.manage.registrations({ id: first!.id }).accept.post(),
    );
    expect(getTeam(accepted, "Neu")).toMatchObject({
      logoId,
      players: [{ name: "Reg Eins" }, { name: "Reg Zwei" }],
    });
    await ok(admin.manage.registrations({ id: second!.id }).delete());
    expect(await ok(guest.competitions({ slug }).registrations.get())).toEqual(
      [],
    );

    await ok(
      manage.groups.put({
        groups: [accepted.teams.map((team) => team.id)],
        advancingTeamsPerGroup: 2,
      }),
    );
    await expect(
      register(slug, "Spaet", "Reg Fuenf", "Reg Sechs"),
    ).rejects.toThrow("409");
    await expect(
      ok(manage.patch({ isRegistrationOpen: true })),
    ).rejects.toThrow("409");
  });
});

describe("Spieler loeschen", () => {
  it("laesst die Spiele mit leerem Platz stehen", async () => {
    const game = await ok(
      guest.games.post({
        playedAt: new Date(),
        cupColors: [],
        sides: [
          { score: 10, players: [{ name: "Weg Damit", score: 10 }] },
          { score: 0, players: [{ name: "Bleibt Da", score: 0 }] },
        ],
      }),
    );
    const id = game.sides[0].players[0]!.player!.id;
    await ok(
      guest.shots.post({ shots: [{ name: "Weg Damit" }], isDrunk: false }),
    );
    expect((await guest.manage.players({ id }).delete()).status).toBe(401);
    await ok(admin.manage.players({ id }).delete());
    const [side] = (await ok(guest.games({ id: game.id }).get())).sides;
    expect(side).toMatchObject({
      score: 10,
      players: [{ player: null, score: 10 }],
    });
    expect(
      (await guest.players({ slug: "weg-damit" }).get({ query: {} })).status,
    ).toBe(404);
    expect(
      (await ok(guest.players({ slug: "bleibt-da" }).get({ query: {} })))
        .gameCount,
    ).toBe(1);
  });
  it("schuetzt Spieler in laufenden Wettbewerben", async () => {
    const detail = await createTournament("Laeuft Open", ["Mitten Drin"]);
    await ok(
      admin.manage
        .competitions({ id: detail.competition.id })
        .patch({ startsAt: new Date() }),
    );
    const { id } = getTeam(detail, "Mitten Drin").players[0]!;
    await expect(ok(admin.manage.players({ id }).delete())).rejects.toThrow(
      "Laeuft Open",
    );
  });
});
