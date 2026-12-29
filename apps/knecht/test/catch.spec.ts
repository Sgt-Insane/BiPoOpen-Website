// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { h, nextTick } from "vue";

import {
  AFTER_HOLD_GRACE_MS,
  AFTER_HOLD_MS,
  type BallContact,
} from "../../../packages/ui/app/utils/knechtBallPath";
import {
  countAirballs,
  gameEventSchema,
  getGameEvents,
  getThrowStats,
  knechtActionSchema,
  replay,
  type KnechtAction,
} from "@bipo/shared";
import { getEventIcon } from "../../../packages/ui/app/utils/gameThrows";
import { getTurnLabel } from "../app/utils/turnLabels";
import { mountApp } from "./mount";
import KnechtTurnEditor from "../app/components/KnechtTurnEditor.vue";
import { useKnechtGame } from "../../../packages/ui/app/composables/useKnechtGame";
import { createMatch } from "./match";

// biPoSound liest localStorage beim Laden des Moduls
vi.hoisted(() => {
  globalThis.localStorage?.setItem("bipo_knecht_muted", "true");
});

const team = (...names: string[]) => names;
const createGame = (
  first = team("Alice", "Bob"),
  second = team("Charlie", "David"),
) => {
  const game = useKnechtGame(createMatch(first, second));
  game.start(0);
  return game;
};
const rim = (cup: number, angle = 0): BallContact => ({
  kind: "rim",
  cup,
  angle,
});
const table: BallContact = { kind: "table", spot: { x: 0.5, y: -1 } };
const TIMEOUT = AFTER_HOLD_MS + AFTER_HOLD_GRACE_MS;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Vom Tisch", () => {
  it('ohne Beruehrung bleibt es ein Airball, nach Kante oder Tisch heisst die Zone "Vom Tisch"', () => {
    const game = createGame();
    expect(game.offTableZone.value).toBe(false);
    game.throwMiss("airball", { side: "links" });
    expect(game.actions.value).toMatchObject([
      { outcome: "airball", side: "links" },
    ]);
    expect(game.catchOffer.value).toBeNull();

    game.placeBall(rim(4, 90));
    game.placeBall(table);
    expect(game.offTableZone.value).toBe(true);
    game.throwMiss("airball", { side: "links" });
    expect(game.offTableZone.value).toBe(false);
    expect(game.state.value.turns[1]).toMatchObject({
      type: "miss",
      data: {
        offTable: true,
        edge: { cup: 4 },
        spot: { x: 0.5, y: -1 },
        touches: [{ cup: 4 }, { x: 0.5 }],
      },
    });
    vi.advanceTimersByTime(TIMEOUT * 2);
    expect(game.actions.value).toHaveLength(2);
    expect(countAirballs(game.state.value.turns, 0)).toBe(1);
    expect(game.catchOffer.value).toBeNull();
  });

  it("Tisch antippen im Zeitfenster: der Ball bleibt liegen, sofort fertig und noch zu fangen", () => {
    const game = createGame();
    game.placeBall(rim(4));
    game.throwMiss("miss", { spot: { x: 2, y: 1 } });
    expect(game.actions.value).toMatchObject([
      { outcome: "miss", edge: { cup: 4 }, spot: { x: 2, y: 1 } },
    ]);
    expect(game.actions.value[0]).not.toHaveProperty("offTable");
    expect(game.catchOffer.value).toEqual({ team: 0, player: 0 });
  });

  it("Trickshot: vom Fang bis zu seinem Wurf, auch nach Rueckgaengig und einem eigenen Becher dazwischen", () => {
    const game = createGame();
    game.throwMiss("miss");
    game.catchBall(1);
    expect(game.offTableZone.value).toBe(true);
    game.ownCup(1, 0, [3]);
    expect(game.offTableZone.value).toBe(true);
    game.throwMiss("airball", { side: "links" });
    expect(game.offTableZone.value).toBe(false);
    expect(game.catchOffer.value).toBeNull();
    expect(game.state.value.turns.at(-1)).toMatchObject({
      type: "miss",
      playerIndex: 1,
      data: { offTable: true },
    });
    game.undo();
    expect(game.offTableZone.value).toBe(true);
    game.tapCup(4);
    expect(game.offTableZone.value).toBe(false);
  });

  it("zaehlt als Nullwurf, nicht als Airball, und steht in Verlauf und Statistik", () => {
    const game = createGame();
    for (let i = 0; i < 3; i++) {
      game.placeBall(rim(4));
      game.throwMiss("airball");
    }
    const { turns } = game.state.value;
    expect(getTurnLabel(turns[0]!, game.match)).toBe(
      "Verfehlt · Kante · Becher 5 · vom Tisch",
    );
    expect(
      getTurnLabel({ ...turns[0]!, data: { offTable: true } }, game.match),
    ).toBe("Verfehlt · vom Tisch");
    expect(
      getTurnLabel({ ...turns[0]!, data: { offTable: true } }, game.match, {
        ...turns[0],
        type: "trickshot",
        data: { catcherIndex: 0 },
      }),
    ).toBe("Trickshot · Airball (zählt nicht als Airball)");
    const events = getGameEvents(game.state.value);
    expect(getEventIcon(events[0] as Parameters<typeof getEventIcon>[0])).toBe(
      "offTable",
    );
    expect(getThrowStats(events, game.match)[0]![0]).toMatchObject({
      throws: 1,
      hits: 0,
      airballs: 0,
      offTables: 1,
      edges: 1,
    });
  });

  it("laesst sich speichern; aeltere Trickshot-Airballs bleiben lesbar", () => {
    const action = { type: "throw", player: 0, outcome: "miss", time: 1 };
    const marked = { ...action, offTable: true };
    expect(knechtActionSchema.parse(marked)).toEqual(marked);
    expect(
      knechtActionSchema.safeParse({ ...action, offTable: "ja" }).success,
    ).toBe(false);
    const { state: saved } = replay(
      { playerCounts: [2, 2], startTeamIndex: 0 },
      [knechtActionSchema.parse(marked)],
    );
    const [event] = getGameEvents(saved);
    expect(gameEventSchema.parse(event).data).toEqual({ offTable: true });
    const old: KnechtAction[] = [
      { type: "trickshot", player: 0, catcher: 1, time: 1 },
      { type: "throw", player: 1, outcome: "airball", time: 2 },
    ];
    const { state, error } = replay(
      { playerCounts: [2, 2], startTeamIndex: 0 },
      old,
    );
    expect(error).toBeNull();
    expect(
      getTurnLabel(state.turns[1]!, createGame().match, state.turns[0]),
    ).toBe("Airball beim Trickshot (zählt nicht)");
    expect(countAirballs(state.turns, 0)).toBe(0);
  });
});

