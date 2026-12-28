import { describe, expect, it } from "vitest";
import {
  applyAction,
  canHoldBall,
  canReRack,
  createInitialState,
  getAllowedThrowers,
  getFireState,
  getHittableCups,
  getNachwurfThrowsLeft,
  getPlayerOpenThrows,
  getStandingCups,
  getTeamPoints,
  KNECHT_RULES,
  previewHit,
  replay,
  type KnechtAction,
  type KnechtConfig,
  type KnechtState,
} from "@bipo/shared";
import { planEdit } from "../app/utils/knechtEditRepair";

// Reihenfolge beide werfen -> On Fire -> Balls Back -> Nachwurf (Regelversion 2) und die alte Reihenfolge fuer Spiele ohne Version

const NEW: KnechtConfig = {
  playerCounts: [2, 2],
  startTeamIndex: 0,
  rules: KNECHT_RULES,
};
const OLD: KnechtConfig = { playerCounts: [2, 2], startTeamIndex: 0 };

let clock = 0;
const hit = (
  player: number,
  cup: number,
  extra: Partial<Extract<KnechtAction, { type: "throw" }>> = {},
): KnechtAction => ({
  type: "throw",
  player,
  outcome: "hit",
  cup,
  time: ++clock,
  ...extra,
});
const miss = (player: number): KnechtAction => ({
  type: "throw",
  player,
  outcome: "miss",
  time: ++clock,
});
const caught = (player: number, catcher: number): KnechtAction => ({
  type: "trickshot",
  player,
  catcher,
  time: ++clock,
});

const play = (actions: KnechtAction[], config = NEW) => {
  const { state, error } = replay(config, actions);
  expect(error).toBeNull();
  return state;
};
const types = (state: KnechtState, count: number) =>
  state.turns.slice(-count).map((turn) => `${turn.playerIndex}:${turn.type}`);
const otherTeam = [miss(0), miss(1)];
// Spieler 0 (und optional 1) hat schon 2 Treffer in Folge, Team 0 ist am Zug. Becher 0 und 1 (bei beiden 0-3) sind weg
const WARM = [
  hit(0, 0),
  miss(1),
  ...otherTeam,
  hit(0, 1),
  miss(1),
  ...otherTeam,
];
const BOTH_WARM = [hit(0, 0), hit(1, 1), hit(0, 2), hit(1, 3)]; // Serie 2:2, naechste Balls-Back-Runde
// Team 1 hat alles abgeraeumt, Team 0 ist im Nachwurf: eigene Becher von Team 0 bringen den Punkt dem Gegner
const NACHWURF = [
  ...WARM,
  {
    type: "ownCup",
    team: 0,
    player: 0,
    cups: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    time: 0,
  } as KnechtAction,
];

