import type { GameEvent, GameEventType } from "../gameEvent";
import { splitBomb } from "../knecht/engine";
import { getCupHistory, getEventCups, getEventScore } from "./cupHistory";
import { CUP_COUNT } from "./formations";
import {
  getMissQuadrants,
  MISS_QUADRANTS,
  type MissQuadrant,
} from "./quadrants";
import { getPlayerSide, getWinner, type StatGame } from "./statGame";

// Auswertung der Wuerfe aus dem BiPo Knecht

export const HIT_TYPES: GameEventType[] = [
  "hit",
  "bouncer",
  "bomb",
  "ballsback",
  "lastCup",
  "onfire",
];

// Erster Ball einer Bombe: der letzte Treffer desselben Zugs in den Bombenbecher
const findBombPartner = (events: GameEvent[], bombIndex: number) => {
  const bomb = events[bombIndex]!;
  const cup = bomb.type === "bomb" ? bomb.data.cupIndex1 : undefined;
  for (let index = bombIndex - 1; index >= 0; index--) {
    const event = events[index]!;
    if (event.type === "owncup" || event.type === "penalty") continue;
    if (event.side !== bomb.side || cup === undefined) return -1;
    if (
      event.type !== "bomb" &&
      HIT_TYPES.includes(event.type) &&
      getEventCups(event)[0] === cup
    )
      return index;
  }
  return -1;
};

const isBouncer = ({ type, data }: GameEvent) =>
  type === "bouncer" || ("bouncer" in data && !!data.bouncer);

// Wie getEventScore, nur zaehlen die Becher einer Bombe je zur Haelfte fuer beide Werfer (1,5 + 1,5).
// Findet sich der erste Ball nicht, zaehlen die Becher.
export const getEventHits = (events: GameEvent[]) => {
  const scores = events.map(getEventScore);
  events.forEach((event, index) => {
    if (event.type !== "bomb") return;
    const partner = findBombPartner(events, index);
    if (partner < 0) return;
    const share = splitBomb(
      scores[partner]!.cups + scores[index]!.cups,
      isBouncer(events[partner]!),
      isBouncer(event),
    );
    scores[partner]!.cups = share.first;
    scores[index]!.cups = share.second;
  });
  return scores;
};

const createStats = () => ({
  throws: 0,
  hits: 0,
  airballs: 0,
  offTables: 0, // Nullwuerfe "Vom Tisch"
  bouncers: 0,
  bombs: 0,
  ballsBacks: 0,
  onFires: 0,
  trickshotHits: 0,
  lastCups: 0,
  deathcups: 0,
  ownCups: 0,
  trickshotCatches: 0,
  edges: 0,
  penalties: 0,
  bestStreak: 0, // Treffer in Folge
  longestDrought: 0, // Wuerfe in Folge ohne Treffer
});
export type ThrowStats = ReturnType<typeof createStats>;

const MAX_KEYS: (keyof ThrowStats)[] = ["bestStreak", "longestDrought"];

// Wurfstatistik je Seite und Platz im Team
export const getThrowStats = (
  events: GameEvent[],
  { sides }: { sides: { players: unknown[] }[] },
): ThrowStats[][] => {
  const stats = sides.map((side) => side.players.map(createStats));
  const streaks = sides.map((side) => side.players.map(() => 0));
  const droughts = sides.map((side) => side.players.map(() => 0));
  const miss = (side: 0 | 1, position: number) => {
    const entry = stats[side]![position]!;
    streaks[side]![position] = 0;
    entry.longestDrought = Math.max(
      entry.longestDrought,
      ++droughts[side]![position]!,
    );
  };
  let catcher: number | null = null; // hat den Trickshot gefangen und wirft als Naechster

  for (const { type, data, side, position } of events) {
    const entry = position === null ? undefined : stats[side]?.[position];
    if (!entry || position === null) continue;
    const isCatcher = catcher === position;
    if (type === "owncup") entry.ownCups += data.cups.length;
    else if (type === "deathcup") entry.deathcups++;
    else if (type === "trickshot") {
      entry.throws++;
      miss(side, position);
      catcher = data.catcherIndex ?? null;
      if (catcher !== null && stats[side]![catcher]) {
        stats[side]![catcher]!.trickshotCatches++;
        streaks[side]![catcher] = 0;
      }
    } else if (type === "penalty") entry.penalties++;
    else {
      catcher = null;
      // Airball beim Trickshot zaehlt nicht als Wurf
      if (type === "airball" && isCatcher) continue;
      entry.throws++;
      if (HIT_TYPES.includes(type)) {
        entry.hits++;
        streaks[side]![position]!++;
        droughts[side]![position] = 0;
        if (isCatcher) entry.trickshotHits++;
        entry.bestStreak = Math.max(
          entry.bestStreak,
          streaks[side]![position]!,
        );
      } else miss(side, position);
      if (type === "miss" && data.edge) entry.edges++;
      // Ein Trickshot ohne Beruehrung heisst "Airball" und ist nicht "Vom Tisch"
      if (type === "miss" && data.offTable && !(isCatcher && isUntouched(data)))
        entry.offTables++;
      if (type === "airball") entry.airballs++;
      if (type === "bouncer" || ("bouncer" in data && data.bouncer))
        entry.bouncers++;
      if (type === "bomb") entry.bombs++;
      if (type === "ballsback") entry.ballsBacks++;
      if (type === "onfire") entry.onFires++;
      if (type === "lastCup") entry.lastCups++;
    }
  }
  return stats;
};