describe("Eintrag korrigieren", () => {
  const edit = async (
    game: ReturnType<typeof useKnechtGame>,
    turnIndex: number,
    label: string,
  ) => {
    const { app, host } = mountApp(() =>
      h(KnechtTurnEditor, { game, turnIndex }),
    );
    const find = (text: string) =>
      [...host.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === text,
      );
    const labels = [...host.querySelectorAll("button")].map((button) =>
      button.textContent?.trim(),
    );
    find(label)!.click();
    await nextTick();
    find("Übernehmen")!.click();
    await nextTick();
    app.unmount();
    host.remove();
    return labels;
  };

  it('Nullwurf ↔ "Vom Tisch" behaelt die Kante, beim Trickshot gibt es keinen Airball', async () => {
    const game = createGame();
    game.placeBall(rim(4));
    game.throwMiss("miss");
    expect(await edit(game, 0, "Vom Tisch")).toContain("Airball");
    expect(game.actions.value[0]).toMatchObject({
      outcome: "miss",
      offTable: true,
      edge: { cup: 4 },
    });
    await edit(game, 0, "Nullwurf");
    expect(game.actions.value[0]).toMatchObject({
      outcome: "miss",
      edge: { cup: 4 },
    });
    expect(game.actions.value[0]).not.toHaveProperty("offTable");
    await edit(game, 0, "Airball");
    expect(game.actions.value[0]).toMatchObject({ outcome: "airball" });
    expect(game.actions.value[0]).not.toHaveProperty("edge");

    game.throwMiss("miss");
    game.catchBall(0);
    game.throwMiss("airball");
    expect(await edit(game, 2, "Nullwurf")).not.toContain("Airball");
    expect(game.actions.value[2]).not.toHaveProperty("offTable");
  });
});