describe("Neue Reihenfolge im normalen Zug", () => {
  it("A On Fire mit dem ersten Ball: B wirft zuerst, verfehlt B, spielt A direkt sein On Fire aus", () => {
    const banked = play([...WARM, hit(0, 2)]);
    expect(banked.turns.at(-1)!.type).toBe("onfire");
    expect(getAllowedThrowers(banked)).toEqual([1]);
    expect(getPlayerOpenThrows(banked, 0, 0)).toEqual(["onfire"]);
    expect(getFireState(banked, 0, 0)).toBe("on-fire");

    const running = play([...WARM, hit(0, 2), miss(1)]);
    expect(running.activeTeamIndex).toBe(0);
    expect(getAllowedThrowers(running)).toEqual([0]);
    expect(canHoldBall(running, 0)).toBe(true);
    expect(canHoldBall(running, 1)).toBe(false);
    expect(running.round.fireRun).toEqual({ player: 0, open: true });

    const twoMore = play([...WARM, hit(0, 2), miss(1), hit(0, 3), hit(0, 4)]);
    expect(getAllowedThrowers(twoMore)).toEqual([0]);
    expect(types(twoMore, 2)).toEqual(["0:onfire", "0:onfire"]);
    const done = play([
      ...WARM,
      hit(0, 2),
      miss(1),
      hit(0, 3),
      hit(0, 4),
      miss(0),
    ]);
    expect(done.activeTeamIndex).toBe(1);
    expect(done.fireRuns).toEqual([]);
    expect(getFireState(done, 0, 0)).toBeNull();
  });

  it("A On Fire mit dem zweiten Ball nach einem Fehlwurf von B: der Lauf folgt sofort", () => {
    const state = play([...WARM, miss(1), hit(0, 2)]);
    expect(state.activeTeamIndex).toBe(0);
    expect(getAllowedThrowers(state)).toEqual([0]);
    expect(play([...WARM, miss(1), hit(0, 2), miss(0)]).activeTeamIndex).toBe(
      1,
    );
  });

  it("beide treffen: As Lauf startet erst nach Bs Ball, danach Balls Back fuer beide", () => {
    const run = play([...WARM, hit(0, 2), hit(1, 3)]);
    expect(run.round.fireRun).toEqual({ player: 0, open: true });
    expect(getAllowedThrowers(run)).toEqual([0]);
    expect(getStandingCups(run.racks[1])).toEqual([4, 5, 6, 7, 8, 9]);
    expect(getPlayerOpenThrows(run, 0, 0)).toEqual(["onfire", "ballsback"]);
    expect(getPlayerOpenThrows(run, 0, 1)).toEqual(["ballsback"]);
    expect(run.events).not.toContain("ballsback");

    const back = play([...WARM, hit(0, 2), hit(1, 3), hit(0, 4), miss(0)]);
    expect(types(back, 2)).toEqual(["0:onfire", "0:miss"]);
    expect(back.activeTeamIndex).toBe(0);
    expect(back.round.ballsBack).toBe(true);
    expect(back.events).toContain("ballsback");
    expect(getAllowedThrowers(back)).toEqual([0, 1]);
    expect(getPlayerOpenThrows(back, 0, 0)).toEqual(["ballsback"]);
    expect(
      play([
        ...WARM,
        hit(0, 2),
        hit(1, 3),
        hit(0, 4),
        miss(0),
        miss(0),
        miss(1),
      ]).activeTeamIndex,
    ).toBe(1);
  });

  it("Balls Back nach dem Lauf kann wieder Balls Back bringen, B wird dort On Fire", () => {
    const start = [
      ...WARM,
      hit(0, 2),
      hit(1, 3),
      miss(0),
      hit(0, 4),
      hit(1, 5),
    ];
    const again = play(start);
    expect(again.round.ballsBack).toBe(true);
    expect(again.fireRuns).toEqual([]);
    const run = play([...start, miss(0), hit(1, 6)]);
    expect(run.round.fireRun?.player).toBe(1);
    expect(play([...start, miss(0), hit(1, 6), miss(1)]).activeTeamIndex).toBe(
      1,
    );
  });

  it("beide On Fire: jeder einen Lauf, in der Reihenfolge, in der sie ihn verdient haben, dann Balls Back", () => {
    const start = [...BOTH_WARM, hit(1, 4), hit(0, 5)];
    const first = play(start);
    expect(first.round.fireRun?.player).toBe(1);
    expect(getPlayerOpenThrows(first, 0, 0)).toEqual(["onfire", "ballsback"]);
    const second = play([...start, hit(1, 6), miss(1)]);
    expect(second.round.fireRun?.player).toBe(0);
    const back = play([...start, hit(1, 6), miss(1), hit(0, 7), miss(0)]);
    expect(back.round.ballsBack).toBe(true);
    expect(getTeamPoints(back)).toEqual([8, 0]);
    expect(
      play([...start, miss(1), miss(0), miss(0), miss(1)]).activeTeamIndex,
    ).toBe(1);
  });

  it("On Fire erst in der Balls-Back-Runde verdient", () => {
    const state = play([...BOTH_WARM, miss(0), hit(1, 4)]);
    expect(state.round.fireRun?.player).toBe(1);
    expect(
      play([...BOTH_WARM, miss(0), hit(1, 4), miss(1)]).activeTeamIndex,
    ).toBe(1);
  });

  it("nach dem Lauf beginnt die Serie neu, auch ueber den Zug des Gegners", () => {
    const run = [...WARM, hit(0, 2), miss(1), hit(0, 3), miss(0), ...otherTeam];
    const state = play([...run, hit(0, 4), miss(1)]);
    expect(state.activeTeamIndex).toBe(1);
    expect(state.streaks[0][0]).toBe(1);
    const warm = play([
      ...run,
      hit(0, 4),
      miss(1),
      ...otherTeam,
      hit(0, 5),
      miss(1),
    ]);
    // Heaten Up bleibt sichtbar, waehrend das andere Team wirft
    expect(warm.activeTeamIndex).toBe(1);
    expect(getFireState(warm, 0, 0)).toBe("heating-up");
  });

  it("A On Fire, B trifft denselben Becher: Bombe, 3 Becher weg, dann As Lauf, dann Balls Back", () => {
    const bomb = [...WARM, hit(0, 2), hit(1, 2, { extraCups: [3, 4] })];
    const run = play(bomb);
    expect(run.turns.at(-1)!.type).toBe("bomb");
    expect(getStandingCups(run.racks[1])).toEqual([5, 6, 7, 8, 9]);
    expect(run.round.fireRun).toEqual({ player: 0, open: true });
    expect(getAllowedThrowers(run)).toEqual([0]);
    const back = play([...bomb, hit(0, 5), miss(0)]);
    expect(back.round.ballsBack).toBe(true);
    expect(getStandingCups(back.racks[1])).toEqual([6, 7, 8, 9]);
  });

  it("Bombe als 3. Treffer bringt ebenfalls On Fire", () => {
    const state = play([...WARM, hit(1, 2), hit(0, 2, { extraCups: [3, 4] })]);
    expect(state.events).toEqual(["bomb", "on-fire"]);
    expect(getPlayerOpenThrows(state, 0, 0)).toEqual(["onfire", "ballsback"]);
    // Im Lauf gibt es keine Bombe
    expect(
      getHittableCups(
        play([...WARM, hit(1, 2), hit(0, 2, { extraCups: [3, 4] }), hit(0, 5)]),
      ),
    ).toEqual([6, 7, 8, 9]);
  });

  it("Bouncer im Lauf nimmt zwei Becher und der Lauf geht weiter", () => {
    const state = play([
      ...WARM,
      hit(0, 2, { bouncer: true, extraCups: [3] }),
      miss(1),
      hit(0, 4, { bouncer: true, extraCups: [5] }),
    ]);
    expect(state.turns.at(-1)).toMatchObject({
      type: "onfire",
      data: { cupIndex: 4, cupIndex2: 5, bouncer: true },
    });
    expect(getAllowedThrowers(state)).toEqual([0]);
    expect(getTeamPoints(state)).toEqual([6, 0]);
  });

  it("gefangener Fehlwurf im Lauf: der Faenger wirft noch einmal, dann ist der Zug vorbei", () => {
    const start = [...WARM, hit(0, 2), miss(1), caught(0, 1)];
    const open = play(start);
    expect(getAllowedThrowers(open)).toEqual([1]);
    expect(getPlayerOpenThrows(open, 0, 1)).toEqual(["trickshot"]);
    expect(getPlayerOpenThrows(open, 0, 0)).toEqual([]);
    expect(getFireState(open, 0, 0)).toBeNull();
    const state = play([...start, hit(1, 3)]);
    expect(state.turns.at(-1)!.type).toBe("hit");
    expect(state.activeTeamIndex).toBe(1);
    // Auch wer den eigenen Ball faengt, wirft nur noch einmal
    expect(
      play([...WARM, hit(0, 2), miss(1), caught(0, 0), hit(0, 3)])
        .activeTeamIndex,
    ).toBe(1);
  });

  it("ein Trickshot des Mitspielers loescht den gemerkten Lauf nicht, der Treffer des Faengers zaehlt fuer Balls Back", () => {
    const state = play([...WARM, hit(0, 2), caught(1, 0), hit(0, 3)]);
    expect(state.turns.at(-1)!.type).toBe("ballsback");
    expect(state.round.fireRun?.player).toBe(0);
    expect(
      play([...WARM, hit(0, 2), caught(1, 0), hit(0, 3), miss(0)]).round
        .ballsBack,
    ).toBe(true);
  });

  it("kein Re-Rack in der Balls-Back-Runde und im Lauf", () => {
    const run = play([...WARM, hit(0, 2), hit(1, 3)]);
    expect(getStandingCups(run.racks[1])).toHaveLength(6);
    expect(canReRack(run)).toBe(false);
    const back = play([...WARM, hit(0, 2), hit(1, 3), miss(0)]);
    expect(back.round).toMatchObject({ throwCount: 0, ballsBack: true });
    expect(canReRack(back)).toBe(false);
    expect(
      canReRack(
        play([
          ...WARM,
          hit(0, 2),
          hit(1, 3),
          miss(0),
          miss(0),
          miss(1),
          ...otherTeam,
        ]),
      ),
    ).toBe(true);
  });

  it("eigene Becher und Strafbier unterbrechen den Lauf nicht", () => {
    const state = play([
      ...WARM,
      hit(0, 2),
      miss(1),
      hit(0, 3),
      { type: "ownCup", team: 1, player: 0, cups: [9], time: 0 },
      { type: "elbow", team: 0, player: 0, card: "red", cups: [0], time: 0 },
    ]);
    expect(getAllowedThrowers(state)).toEqual([0]);
    expect(state.round.fireRun).toEqual({ player: 0, open: true });
  });
});

