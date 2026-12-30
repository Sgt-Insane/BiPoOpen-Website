import { getBallNumber, type KnechtState, type TeamIndex } from "@bipo/shared";
import type { KnechtMatch } from "./knechtMatch";

// Was das Team am Zug gerade macht: "Am Zug · Ball 1/2", "Balls Back · Ball 1/2", "On Fire · Anna"
export const getTurnBadge = (
  state: KnechtState,
  match: Pick<KnechtMatch, "sides">,
  side: TeamIndex,
) => {
  const { players } = match.sides[side];
  // On-Fire-Lauf: genau ein Spieler wirft, nach einem Fang der Faenger
  const { fireRun, current } = state.round;
  if (fireRun)
    return fireRun.open
      ? `On Fire · ${players[fireRun.player]?.name}`
      : `Trickshot · ${players[current?.lockedPlayer ?? 0]?.name}`;
  if (state.nachwurfTeamIndex === side) return "Nachwurf";
  // Letzter Becher getroffen, der Zug laeuft noch: der naechste Ball darf nur noch in diesen Becher (beide drin = Sofortsieg)
  if (state.decider?.teamIndex === side)
    return "Letzter Becher · 2. Ball auch rein = Sofortsieg";
  if (state.round.ballsBack)
    return `Balls Back · Ball ${getBallNumber(state)}/2`;
  return `Am Zug · Ball ${getBallNumber(state)}/2`;
};
