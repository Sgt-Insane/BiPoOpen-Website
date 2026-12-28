import { describe, expect, it } from "vitest";
import { getTeamLogoId, isWinterSeason } from "../src";

describe("Winterzeit", () => {
  it("geht vom 15.11. bis zum 6.1.", () => {
    expect(
      [
        new Date(2026, 10, 14),
        new Date(2026, 10, 15),
        new Date(2026, 11, 31),
        new Date(2027, 0, 6),
        new Date(2027, 0, 7),
        new Date(2027, 6, 1),
      ].map(isWinterSeason),
    ).toEqual([false, true, true, true, false, false]);
  });
  it("zeigt das Winterlogo nur dann und nur, wenn es eins gibt", () => {
    const [winter, summer] = [new Date(2026, 11, 24), new Date(2026, 6, 1)];
    const team = { logoId: "a", winterLogoId: "w" };
    expect(getTeamLogoId(team, null, winter)).toBe("w");
    expect(getTeamLogoId(team, null, summer)).toBe("a");
    expect(getTeamLogoId({ ...team, winterLogoId: null }, null, winter)).toBe(
      "a",
    );
    expect(getTeamLogoId(team, "damals", winter)).toBe("damals");
  });
});