describe("Neue Reihenfolge am Spielende", () => {
  // Team 1 stehen noch die Becher 8 und 9
  const LAST_TWO = [
    ...WARM,
    {
      type: "ownCup",
      team: 1,
      player: 0,
      cups: [2, 3, 4, 5, 6, 7],
      time: 0,
    } as KnechtAction,
  ];

  it("letzter Becher im Lauf beendet ihn, es folgt der Nachwurf des Gegners", () => {
    const state = play([...LAST_TWO, hit(0, 8), miss(1), hit(0, 9)]);
    expect(state.turns.at(-1)!.type).toBe("lastCup");
    expect(state.nachwurfTeamIndex).toBe(1);
    expect(state.fireRuns).toEqual([]);
    expect(state.round.fireRun).toBeUndefined();
  });

  it("meldet beim letzten Becher weder Heaten Up noch On Fire, das Symbol am Namen erlischt", () => {
    // Spieler 0 trifft mit dem dritten Treffer in Folge den letzten Becher: niemand wirft weiter
    const last = play([
      ...WARM,
      {
        type: "ownCup",
        team: 1,
        player: 0,
        cups: [2, 3, 4, 5, 6, 7, 8],
        time: 0,
      },
      hit(0, 9),
    ]);
    expect(last.turns.at(-1)!.type).toBe("lastCup");
    expect(last.streaks[0][0]).toBe(3);
    expect(last.events).not.toContain("on-fire");
    expect(last.events).not.toContain("heating-up");
    expect(last.fireRuns).toEqual([]);
    expect(getFireState(last, 0, 0)).toBeNull();
  });

  it("B trifft den letzten Becher, As gemerkter Lauf verfaellt", () => {
    const state = play([...LAST_TWO, hit(0, 8), hit(1, 9)]);
    expect(state.nachwurfTeamIndex).toBe(1);
    expect(state.fireRuns).toEqual([]);
  });

  it("beide Baelle im letzten Becher sind weiter der Sofortsieg", () => {
    const double = play([
      ...WARM,
      {
        type: "ownCup",
        team: 1,
        player: 0,
        cups: [2, 3, 4, 5, 6, 7, 8],
        time: 0,
      },
      hit(0, 9),
      hit(1, 9),
    ]);
    expect(double).toMatchObject({
      status: "over",
      winnerTeamIndex: 0,
      endReason: "doubleLastCup",
    });
  });

  it("Gegner wirft im Lauf seinen letzten Becher selbst um: Nachwurf", () => {
    const state = play([
      ...LAST_TWO,
      hit(0, 8),
      miss(1),
      { type: "ownCup", team: 1, player: 0, cups: [9], time: 0 },
    ]);
    expect(state.nachwurfTeamIndex).toBe(1);
    expect(state.round.fireRun).toBeUndefined();
  });
});