describe("Gefangen?", () => {
  it("nach jedem Nullwurf ohne Zeitlimit, weg mit dem naechsten Eintrag", () => {
    const game = createGame();
    expect(game.catchOffer.value).toBeNull();
    expect(game.catchBall(0)).toBe(false);
    game.throwMiss("miss");
    vi.advanceTimersByTime(10 * 60_000);
    expect(game.catchOffer.value).toEqual({ team: 0, player: 0 });
    game.tapCup(3);
    expect(game.catchOffer.value).toBeNull();
  });

  it("Fang behaelt Zeit, Landestelle, Kante, Beruehrungen und Zugzeit des Wurfs", () => {
    const game = createGame();
    game.takeBall(0);
    vi.advanceTimersByTime(3000);
    game.placeBall(rim(4, 90));
    game.placeBall(table);
    vi.advanceTimersByTime(TIMEOUT);
    const [miss] = copy(game.actions.value);
    vi.advanceTimersByTime(5000);
    expect(game.catchBall(1)).toBe(true);
    const { outcome: _outcome, ...rest } = miss as Extract<
      KnechtAction,
      { type: "throw" }
    >;
    expect(game.actions.value).toEqual([
      { ...rest, type: "trickshot", catcher: 1 },
    ]);
    expect(rest).toMatchObject({
      timing: { hold: 3000 },
      edge: { cup: 4 },
      spot: { x: 0.5, y: -1 },
      touches: [{ cup: 4 }, { x: 0.5 }],
    });
    expect(game.selectedPlayer.value).toBe(1);
  });

  it("letzter Ball des Zugs: das andere Team ist dran und nicht blockiert, ein Fang holt den Zug zurueck", async () => {
    const game = createGame();
    game.throwMiss("miss");
    game.throwMiss("miss");
    await nextTick();
    expect(game.state.value.activeTeamIndex).toBe(1);
    expect(game.catchOffer.value).toEqual({ team: 0, player: 1 });
    game.catchBall(0);
    await nextTick();
    expect(game.state.value.activeTeamIndex).toBe(0);
    expect(game.selectedPlayer.value).toBe(0);
    game.tapCup(6);
    await nextTick();
    expect(game.state.value.activeTeamIndex).toBe(1);
    expect(
      game.state.value.turns.map((turn) => [turn.type, turn.playerIndex]),
    ).toEqual([
      ["miss", 0],
      ["trickshot", 1],
      ["hit", 0],
    ]);

    const other = createGame();
    other.throwMiss("miss");
    other.throwMiss("miss");
    other.placeBall(rim(2));
    expect(other.catchOffer.value).toEqual({ team: 1, player: 0 }); // jetzt geht es um den Ball des anderen Teams
    other.tapCup(3);
    expect(other.catchOffer.value).toBeNull();
    expect(other.catchBall(0)).toBe(false);
  });

  it("versehentlich angetippt: Rueckgaengig bringt den Nullwurf und die Gesichter zurueck", () => {
    const game = createGame();
    game.placeBall(rim(4));
    game.throwMiss("miss");
    game.throwMiss("miss", { spot: { x: 1, y: 1 } });
    const before = copy(game.actions.value);
    game.catchBall(0);
    game.undo();
    expect(game.actions.value).toEqual(before);
    expect(game.state.value.activeTeamIndex).toBe(1);
    expect(game.catchOffer.value).toEqual({ team: 0, player: 1 });
    game.catchBall(1);
    expect(game.actions.value.at(-1)).toMatchObject({
      type: "trickshot",
      player: 1,
      catcher: 1,
      time: before[1].time,
    });

    // Auch im Zeitfenster gefangen: der Nullwurf mit Kante bleibt
    const early = createGame();
    early.placeBall(rim(7));
    early.catchBall(1);
    early.undo();
    expect(early.actions.value).toMatchObject([
      { type: "throw", player: 0, outcome: "miss", edge: { cup: 7 } },
    ]);
    early.undo();
    expect(early.actions.value).toEqual([]);
  });

  it("Trickshot verfehlt und wieder gefangen: Trickshots stapeln", () => {
    const game = createGame(team("Alice"), team("Bob"));
    game.throwMiss("miss");
    game.catchBall(0);
    expect(game.catchBall(1)).toBe(false);
    game.throwMiss("miss");
    expect(game.catchOffer.value).toEqual({ team: 0, player: 0 });
    game.catchBall(0);
    expect(game.state.value.turns.map((turn) => turn.type)).toEqual([
      "trickshot",
      "trickshot",
    ]);
  });

  it("letzter Nachwurf verfehlt: ein Fang setzt das beendete Spiel fort", () => {
    const game = createGame(team("Alice"), team("Bob"));
    for (let cup = 0; !game.state.value.cleared[0]; cup++) {
      if (game.state.value.activeTeamIndex === 0)
        game.tapCup(
          [...game.hittableCups.value].find(
            (entry) => !game.state.value.racks[1].pending.includes(entry),
          )!,
        );
      else game.throwMiss("miss");
      if (cup > 60) throw new Error("nicht abgeraeumt");
    }
    for (let i = 0; i < 6 && !game.isOver.value; i++) game.throwMiss("miss");
    expect(game.isOver.value).toBe(true);
    expect(game.catchOffer.value).toEqual({ team: 1, player: 0 });
    game.catchBall(0);
    expect(game.isOver.value).toBe(false);
    expect(game.state.value.activeTeamIndex).toBe(1);
    expect(game.offTableZone.value).toBe(true);
  });

  it("anderes Handy uebernimmt Fang und Ruecknahme", () => {
    const game = createGame();
    const other = createGame();
    game.throwMiss("miss");
    other.syncActions(copy(game.actions.value));
    expect(other.catchOffer.value).toEqual({ team: 0, player: 0 });
    game.catchBall(1);
    expect(other.syncActions(copy(game.actions.value))).toBeNull();
    expect(other.selectedPlayer.value).toBe(1);
    expect(other.offTableZone.value).toBe(true);
    game.undo();
    other.syncActions(copy(game.actions.value));
    expect(other.offTableZone.value).toBe(false);
    expect(other.catchOffer.value).toEqual({ team: 0, player: 0 });
  });
});
