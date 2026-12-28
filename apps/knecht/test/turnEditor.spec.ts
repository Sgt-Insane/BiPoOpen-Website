// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { h, type App } from "vue";
import KnechtTurnEditor from "../app/components/KnechtTurnEditor.vue";
import { mountApp } from "./mount";
import { useKnechtGame } from "../../../packages/ui/app/composables/useKnechtGame";
import { createMatch } from "./match";

const team = (...names: string[]) => names;

let app: App | null = null;
afterEach(() => {
  app?.unmount();
  app = null;
});

describe("Ergebnisse im Wurf-Editor", () => {
  it("haben alle ein Symbol, auch „Vom Tisch“", () => {
    const game = useKnechtGame(createMatch(team("A", "B"), team("C", "D")));
    game.start(0);
    game.throwMiss("miss");
    const mounted = mountApp(() => h(KnechtTurnEditor, { game, turnIndex: 0 }));
    app = mounted.app;
    const outcomes = [
      ...mounted.host.querySelectorAll(".kn-edit-section"),
    ][1].querySelectorAll(".kn-edit-chip");
    expect(
      [...outcomes].some((chip) => chip.textContent?.includes("Vom Tisch")),
    ).toBe(true);
    outcomes.forEach((chip) =>
      expect(
        chip.querySelector("svg")?.childElementCount,
        chip.textContent ?? "",
      ).toBeGreaterThan(0),
    );
  });
});
