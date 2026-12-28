import {
  getEventHits,
  getTrickshotThrows,
  HIT_TYPES,
  isUntouched,
  type GameDetail,
  type GameEvent,
  type Pair,
} from "@bipo/shared";
import type { GlossaryKey } from "./glossary";
import { getEdgeKind, getEdgeName } from "./knechtEdges";
import type { KnechtIconName } from "./knechtIcons";
import { formatPoints } from "./knechtMatch";
import { UNKNOWN_PLAYER, type MatchSide } from "./match";

// Ein mit dem BiPo Knecht gezaehltes Spiel, aufbereitet fuer den Spielverlauf

export type ThrowGame = Pick<
  GameDetail,
  "sides" | "playedAt" | "endedAt" | "events"
>;

const SIDE_COLORS = ["#EA5160", "#61C3D9"] as const;
export const getSideColor = (cupColors: string[], side: 0 | 1) =>
  cupColors[side] ?? SIDE_COLORS[side];

// Vorname, bei gleichem Vornamen im Spiel mit Initiale: "Matthias W."
export const getShortNames = (
  sides: { players: { player: { name: string } | null }[] }[],
) => {
  const names = sides.map(({ players }) =>
    players.map(({ player }) => player?.name ?? UNKNOWN_PLAYER),
  );
  const all = names.flat();
  return names.map((side) =>
    side.map((name) => {
      const [first = "", ...rest] = name.split(/\s+/);
      const hasTwin = all.some(
        (other) => other !== name && other.split(/\s+/)[0] === first,
      );
      return hasTwin && rest.length ? `${first} ${rest.at(-1)![0]}.` : first;
    }),
  );
};

// Spaltenkopf: Teamname, sonst die Vornamen
export const getShortSideNames = (sides: MatchSide[]) =>
  getShortNames(sides).map(
    (names, side) => sides[side]!.team?.name ?? names.join(" & "),
  );

