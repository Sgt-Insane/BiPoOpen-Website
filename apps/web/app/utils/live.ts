import {
  replayLiveGame,
  toGameDetail,
  type GameDetail,
  type LiveGame,
  type TeamIndex,
} from "@bipo/shared";
import {
  getShortSideNames,
  getThrowLog,
} from "../../../../packages/ui/app/utils/gameThrows";

export type LiveView = {
  game: GameDetail;
  phase: string; // "Anna & Ben werfen", "Nachwurf · Anna & Ben"
  lastThrow: string | null;
  minute: number | null;
  nextSide: TeamIndex; // wer gerade wirft
  isOver: boolean; // ausgespielt, aber vielleicht noch nicht eingetragen
};

// Spielstand eines laufenden Spiels, nachgespielt aus den Aktionen wie im Knecht
export const getLiveView = (live: LiveGame, now: number): LiveView => {
  const { startSide, startedAt, isPaused, pausedBy } = live.state;
  const knecht = replayLiveGame(live);
  const game = toGameDetail(live, knecht);
  const names = getShortSideNames(game.sides);
  const isOver = knecht.status === "over";
  const last = getThrowLog(game).findLast((row) => row.kind === "throw");

  // Mehrere Vornamen stehen in der Mehrzahl, ein Teamname nie
  const describe = (side: 0 | 1, one: string, many: string) =>
    `${names[side]} ${game.sides[side].players.length > 1 && !game.sides[side].team ? many : one}`;
  const getPhase = () => {
    if (isOver) return describe(knecht.winnerTeamIndex!, "gewinnt", "gewinnen");
    if (startSide === null) return "Gleich geht es los";
    if (isPaused) return pausedBy ? `Pausiert von ${pausedBy}` : "Pausiert";
    if (knecht.nachwurfTeamIndex !== null)
      return `Nachwurf · ${names[knecht.nachwurfTeamIndex]}`;
    return describe(knecht.activeTeamIndex, "wirft", "werfen");
  };
  return {
    game,
    isOver,
    nextSide: knecht.activeTeamIndex,
    phase: getPhase(),
    lastThrow: last
      ? `${last.name}: ${last.parts.map(({ text }) => text).join(" · ")}`
      : null,
    minute:
      startedAt && startSide !== null
        ? Math.max(
            0,
            Math.floor(
              ((game.endedAt?.getTime() ?? now) - startedAt.getTime()) / 60_000,
            ),
          )
        : null,
  };
};
