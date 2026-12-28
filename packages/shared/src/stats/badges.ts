import { getPlayerSide, getWinner, type StatGame } from "./statGame";

// Abzeichen eines Spielers. Reihen (series) haben mehrere Stufen: Gezeigt werden die hoechste erreichte und die naechste

type BadgeDefinition = {
  id: string;
  group: "milestone" | "performance";
  series?: "games" | "wins" | "hits" | "winrate";
  target?: number;
  unit?: string;
  emoji: string;
  name: string;
  goal: string; // steht klein unter dem Namen
  description: string;
};

const MIN_WINRATE_GAMES = 20;

type Step = [target: number, name: string];
const createSteps = (
  series: "games" | "wins" | "hits",
  emoji: string,
  unit: string,
  verb: string,
  steps: Step[],
) =>
  steps.map(([target, name]): BadgeDefinition => {
    const goal = `${target.toLocaleString("de-DE")} ${unit}`;
    return {
      id: `${series}-${target}`,
      group: "milestone",
      series,
      target,
      emoji,
      name,
      goal,
      description: `${name}: ${goal} ${verb}`,
    };
  });
const createWinrate = (target: number, emoji: string): BadgeDefinition => ({
  id: `winrate-${target}`,
  group: "performance",
  series: "winrate",
  target,
  unit: " %",
  emoji,
  name: `Über ${target} %`,
  goal: "Siegquote",
  description: `Siegquote über ${target} % (mind. ${MIN_WINRATE_GAMES} Spiele)`,
});

export const BADGES: BadgeDefinition[] = [
  createWinrate(60, "📈"),
  createWinrate(75, "🚀"),
  {
    id: "shutout",
    group: "performance",
    emoji: "🧹",
    name: "Zu Null",
    goal: "ein Spiel",
    description:
      "Ein Spiel gewonnen, ohne dass der Gegner einen Becher getroffen hat",
  },
  ...createSteps("games", "⭐", "Spiele", "absolviert", [
    [100, "Stammgast"],
    [200, "Veteran"],
    [300, "Legende"],
    [500, "Unstoppable"],
  ]),
  ...createSteps("wins", "🏅", "Siege", "errungen", [
    [100, "Dominator"],
    [200, "Unbesiegbar"],
  ]),
  ...createSteps("hits", "🎯", "Treffer", "erzielt", [
    [500, "Präzisionsmaschine"],
    [1000, "Tausender"],
    [2000, "Scharfschütze"],
  ]),
  {
    id: "first-game",
    group: "milestone",
    emoji: "🚩",
    name: "Erstes Spiel",
    goal: "",
    description: "Erstes Spiel absolviert",
  },
];

export type Badge = {
  id: string;
  isUnlocked: boolean;
  value: number | null; // Fortschritt in einer Reihe
  reachedAt: number | null; // null: Eine Quote kann auch wieder sinken
};

// Alle Abzeichen, auch die gesperrten
export const getBadges = (games: StatGame[], playerId: string): Badge[] => {
  const totals = { games: 0, wins: 0, hits: 0 };
  const reachedAt = new Map<string, number>();
  const steps = BADGES.filter(({ series }) => series && series !== "winrate");
  for (const game of games) {
    const side = game.isRanked ? getPlayerSide(game, playerId) : null;
    if (side === null) continue;
    const reach = (id: string) => {
      if (!reachedAt.has(id)) reachedAt.set(id, game.time);
    };
    const isWin = getWinner(game) === side;
    totals.games++;
    if (isWin) totals.wins++;
    if (game.hasPlayerHits)
      totals.hits += game.sides[side].players.find(
        ({ id }) => id === playerId,
      )!.hits;
    reach("first-game");
    if (isWin && game.hasScores && !game.sides[side === 0 ? 1 : 0].score)
      reach("shutout");
    for (const { id, series, target } of steps)
      if (totals[series as keyof typeof totals] >= target!) reach(id);
  }
  const winrate = totals.games
    ? Math.round((totals.wins / totals.games) * 100)
    : 0;
  return BADGES.map(({ id, series, target }) =>
    series === "winrate"
      ? {
          id,
          isUnlocked: totals.games >= MIN_WINRATE_GAMES && winrate >= target!,
          value: winrate,
          reachedAt: null,
        }
      : {
          id,
          isUnlocked: reachedAt.has(id),
          value: series ? totals[series] : null,
          reachedAt: reachedAt.get(id) ?? null,
        },
  );
};

export const getBadgeDefinition = (id: string) =>
  BADGES.find((badge) => badge.id === id)!;

// Je Reihe nur die hoechste erreichte und die naechste Stufe
export const getVisibleBadges = (badges: Badge[]) =>
  badges.filter((badge) => {
    const { series } = getBadgeDefinition(badge.id);
    if (!series) return true;
    const steps = badges.filter(
      (other) =>
        getBadgeDefinition(other.id).series === series &&
        other.isUnlocked === badge.isUnlocked,
    );
    return badge === (badge.isUnlocked ? steps.at(-1) : steps[0]);
  });