// Sekunden als "1:35"
export const formatGameClock = (seconds: number) => {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export const isHit = ({ type }: GameEvent) => HIT_TYPES.includes(type);

export const EVENT_ICONS = {
  hit: "hit",
  miss: "miss",
  airball: "airball",
  bomb: "bomb",
  bouncer: "bouncer",
  trickshot: "catch", // gefangen, geworfen wird er danach
  onfire: "onfire",
  ballsback: "ballsback",
  lastCup: "lastCup",
  deathcup: "deathcup",
  owncup: "owncup",
  penalty: "penalty",
  reRack: "reRack",
  nachwurf: "nachwurf",
  overtime: "overtime",
} satisfies Partial<Record<GameEvent["type"], KnechtIconName>>;

// Das Symbol der Art des Eintrags. Ausnahmen: der Treffer nach einem Trickshot-Fang, ein Nullwurf an die Kante oder vom Tisch
// und eine Verwarnung, die keinen Becher kostet
export const getEventIcon = (
  event: Exclude<GameEvent, { type: "turnStart" }>,
  isTrickshot = false,
): KnechtIconName => {
  const { type, data } = event;
  if (type === "hit" && isTrickshot) return "trickshot";
  if (type === "miss" && data.offTable)
    return isTrickshot && isUntouched(data) ? "airball" : "offTable";
  if (type === "miss" && data.edge) return "edge";
  if (type === "penalty" && data.card !== "red" && !data.cups.length)
    return "warning";
  return EVENT_ICONS[type];
};

type LabelPart = { text: string; term?: GlossaryKey };
type LogBase = {
  index: number;
  side: 0 | 1;
  icon: KnechtIconName;
  clock: string;
  parts: LabelPart[];
};
export type ThrowRow = LogBase & {
  kind: "throw";
  name: string; // Werfer, beim Trickshot-Fang mit Faenger
  score: Pair<number>; // Stand danach
  scoringSide: 0 | 1 | null; // wer Becher bekommt
  isQuiet: boolean; // Fehlwurf: kein Becher
};
export type LogRow = ThrowRow | (LogBase & { kind: "marker" });

const HIT_LABELS: Partial<Record<GameEvent["type"], LabelPart>> = {
  bomb: { text: "Bombe", term: "bombe" },
  bouncer: { text: "Bouncer", term: "bouncer" },
  onfire: { text: "On Fire", term: "onFire" },
  ballsback: { text: "Balls Back", term: "ballsBack" },
  lastCup: { text: "Letzter Becher", term: "letzterBecher" },
  deathcup: { text: "Deathcup", term: "deathcup" },
  owncup: { text: "Eigener Becher", term: "eigenerBecher" },
  penalty: { text: "Strafbier", term: "strafbier" },
};
const QUIET_LABELS: Partial<Record<GameEvent["type"], LabelPart>> = {
  miss: { text: "Nullwurf", term: "nullwurf" },
  airball: { text: "Airball", term: "airball" },
  trickshot: { text: "Trickshot-Fang", term: "trickshot" },
  penalty: { text: "Verwarnung", term: "verwarnung" },
};
const MARKER_LABELS = {
  reRack: { text: "Re-Rack", term: "reRack" },
  nachwurf: { text: "Nachwurf", term: "gentleman" },
  overtime: { text: "Verlängerung", term: "gentleman" },
} satisfies Record<string, LabelPart>;

const getThrowLabel = (
  event: GameEvent,
  isTrickshot: boolean,
  cups: number,
): LabelPart[] => {
  const { type, data } = event;
  if (type === "miss" && data.offTable && isTrickshot && isUntouched(data))
    return [
      { text: "Trickshot", term: "trickshot" },
      { text: "Airball (zählt nicht als Airball)", term: "airball" },
    ];
  if (type === "miss" && (data.edge || data.offTable)) {
    const kinds: LabelPart[] = [];
    if (data.offTable && isTrickshot)
      kinds.push({ text: "Trickshot", term: "trickshot" });
    if (data.edge) kinds.push({ text: getEdgeKind(data.edge), term: "kante" });
    if (data.offTable) kinds.push({ text: "Vom Tisch" });
    return kinds;
  }
  if (type === "airball" && isTrickshot)
    return [{ text: "Airball (Trickshot, zählt nicht)", term: "airball" }];
  if (!cups && !isHit(event))
    return [QUIET_LABELS[type] ?? { text: "Verfehlt" }];
  const parts: LabelPart[] = [];
  if (HIT_LABELS[type]) parts.push(HIT_LABELS[type]);
  if ("bouncer" in data && data.bouncer) parts.push(HIT_LABELS.bouncer!);
  if (isTrickshot) parts.push({ text: "Trickshot", term: "trickshot" });
  if (isHit(event) && "edge" in data && data.edge)
    parts.push({ text: `über die ${getEdgeName(data.edge)}` });
  if (!parts.length) parts.push({ text: "Treffer" });
  if (cups && cups !== 1 && type !== "owncup" && type !== "penalty")
    parts[parts.length - 1] = {
      ...parts.at(-1)!,
      text: `${parts.at(-1)!.text} +${formatPoints(cups)}`,
    };
  return parts;
};

// Alle Wuerfe und Markierungen in der Reihenfolge des Spiels
export const getThrowLog = (game: ThrowGame): LogRow[] => {
  const names = getShortNames(game.sides);
  const sideNames = getShortSideNames(game.sides);
  const trickshots = getTrickshotThrows(game.events);
  const score: Pair<number> = [0, 0];
  const hits = getEventHits(game.events);
  return game.events.flatMap((event, index): LogRow[] => {
    const { type, side, position, data, time } = event;
    if (type === "turnStart") return [];
    const clock =
      game.playedAt && time
        ? formatGameClock((time.getTime() - game.playedAt.getTime()) / 1000)
        : "";
    const base = { index, side, clock };
    if (type === "reRack" || type === "nachwurf" || type === "overtime")
      return [
        {
          ...base,
          kind: "marker",
          icon: EVENT_ICONS[type],
          parts: [
            MARKER_LABELS[type],
            ...(type === "overtime" ? [] : [{ text: sideNames[side]! }]),
          ],
        },
      ];

    const isTrickshot = trickshots.has(event);
    const { side: scoringSide, cups } = hits[index]!;
    score[scoringSide] += cups;
    const name = names[side]![position!] ?? "";
    const catcher =
      type === "trickshot" && data.catcherIndex !== undefined
        ? names[side]![data.catcherIndex]
        : undefined;
    return [
      {
        ...base,
        kind: "throw",
        icon: getEventIcon(event, isTrickshot),
        parts: getThrowLabel(event, isTrickshot, cups),
        name: catcher ? `${name} → ${catcher}` : name,
        score: [...score],
        scoringSide: cups ? scoringSide : null,
        isQuiet: !cups && !isHit(event),
      },
    ];
  });
};