describe("Neue Reihenfolge im Nachwurf", () => {
  it("nur A trifft und ist On Fire: B, dann As Lauf, dann As Wurf aus dem Nachwurf", () => {
    const banked = play([...NACHWURF, hit(0, 2)]);
    expect(banked.nachwurfTeamIndex).toBe(0);
    expect(getPlayerOpenThrows(banked, 0, 0)).toEqual(["onfire", "nachwurf"]);
    expect(getPlayerOpenThrows(banked, 0, 1)).toEqual(["nachwurf"]);
    expect(getNachwurfThrowsLeft(banked)).toBe(3);

    const run = play([...NACHWURF, hit(0, 2), miss(1)]);
    expect(run.round.fireRun?.player).toBe(0);
    expect(getPlayerOpenThrows(run, 0, 0)).toEqual(["onfire", "nachwurf"]);
    // Treffer im Lauf bringen keine weiteren Wuerfe
    const after = play([
      ...NACHWURF,
      hit(0, 2),
      miss(1),
      hit(0, 3),
      hit(0, 4),
      miss(0),
    ]);
    expect(after.round.fireRun).toBeUndefined();
    expect(getPlayerOpenThrows(after, 0, 0)).toEqual(["nachwurf"]);
    expect(getNachwurfThrowsLeft(after)).toBe(1);
    expect(
      play([...NACHWURF, hit(0, 2), miss(1), miss(0), miss(0)]),
    ).toMatchObject({ status: "over", winnerTeamIndex: 1 });
  });

  it("beide treffen: On Fire, Balls Back, dann je ein Nachwurf", () => {
    const run = play([...NACHWURF, hit(0, 2), hit(1, 3)]);
    expect(getAllowedThrowers(run)).toEqual([0]);
    expect(getPlayerOpenThrows(run, 0, 0)).toEqual([
      "onfire",
      "ballsback",
      "nachwurf",
    ]);
    expect(getPlayerOpenThrows(run, 0, 1)).toEqual(["ballsback", "nachwurf"]);
    expect(getNachwurfThrowsLeft(run)).toBe(5);
    const back = play([...NACHWURF, hit(0, 2), hit(1, 3), hit(0, 4), miss(0)]);
    expect(back.round).toMatchObject({ ballsBack: true, fixedOwners: [0, 1] });
    expect(getPlayerOpenThrows(back, 0, 0)).toEqual(["ballsback", "nachwurf"]);
    expect(getNachwurfThrowsLeft(back)).toBe(4);
    const rest = play([
      ...NACHWURF,
      hit(0, 2),
      hit(1, 3),
      miss(0),
      miss(0),
      miss(1),
    ]);
    expect(rest.round.ballsBack).toBe(false);
    expect(getNachwurfThrowsLeft(rest)).toBe(2);
    expect(
      play([
        ...NACHWURF,
        hit(0, 2),
        hit(1, 3),
        miss(0),
        miss(0),
        miss(1),
        miss(0),
        miss(1),
      ]).status,
    ).toBe("over");
  });

  it("ohne On Fire bleibt die Zahl der Wuerfe wie in der alten Reihenfolge", () => {
    const cold = [
      miss(0),
      miss(1),
      ...otherTeam,
      {
        type: "ownCup",
        team: 0,
        player: 0,
        cups: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        time: 0,
      } as KnechtAction,
      hit(0, 0),
      hit(1, 1),
      miss(0),
      hit(1, 2),
    ];
    expect(getNachwurfThrowsLeft(play(cold))).toBe(
      getNachwurfThrowsLeft(play(cold, OLD)),
    );
    expect(getAllowedThrowers(play(cold))).toEqual(
      getAllowedThrowers(play(cold, OLD)),
    );
  });

  it("raeumt der Lauf alles ab, geht es in die Verlaengerung ohne gemerkte Laeufe und Serien", () => {
    const state = play([
      ...NACHWURF,
      hit(0, 2),
      miss(1),
      ...[3, 4, 5, 6, 7, 8, 9].map((cup) => hit(0, cup)),
    ]);
    expect(state.overtimeCount).toBe(1);
    expect(state.activeTeamIndex).toBe(1);
    expect(state.fireRuns).toEqual([]);
    expect(state.streaks).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });
});

