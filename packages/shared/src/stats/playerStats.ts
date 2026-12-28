import { getPlayerSide, getWinner, type StatGame } from "./statGame";

export type StatsPeriod = "1m" | "3m" | "6m" | "1y" | "all";
export type StatsFormat = "1v1" | "2v2" | "all";
export type GameResult = "W" | "L" | "D";

const PERIOD_DAYS: Record<Exclude<StatsPeriod, "all">, number> = {
  "1m": 30,
  "3m": 90,
  "6m": 180,
  "1y": 365,
};
const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_FORM_GAMES = 10;
const TOP_PLAYERS = 5;
const HOURS_PER_BLOCK = 2;

const getFormat = ({ sides }: StatGame): "1v1" | "2v2" | "other" => {
  const [size1, size2] = sides.map((side) => side.players.length);
  return size1 !== size2
    ? "other"
    : size1 === 1
      ? "1v1"
      : size1 === 2
        ? "2v2"
        : "other";
};

// Offene Spiele werden nach der Zahl der Spieler unterschieden. "other": z.B. 2 gegen 1 oder 3 gegen 3
const getCategory = (game: StatGame) =>
  game.kind === "open" ? (`open-${getFormat(game)}` as const) : game.kind;
export type StatsCategory = ReturnType<typeof getCategory>;

// Der Server laeuft in einer anderen Zeitzone als die Spieler
const hourFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  hourCycle: "h23",
});

type Tally = { games: number; wins: number; losses: number };
const addResult = (tally: Tally, result: GameResult) => {
  tally.games++;
  if (result === "W") tally.wins++;
  if (result === "L") tally.losses++;
};
const createTally = (): Tally => ({ games: 0, wins: 0, losses: 0 });

// Zaehlt je Schluessel, z.B. je Gegner
const getTally = <K>(tallies: Map<K, Tally>, key: K) => {
  let tally = tallies.get(key);
  if (!tally) tallies.set(key, (tally = createTally()));
  return tally;
};

// Laengste Folge desselben Ergebnisses. Ein Unentschieden beendet jede Serie
const getStreaks = (results: GameResult[]) => {
  const best = { W: 0, L: 0, D: 0 };
  let current = 0;
  results.forEach((result, index) => {
    current = result === results[index - 1] ? current + 1 : 1;
    best[result] = Math.max(best[result], current);
  });
  return {
    currentWinStreak: results.at(-1) === "W" ? current : 0,
    bestWinStreak: best.W,
    longestLosingStreak: best.L,
  };
};

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
// Tage mit gewerteten Spielen, aeltester zuerst. date: Mitternacht des Tages in UTC
export const getPlayerDays = (games: StatGame[], playerId: string) => {
  const days = new Map<string, { games: number; wins: number }>();
  for (const game of games) {
    const side =
      game.isRanked && game.time ? getPlayerSide(game, playerId) : null;
    if (side === null) continue;
    const date = dayFormat.format(game.time);
    const day = days.get(date) ?? { games: 0, wins: 0 };
    day.games++;
    if (getWinner(game) === side) day.wins++;
    days.set(date, day);
  }
  return [...days].map(([date, day]) => ({ date: Date.parse(date), ...day }));
};

// Bilanz von a: gegen b und zusammen im Team
export const getDuel = (games: StatGame[], a: string, b: string) => {
  const duel = { against: createTally(), together: createTally() };
  for (const game of games) {
    const sideA = game.isRanked ? getPlayerSide(game, a) : null;
    const sideB = getPlayerSide(game, b);
    if (sideA === null || sideB === null) continue;
    const winner = getWinner(game);
    addResult(
      sideA === sideB ? duel.together : duel.against,
      winner === null ? "D" : winner === sideA ? "W" : "L",
    );
  }
  return duel;
};

// Kennzahlen eines Spielers. Spiele ohne Wertung (is_ranked) zaehlen nicht mit
export const getPlayerStats = (
  allGames: StatGame[],
  playerId: string,
  {
    now,
    period,
    format,
  }: { now: number; period: StatsPeriod; format: StatsFormat },
) => {
  const since =
    period === "all" ? -Infinity : now - PERIOD_DAYS[period] * DAY_MS;
  const total = createTally();
  const categories = new Map<
    StatsCategory,
    Tally & { hits: number; gamesWithHits: number }
  >();
  const opponents = new Map<string, Tally>();
  const partners = new Map<string, Tally>();
  const timeOfDay = new Map<number, Tally>();
  const results: GameResult[] = [];
  let fastestWinMinutes: number | null = null;

  for (const game of allGames) {
    const side =
      game.isRanked && game.time > since ? getPlayerSide(game, playerId) : null;
    if (side === null || (format !== "all" && getFormat(game) !== format))
      continue;
    const own = game.sides[side].players;
    const others = game.sides[side === 0 ? 1 : 0].players;
    const winner = getWinner(game);
    const result: GameResult =
      winner === null ? "D" : winner === side ? "W" : "L";
    results.push(result);
    addResult(total, result);

    const category = getCategory(game);
    let entry = categories.get(category);
    if (!entry)
      categories.set(
        category,
        (entry = { ...createTally(), hits: 0, gamesWithHits: 0 }),
      );
    addResult(entry, result);
    if (game.hasPlayerHits) {
      entry.hits += own.find((player) => player.id === playerId)!.hits;
      entry.gamesWithHits++;
    }

    // Gegner zaehlen in ihrer Zusammensetzung, Partner einzeln
    const opponentIds = others.flatMap(({ id }) => id ?? []).sort();
    if (opponentIds.length)
      addResult(getTally(opponents, opponentIds.join("|")), result);
    for (const id of new Set(own.flatMap((player) => player.id ?? [])))
      if (id !== playerId) addResult(getTally(partners, id), result);

    const hour = Number(hourFormat.format(game.time));
    addResult(getTally(timeOfDay, hour - (hour % HOURS_PER_BLOCK)), result);
    if (result === "W" && game.durationMinutes && game.durationMinutes > 0)
      fastestWinMinutes = Math.min(
        fastestWinMinutes ?? Infinity,
        game.durationMinutes,
      );
  }

  const byGames = (a: Tally, b: Tally) => b.games - a.games || b.wins - a.wins;
  const categoryList = [...categories].map(([category, values]) => ({
    category,
    ...values,
  }));
  return {
    ...total,
    hits: categoryList.reduce((sum, { hits }) => sum + hits, 0),
    gamesWithHits: categoryList.reduce(
      (sum, { gamesWithHits }) => sum + gamesWithHits,
      0,
    ),
    ...getStreaks(results),
    recentForm: results.slice(-RECENT_FORM_GAMES).reverse(), // neuestes zuerst
    categories: categoryList,
    opponents: [...opponents]
      .map(([key, tally]) => ({ playerIds: key.split("|"), ...tally }))
      .sort(byGames)
      .slice(0, TOP_PLAYERS),
    partners: [...partners]
      .map(([id, tally]) => ({ playerId: id, ...tally }))
      .sort(byGames)
      .slice(0, TOP_PLAYERS),
    timeOfDay: [...timeOfDay]
      .map(([fromHour, tally]) => ({ fromHour, ...tally }))
      .sort((a, b) => a.fromHour - b.fromHour),
    fastestWinMinutes,
  };
};