export const getAccuracy = ({
  hits,
  throws,
}: Pick<ThrowStats, "hits" | "throws">) =>
  throws ? Math.round((hits / throws) * 100) : 0;

// Der Ball hat weder Kante noch Tisch beruehrt
export const isUntouched = ({
  edge,
  touches,
}: Extract<GameEvent, { type: "miss" }>["data"]) => !edge && !touches;

// Wuerfe des Faengers direkt nach einem gefangenen Trickshot
export const getTrickshotThrows = (events: GameEvent[]) => {
  const throws = events.filter(({ position }) => position !== null);
  return new Set(
    throws.filter(({ side, position }, index) => {
      const previous = throws[index - 1];
      return (
        previous?.type === "trickshot" &&
        previous.side === side &&
        previous.data.catcherIndex === position
      );
    }),
  );
};

export type GameEvents = Map<string, GameEvent[]>; // Spiel -> Ereignisse, nur Spiele mit dem Knecht

const isOwnMistake = ({ type }: GameEvent) =>
  type === "owncup" || type === "penalty";

// Stellungen, die Wuerfe einer Seite haben stehen lassen. Im Doppel zaehlen sie fuer beide Partner
export const getSideFormations = (events: GameEvent[], side: 0 | 1) =>
  (getCupHistory(events)?.formations ?? [])
    .filter(({ event }) => event.side === side && !isOwnMistake(event))
    .map(({ formation }) => formation.name);

// Alle mit dem Knecht gezaehlten Spiele eines Spielers. null = noch keins
export const getPlayerThrows = (
  games: StatGame[],
  events: GameEvents,
  playerId: string,
) => {
  const total = createStats();
  // Becher (0-9, aus Sicht des Werfers), auf die jemand trifft und an deren Kante der Ball landet
  const cupHits = Array.from({ length: CUP_COUNT }, () => 0);
  const cupEdges = Array.from({ length: CUP_COUNT }, () => 0);
  // Wohin Nullwuerfe und Airballs gehen, soweit die Stelle bekannt ist
  const missFields = Object.fromEntries(
    MISS_QUADRANTS.map((quadrant) => [quadrant, 0]),
  ) as Record<MissQuadrant, number>;
  const airballSides = { links: 0, rechts: 0 };
  let gameCount = 0,
    wins = 0,
    points = 0;

  for (const game of games) {
    const gameEvents = events.get(game.id);
    const side =
      game.isRanked && gameEvents ? getPlayerSide(game, playerId) : null;
    if (side === null || !gameEvents) continue;
    const position = game.sides[side].players.findIndex(
      (player) => player.id === playerId,
    );
    gameCount++;
    if (getWinner(game) === side) wins++;
    points += game.sides[side].players[position]!.hits;

    const stats = getThrowStats(gameEvents, game)[side]![position]!;
    for (const key of Object.keys(total) as (keyof ThrowStats)[])
      total[key] = MAX_KEYS.includes(key)
        ? Math.max(total[key], stats[key])
        : total[key] + stats[key];

    const isOwn = (event: GameEvent) =>
      event.side === side &&
      event.position === position &&
      !isOwnMistake(event);
    // Ohne passenden Becherverlauf zaehlt die Position aus dem Wurf
    const phases = getCupHistory(gameEvents)?.racks[side === 0 ? 1 : 0];
    const hits = phases
      ? phases.flatMap(({ falls }) =>
          [...falls]
            .filter(([, { event }]) => isOwn(event))
            .map(([cup]) => cup),
        )
      : gameEvents.filter(isOwn).flatMap(getEventCups);
    for (const cup of hits) cupHits[cup]!++;
    const quadrants = getMissQuadrants(gameEvents);
    for (const [index, event] of gameEvents.entries()) {
      if (!isOwn(event)) continue;
      if (event.type === "miss" && event.data.edge)
        cupEdges[event.data.edge.cup]!++;
      const quadrant = quadrants.get(index);
      if (quadrant) missFields[quadrant]++;
      if (event.type === "airball" && event.data.side)
        airballSides[event.data.side]++;
    }
  }
  return gameCount
    ? {
        games: gameCount,
        wins,
        points,
        ...total,
        cupHits,
        cupEdges,
        missFields,
        airballSides,
      }
    : null;
};