describe("Andere Besetzungen", () => {
  it("1 gegen 1: kein On Fire", () => {
    const solo: KnechtConfig = {
      playerCounts: [1, 1],
      startTeamIndex: 0,
      rules: KNECHT_RULES,
    };
    const state = play([hit(0, 0), hit(0, 1), hit(0, 2)], solo);
    expect(state.turns.map((turn) => turn.type)).toEqual([
      "hit",
      "ballsback",
      "hit",
    ]);
    expect(state.fireRuns).toEqual([]);
    expect(getPlayerOpenThrows(state, 0, 0)).toEqual(["ballsback"]);
    expect(
      getPlayerOpenThrows(play([hit(0, 0), hit(0, 1)], solo), 0, 0),
    ).toEqual(["ballsback", "ballsback"]);
  });

  it.each([3, 4])(
    "%i Spieler: den zweiten Ball darf jeder andere werfen, danach der Lauf",
    (count) => {
      const config: KnechtConfig = {
        playerCounts: [count, count],
        startTeamIndex: 0,
        rules: KNECHT_RULES,
      };
      const banked = play([...WARM, hit(0, 2)], config);
      expect(getAllowedThrowers(banked)).toEqual(
        Array.from({ length: count - 1 }, (_, index) => index + 1),
      );
      const run = play([...WARM, hit(0, 2), hit(2, 3)], config);
      expect(getAllowedThrowers(run)).toEqual([0]);
      // Balls Back: noch offen, wer wirft
      expect(getPlayerOpenThrows(run, 0, 0)).toEqual(["onfire", "ballsback"]);
      expect(getPlayerOpenThrows(run, 0, 1)).toEqual(["ballsback"]);
      expect(
        getAllowedThrowers(
          play([...WARM, hit(0, 2), hit(2, 3), miss(0)], config),
        ),
      ).toHaveLength(count);
    },
  );
});

