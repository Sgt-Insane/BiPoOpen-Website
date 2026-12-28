import { describe, it, expect } from "vitest";
import type { GameEvent } from "@bipo/shared";
import {
  EVENT_ICONS,
  getEventIcon,
} from "../../../packages/ui/app/utils/gameThrows";
import { KNECHT_ICONS } from "../../../packages/ui/app/utils/knechtIcons";

const event = (type: GameEvent["type"], data: object = {}) =>
  ({ type, side: 0, position: 0, data, time: new Date(0) }) as Parameters<
    typeof getEventIcon
  >[0];

describe("Symbole im Verlauf", () => {
  it("zeigt das Symbol der Art des Eintrags", () => {
    expect(getEventIcon(event("hit", { cupIndex: 0 }))).toBe("hit");
    expect(getEventIcon(event("bomb", { cupIndex1: 0, cupIndex2: 1 }))).toBe(
      "bomb",
    );
    expect(getEventIcon(event("airball"))).toBe("airball");
  });

  it("hat fuer jede Art ein eigenes Symbol", () => {
    const icons = Object.values(EVENT_ICONS);
    expect(icons.every((icon) => KNECHT_ICONS[icon]?.length)).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("unterscheidet Kante, Verwarnung und Strafbier", () => {
    expect(getEventIcon(event("miss"))).toBe("miss");
    expect(getEventIcon(event("miss", { edge: { cup: 0, angle: 0 } }))).toBe(
      "edge",
    );
    expect(getEventIcon(event("penalty", { card: "yellow", cups: [] }))).toBe(
      "warning",
    );
    expect(getEventIcon(event("penalty", { card: "red", cups: [3] }))).toBe(
      "penalty",
    );
  });

  it("zeigt beim Treffer des Faengers nach einem Trickshot-Fang den Trickshot", () => {
    expect(getEventIcon(event("hit", { cupIndex: 3 }), true)).toBe("trickshot");
    expect(getEventIcon(event("bouncer", { cupIndex1: 3 }), true)).toBe(
      "bouncer",
    );
  });
});
