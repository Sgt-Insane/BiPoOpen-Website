import {
  findFormation,
  findMatchFormation,
  getStandingCups,
  replayLiveGame,
  toGameDetail,
  type Formation,
  type GameDetail,
  type KnechtState,
  type LiveGame,
  type MatchFormationKind,
  type TeamIndex,
} from "@bipo/shared";
import {
  getShortSideNames,
  getThrowLog,
} from "../../../../packages/ui/app/utils/gameThrows";
import { getCupOwners } from "../../../../packages/ui/app/utils/knechtCupOwners";

// Benannte Stellung, die gerade auf einer Tischseite steht. Manche zaehlen nur geworfen (Merkel-Raute): Direkt nach
// einem Re-Rack, der genau so aufstellt, steht kein Name da
export const getRackFormation = (
  state: KnechtState,
  rackSide: TeamIndex,
): Formation | null => {
  if (state.status !== "playing") return null;
  const formation = findFormation(getStandingCups(state.racks[rackSide]));
  if (!formation?.onlyByThrows) return formation ?? null;
  const reRack = state.markers.findLast(
    ({ kind, teamIndex }) => kind === "reRack" && teamIndex !== rackSide,
  );
  const isThrown =
    !reRack ||
    getCupOwners(state).removals.some(
      ({ rackTeam, turnIndex }) =>
        rackTeam === rackSide && turnIndex >= reRack.afterTurnIndex,
    );
  return isThrown ? formation : null;
};

// Mirror Match oder Symmetry Match, solange beide Tische so stehen. Erst wenn nach dem letzten Aufstellen
// (Re-Rack, Verlaengerung) wieder ein Becher gefallen ist
export const getLiveMatchFormation = (
  state: KnechtState,
): MatchFormationKind | null => {
  if (state.status !== "playing") return null;
  const kind = findMatchFormation([
    getStandingCups(state.racks[0]),
    getStandingCups(state.racks[1]),
  ]);
  if (!kind) return null;
  const placed = state.markers.findLast(
    (marker) => marker.kind === "reRack" || marker.kind === "overtime",
  );
  return !placed ||
    getCupOwners(state).removals.some(
      ({ turnIndex }) => turnIndex >= placed.afterTurnIndex,
    )
    ? kind
    : null;
};

export type LiveView = {
  game: GameDetail;
  phase: string; // "Anna & Ben werfen", "Nachwurf · Anna & Ben"
  lastThrow: string | null;
  standing: [number, number] | null; // stehende Becher je Team, solange gespielt wird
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
    standing:
      startSide === null || isOver
        ? null
        : [
            getStandingCups(knecht.racks[0]).length,
            getStandingCups(knecht.racks[1]).length,
          ],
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