describe("Alte Reihenfolge (Spiele ohne Regelversion)", () => {
  it("wirft On Fire sofort weiter, danach kommt der Mitspieler", () => {
    const state = play([...WARM, hit(0, 2)], OLD);
    expect(getAllowedThrowers(state)).toEqual([0]);
    expect(getPlayerOpenThrows(state, 0, 0)).toEqual(["onfire"]);
    expect("fireRuns" in state).toBe(false);
    expect(
      getAllowedThrowers(play([...WARM, hit(0, 2), miss(0)], OLD)),
    ).toEqual([1]);
    expect(
      getPlayerOpenThrows(play([...NACHWURF, hit(0, 2)], OLD), 0, 0),
    ).toEqual(["onfire", "nachwurf"]);
  });

  it("dieselben Wuerfe passen nicht zur anderen Reihenfolge", () => {
    const actions = [...WARM, hit(0, 2), hit(0, 3)];
    expect(replay(OLD, actions).error).toBeNull();
    expect(replay(NEW, actions).error?.index).toBe(actions.length - 1);
  });

  // Pruefsummen aus dem Regelwerk vor der neuen Reihenfolge: alte Spiele muessen Byte fuer Byte gleich nachgespielt werden
  it("ergibt fuer zufaellige Spiele denselben Stand wie frueher", () => {
    expect(
      LINEUPS.map((playerCounts) =>
        hashGames({ playerCounts, startTeamIndex: 0 }, 60),
      ),
    ).toEqual(GOLDEN);
  }, 60_000);
});

