import { describe, it, expect } from "vitest";
import {
  findFormation,
  getAllowedThrowers,
  getStandingCups,
  replay,
  type KnechtAction,
  type KnechtConfig,
} from "@bipo/shared";
import {
  getCelebrations,
  isCelebrationShown,
  type KnechtCelebrationKind,
} from "../../../packages/ui/app/composables/useKnechtGame";
import { CELEBRATION_LOOKS } from "../../../packages/ui/app/utils/knechtCelebrationLooks";
import { KNECHT_ICONS } from "../../../packages/ui/app/utils/knechtIcons";

const DUO: KnechtConfig = { playerCounts: [2, 2], startTeamIndex: 0 };
const hit = (
  player: number,
  cup: number,
  extra: Partial<Extract<KnechtAction, { type: "throw" }>> = {},
): KnechtAction => ({
  type: "throw",
  player,
  outcome: "hit",
  cup,
  time: 0,
  ...extra,
});

// Animationen der letzten Aktion
const celebrationsOf = (actions: KnechtAction[]) => {
  const before = replay(DUO, actions.slice(0, -1)).state;
  const next = replay(DUO, actions).state;
  const { throwKinds, formations, followUps } = getCelebrations(
    before,
    next,
    actions.at(-1)!,
    actions.at(-2),
  );
  return {
    throwKinds,
    formations: formations.map((entry) => entry.formation.name),
    followUps,
  };
};

