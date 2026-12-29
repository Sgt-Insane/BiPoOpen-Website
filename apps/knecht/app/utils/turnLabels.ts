import {
  isHitTurnType,
  isOffTable,
  isTrickshotAirball,
  isTrickshotOver,
  isTrickshotThrow,
  type Turn,
} from "@bipo/shared";
import { EVENT_ICONS } from "../../../../packages/ui/app/utils/gameThrows";
import {
  formatEdge,
  getEdgeName,
} from "../../../../packages/ui/app/utils/knechtEdges";
import type { KnechtIconName } from "../../../../packages/ui/app/utils/knechtIcons";
import {
  getPlayerName,
  type KnechtMatch,
} from "../../../../packages/ui/app/utils/knechtMatch";

// Eintraege im Spielverlauf waehrend des Spiels. Ausfuehrlicher als auf der Webseite, damit man beim Korrigieren den richtigen findet

const LABELS: Partial<Record<Turn["type"], string>> = {
  miss: "Verfehlt",
  airball: "Airball",
  bomb: "Bombe",
  bouncer: "Bouncer",
  onfire: "On Fire",
  ballsback: "Balls Back",
  lastCup: "Letzter Becher",
  deathcup: "Deathcup",
};

export const getTurnIcon = (turn: Turn, previous?: Turn): KnechtIconName =>
  turn.type === "hit" && isTrickshotThrow(turn, previous)
    ? "trickshot"
    : isTrickshotOver(turn, previous)
      ? "airball"
      : isOffTable(turn)
        ? "offTable"
        : EVENT_ICONS[turn.type];

export const getTurnLabel = (
  turn: Turn,
  match: KnechtMatch,
  previous?: Turn,
) => {
  // Welche Angaben ein Wurf hat, haengt von seiner Art ab
  const data: {
    timing?: object;
    catcherIndex?: number;
    edge?: Parameters<typeof formatEdge>[0];
    card?: string;
    reason?: string;
    cups?: number[];
    bouncer?: boolean;
    double?: boolean;
  } = turn.data;
  if (turn.type === "trickshot") {
    const catcher =
      data.catcherIndex === undefined
        ? ""
        : getPlayerName(match, turn.teamIndex, data.catcherIndex);
    return catcher
      ? `Verfehlt · Ball zurück bei ${catcher} (Trickshot)`
      : "Verfehlt · Ball zurück (Trickshot)";
  }
  if (isTrickshotOver(turn, previous))
    return "Trickshot · Airball (zählt nicht als Airball)";
  if (turn.type === "miss" && (data.edge || isOffTable(turn)))
    return [
      isTrickshotThrow(turn, previous) && isOffTable(turn)
        ? "Trickshot verfehlt"
        : "Verfehlt",
      !!data.edge && formatEdge(data.edge),
      isOffTable(turn) && "vom Tisch",
    ]
      .filter(Boolean)
      .join(" · ");
  if (isTrickshotAirball(turn, previous))
    return "Airball beim Trickshot (zählt nicht)";
  if (turn.type === "penalty")
    return `${data.card === "red" ? "Strafbier" : "Verwarnung"} · ${data.reason ?? "Ellenbogen-Call"}`;
  if (turn.type === "owncup")
    return data.cups?.length === 1
      ? "1 eigener Becher runter"
      : `${data.cups?.length} eigene Becher runter`;
  if (!isHitTurnType(turn.type)) return LABELS[turn.type] ?? "";

  const kinds = [
    LABELS[turn.type],
    turn.type !== "bouncer" && data.bouncer && LABELS.bouncer,
    data.double && "Doppeltreffer",
    isTrickshotThrow(turn, previous) && "Trickshot",
    data.edge && `über die ${getEdgeName(data.edge)}`,
  ].filter(Boolean);
  const cups = Object.keys(data).filter((key) =>
    key.startsWith("cupIndex"),
  ).length;
  return (
    ["Treffer", ...kinds].join(" · ") + (cups > 1 ? ` (${cups} Becher)` : "")
  );
};