describe("Bearbeiten", () => {
  const names = (team: number, player: number) => `T${team}P${player}`;
  it("verschiebt bei beiden Reihenfolgen nichts stillschweigend und bleibt spielbar", () => {
    const actions = [
      ...WARM,
      hit(0, 2),
      miss(1),
      hit(0, 3),
      miss(0),
      ...otherTeam,
    ];
    // Becher im Lauf korrigiert
    const cup = planEdit(NEW, actions, actions.length - 4, hit(0, 7), names);
    expect(cup.error).toBeNull();
    expect(replay(NEW, cup.actions).error).toBeNull();
    // Aus dem 3. Treffer wird ein Fehlwurf: der Lauf gehoert nicht mehr dazu
    expect(planEdit(NEW, actions, WARM.length, miss(0), names).error).toMatch(
      /andere Team/,
    );
    const old = [...WARM, hit(0, 2), hit(0, 3), miss(0), miss(1), ...otherTeam];
    const plan = planEdit(OLD, old, WARM.length + 1, hit(0, 7), names);
    expect(plan.error).toBeNull();
    expect(replay(OLD, plan.actions).error).toBeNull();
  });
});

// ─── Zufallsspiele fuer den Vergleich mit dem frueheren Regelwerk ───
const LINEUPS: [number, number][] = [
  [1, 1],
  [2, 2],
  [2, 1],
  [3, 3],
  [4, 4],
];
const GOLDEN: string[] = [
  "d96a7315",
  "c6ce3046",
  "2f40e85d",
  "8ac5df8f",
  "b44528c4",
];

const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const randomGame = (config: KnechtConfig, seed: number): KnechtState => {
  const random = createRandom(seed);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const accuracy = 0.3 + random() * 0.5;
  let state = createInitialState({ ...config, startTeamIndex: seed % 2 });
  for (let time = 1; state.status === "playing"; time++) {
    const team = state.activeTeamIndex;
    const player = pick(getAllowedThrowers(state));
    const roll = random();
    const side = pick([0, 1]);
    const standing = getStandingCups(state.racks[side]);
    let action: KnechtAction = { type: "throw", player, outcome: "miss", time };
    if (canReRack(state) && roll < 0.3) action = { type: "reRack", time };
    else if (roll < 0.01 && standing.length)
      action = {
        type: "ownCup",
        team: side,
        player: 0,
        cups: [pick(standing)],
        time,
      };
    else if (roll < 0.02 && standing.length)
      action = {
        type: "elbow",
        team: side,
        player: 0,
        card: "red",
        cups: [pick(standing)],
        time,
      };
    else if (roll < 0.05)
      action = {
        type: "trickshot",
        player,
        catcher: Math.floor(random() * config.playerCounts[team]),
        time,
      };
    else if (random() < accuracy) {
      const cup = pick(getHittableCups(state));
      const bouncer = random() < 0.1;
      const { extrasNeeded, extraCandidates } = previewHit(
        state,
        cup,
        bouncer,
        player,
      );
      action = {
        type: "throw",
        player,
        outcome: "hit",
        cup,
        bouncer,
        extraCups: extraCandidates.slice(0, extrasNeeded),
        time,
      };
    }
    state = applyAction(state, action);
  }
  return state;
};

const hashGames = (config: KnechtConfig, games: number) => {
  let hash = 0x811c9dc5;
  for (let seed = 1; seed <= games; seed++) {
    const text = JSON.stringify(randomGame(config, seed));
    for (let index = 0; index < text.length; index++)
      hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(16);
};