describe("Aussehen und Auswahl der Animationen", () => {
  const kinds = Object.keys(CELEBRATION_LOOKS) as KnechtCelebrationKind[];

  it("hat fuer jede Art Titel und ein vorhandenes Symbol", () => {
    kinds.forEach((kind) => {
      expect(CELEBRATION_LOOKS[kind].title).toBeTruthy();
      expect(
        KNECHT_ICONS[CELEBRATION_LOOKS[kind].icon]?.length,
      ).toBeGreaterThan(0);
    });
    const icons = kinds.map((kind) => CELEBRATION_LOOKS[kind].icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('blendet bei "Besondere" nur die kurzen aus', () => {
    expect(
      kinds.filter((kind) => !isCelebrationShown(kind, "special")).sort(),
    ).toEqual(["airball", "equalizer", "hit", "miss"]);
    expect(kinds.every((kind) => isCelebrationShown(kind, "all"))).toBe(true);
    expect(kinds.some((kind) => isCelebrationShown(kind, "off"))).toBe(false);
  });

  it("zeigt Deathcup, eigenen Becher, Verwarnung, Strafbier, Re-Rack und Fang", () => {
    const last = (...actions: unknown[]) =>
      celebrationsOf(actions as KnechtAction[]).throwKinds;
    expect(last({ type: "deathcup", player: 0, time: 0 })).toEqual([
      "deathcup",
    ]);
    expect(
      last({ type: "elbow", team: 0, player: 0, cups: [], time: 0 }),
    ).toEqual(["yellow-card"]);
    expect(
      last({
        type: "elbow",
        team: 0,
        player: 0,
        card: "red",
        cups: [3],
        time: 0,
      }),
    ).toEqual(["red-card"]);
    expect(
      last({ type: "ownCup", team: 0, player: 0, cups: [3], time: 0 }),
    ).toEqual(["owncup"]);
    expect(last({ type: "trickshot", player: 0, catcher: 1, time: 0 })).toEqual(
      ["trickshot"],
    );
  });
});

describe("Reihenfolge der Animationen", () => {
  it("zeigt Mirror und Symmetry Match nach einem Wurf, nicht nach dem Re-Rack", () => {
    const miss = (player: number): KnechtAction => ({
      type: "throw",
      player,
      outcome: "miss",
      time: 0,
    });
    const matchOf = (actions: KnechtAction[]) => {
      const before = replay(DUO, actions.slice(0, -1)).state;
      return getCelebrations(
        before,
        replay(DUO, actions).state,
        actions.at(-1)!,
      ).matchFormation;
    };
    // Team 1 trifft Becher 2 (Index 1). Team 2 trifft 3 -> gespiegelt, 2 -> gedreht, 4 -> nichts
    expect(matchOf([hit(0, 1), miss(1)])).toBeNull();
    expect(matchOf([hit(0, 1), miss(1), hit(0, 2)])).toBe("mirror-match");
    expect(matchOf([hit(0, 1), miss(1), hit(0, 1)])).toBe("symmetry-match");
    expect(matchOf([hit(0, 1), miss(1), hit(0, 3)])).toBeNull();
    // Der Nullwurf danach zeigt es nicht noch einmal
    expect(matchOf([hit(0, 1), miss(1), hit(0, 2), miss(1)])).toBeNull();

    const state = replay(DUO, []).state;
    const withHit = (first: number[], second: number[]) => ({
      ...state,
      racks: [
        { ...state.racks[0], hit: first },
        { ...state.racks[1], hit: second },
      ] as typeof state.racks,
    });
    const same = withHit([1], [2]);
    expect(
      getCelebrations(state, same, { type: "reRack", time: 0 }).matchFormation,
    ).toBeNull();
    expect(getCelebrations(state, same, miss(0)).matchFormation).toBe(
      "mirror-match",
    );
  });

  it("zeigt bei Balls Back zuerst die neue Formation, danach Balls Back", () => {
    // Zwei Balls-Back-Runden suchen, nach deren zweiter eine benannte Formation stehen bleibt
    const all = Array.from({ length: 10 }, (_, cup) => cup);
    const pairs = all.flatMap((a) =>
      all.filter((b) => b > a).map((b) => [a, b]),
    );
    let actions: KnechtAction[] | null = null;
    for (const [a, b] of pairs) {
      for (const [c, d] of pairs) {
        if ([c, d].some((cup) => cup === a || cup === b)) continue;
        if (findFormation(all.filter((cup) => ![a, b, c, d].includes(cup)))) {
          actions = [hit(0, a), hit(1, b), hit(0, c), hit(1, d)];
          break;
        }
      }
      if (actions) break;
    }
    expect(actions).not.toBeNull();
    const result = celebrationsOf(actions!);
    expect(result.throwKinds).toEqual(["hit"]);
    expect(result.formations).toHaveLength(1);
    // Zweiter Treffer des Werfers in Folge: Heaten Up, danach kommen die Baelle zurueck
    expect(result.followUps).toEqual(["heating-up", "ballsback"]);
  });

  it("zeigt bei einer Bouncer-Bombe zuerst die Bombe, dann die Formation, dann Balls Back", () => {
    const actions = [
      hit(0, 4),
      hit(1, 4, { bouncer: true, extraCups: [1, 2, 3] }),
    ];
    const result = celebrationsOf(actions);
    expect(result.throwKinds).toEqual(["bomb"]);
    expect(result.followUps).toEqual(["ballsback"]);
    // Die Bombe war bisher nur ein Banner: Balls Back ging dabei verloren
    expect(replay(DUO, actions).state.events).toEqual(["bomb", "ballsback"]);
  });

  it("zeigt einen normalen Treffer nur ohne besondere Wurf-Animation", () => {
    expect(celebrationsOf([hit(0, 0)]).throwKinds).toEqual(["hit"]);
    expect(
      celebrationsOf([hit(0, 0), hit(1, 0, { extraCups: [1, 2] })]).throwKinds,
    ).toEqual(["bomb"]);
  });

  it("zeigt einen Airball", () => {
    expect(
      celebrationsOf([
        { type: "throw", player: 0, outcome: "airball", time: 0 },
      ]).throwKinds,
    ).toEqual(["airball"]);
  });

  it("zeigt den Ausgleich statt der normalen Treffer-Animation", () => {
    const miss = (player: number): KnechtAction => ({
      type: "throw",
      player,
      outcome: "miss",
      time: 0,
    });
    // Team 1 fuehrt 1 : 0, Team 2 gleicht aus
    const result = celebrationsOf([hit(0, 0), miss(1), hit(0, 0)]);
    expect(result.throwKinds).toEqual(["equalizer"]);
    // Erster Treffer ueberhaupt ist kein Ausgleich
    expect(celebrationsOf([hit(0, 0)]).throwKinds).toEqual(["hit"]);
  });

  it("meldet beim letzten Becher weder Heaten Up noch On Fire (danach wirft niemand weiter)", () => {
    const miss = (player: number): KnechtAction => ({
      type: "throw",
      player,
      outcome: "miss",
      time: 0,
    });
    // Team 1 raeumt ab, Spieler 0 trifft immer, Spieler 1 nie: seine Serie laeuft bis zum letzten Becher
    const clear = (warmUp: KnechtAction[]) => {
      const actions = [...warmUp];
      for (let guard = 0; guard < 100; guard++) {
        const { state } = replay(DUO, actions);
        const standing = getStandingCups(state.racks[1]);
        if (
          state.activeTeamIndex === 0 &&
          standing.length === 1 &&
          getAllowedThrowers(state).includes(0)
        )
          return [...actions, hit(0, standing[0])];
        const thrower = getAllowedThrowers(state)[0];
        actions.push(
          state.activeTeamIndex === 0 && thrower === 0
            ? hit(0, standing[0])
            : miss(thrower),
        );
      }
      throw new Error("letzter Becher nicht erreicht");
    };
    const actions = clear([]);
    const { state } = replay(DUO, actions);
    expect(state.turns.at(-1)!.type).toBe("lastCup");
    expect(state.streaks[0][0]).toBeGreaterThanOrEqual(3);
    expect(state.events).not.toContain("on-fire");
    expect(state.banner).not.toBe("on-fire");
    expect(celebrationsOf(actions)).toMatchObject({
      throwKinds: ["lastcup"],
      followUps: [],
    });
  });

  it("zeigt den Bouncer vor Heaten Up", () => {
    const result = celebrationsOf([
      hit(0, 0),
      hit(1, 1),
      hit(0, 2, { bouncer: true, extraCups: [3] }),
    ]);
    expect(result.throwKinds).toEqual(["bouncer"]);
    expect(result.followUps).toEqual(["heating-up"]);
  });
});
