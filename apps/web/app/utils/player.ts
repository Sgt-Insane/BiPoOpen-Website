import type { PlayerProfile, StatsFormat, StatsPeriod } from "@bipo/shared";

export const PERIOD_OPTIONS: { value: StatsPeriod; label: string }[] = [
  { value: "all", label: "Gesamte Zeit" },
  { value: "1m", label: "Letzter Monat" },
  { value: "3m", label: "Letzte 3 Monate" },
  { value: "6m", label: "Letzte 6 Monate" },
  { value: "1y", label: "Letztes Jahr" },
];
export const FORMAT_OPTIONS: {
  value: Exclude<StatsFormat, "all">;
  label: string;
}[] = [
  { value: "1v1", label: "1 vs 1" },
  { value: "2v2", label: "2 vs 2" },
];

export const getRate = ({ games, wins }: { games: number; wins: number }) =>
  games ? Math.round((wins / games) * 100) : 0;
export const formatCount = (count: number, singular: string, plural: string) =>
  `${count.toLocaleString("de-DE")} ${count === 1 ? singular : plural}`;

export const formatDecimal = (value: number) =>
  value.toLocaleString("de-DE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

// ─── Aktivitaet ───

export type ActivityDay = {
  date: number;
  games: number;
  wins: number;
  level: number;
};
export const ACTIVITY_LEVELS = 5;
// 0 = kein Spiel, danach 1, 2-3, 4-6 und ab 7 Spielen
const getLevel = (games: number) =>
  games > 6 ? 4 : games > 3 ? 3 : games > 1 ? 2 : games;

const DAY = 24 * 60 * 60 * 1000;
const getMaxIndex = (values: number[]) => values.indexOf(Math.max(...values));

// Kalender eines Jahres: Spalten sind Wochen ab Montag. Tage nach heute und ausserhalb des Jahres bleiben leer.
// Gerechnet wird in UTC, damit die Zeitumstellung keinen Tag verschiebt
export const getActivityYear = (
  days: PlayerProfile["days"],
  year: number,
  today: number,
) => {
  const counts = new Map(days.map((day) => [day.date, day]));
  const start = Date.UTC(year, 0, 1);
  const dayCount = (Date.UTC(year + 1, 0, 1) - start) / DAY;
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const weekCount = Math.ceil((offset + dayCount) / 7);
  const monthGames = Array.from({ length: 12 }, () => 0);
  const weekdayGames = Array.from({ length: 7 }, () => 0);
  let games = 0,
    playDays = 0,
    streak = 0,
    longestStreak = 0;
  const cells = Array.from(
    { length: weekCount * 7 },
    (_, index): ActivityDay | null => {
      const date = start + (index - offset) * DAY;
      if (index < offset || index >= offset + dayCount || date > today)
        return null;
      const { games: count, wins } = counts.get(date) ?? { games: 0, wins: 0 };
      games += count;
      monthGames[new Date(date).getUTCMonth()]! += count;
      weekdayGames[index % 7]! += count;
      if (count) playDays++;
      streak = count ? streak + 1 : 0;
      longestStreak = Math.max(longestStreak, streak);
      return { date, games: count, wins, level: getLevel(count) };
    },
  );
  const topMonth = getMaxIndex(monthGames);
  return {
    cells,
    weekCount,
    games,
    playDays,
    longestStreak,
    topMonth,
    topMonthGames: monthGames[topMonth]!,
    topWeekday: getMaxIndex(weekdayGames),
    // Spalte mit dem Monatsersten
    monthColumns: monthGames.map((_, month) =>
      Math.floor((offset + (Date.UTC(year, month, 1) - start) / DAY) / 7),
    ),
  };
};

// ─── Vergleich ───

export const getAccuracy = ({
  hits,
  throws,
}: {
  hits: number;
  throws: number;
}) => (throws ? Math.round((hits / throws) * 100) : 0);

export type CompareRow = {
  label: string;
  texts: [string, string];
  shares: [number, number];
  better: 0 | 1 | null;
};
type Values = [number | null, number | null];

// null = kein Wert. isLowest: der kleinere Wert ist besser, z.B. der Rang
const createRow = (
  label: string,
  values: Values,
  format: (value: number) => string,
  isLowest = false,
): CompareRow | null => {
  if (values[0] === null && values[1] === null) return null;
  const weights = values.map((value) =>
    value === null ? 0 : isLowest ? 1 / Math.max(value, 1) : Math.max(value, 0),
  ) as [number, number];
  const total = weights[0] + weights[1] || 1;
  const better =
    values[0] === values[1]
      ? null
      : values[1] === null ||
          (values[0] !== null &&
            (isLowest ? values[0] < values[1] : values[0] > values[1]))
        ? 0
        : 1;
  return {
    label,
    texts: values.map((value) => (value === null ? "–" : format(value))) as [
      string,
      string,
    ],
    shares: weights.map((weight) => (weight / total) * 100) as [number, number],
    better,
  };
};

export const getCompareGroups = (profiles: [PlayerProfile, PlayerProfile]) => {
  const pick = (
    getValue: (profile: PlayerProfile) => number | null | undefined,
  ) => profiles.map((profile) => getValue(profile) ?? null) as Values;
  const format = (value: number) => value.toLocaleString("de-DE");
  const formatPercent = (value: number) => `${value} %`;
  return [
    {
      title: "Weltrangliste",
      rows: [
        createRow(
          "Elo",
          pick(({ elo }) => elo?.rating),
          format,
        ),
        createRow(
          "Rang",
          pick(({ elo }) => elo?.rank),
          (value) => `${value}.`,
          true,
        ),
        createRow(
          "Bestwert",
          pick(({ elo }) => elo?.peak),
          format,
        ),
      ],
    },
    {
      title: "Alle Spiele",
      rows: [
        createRow(
          "Spiele",
          pick(({ stats }) => stats.games),
          format,
        ),
        createRow(
          "Siege",
          pick(({ stats }) => stats.wins),
          format,
        ),
        createRow(
          "Siegquote",
          pick(({ stats }) => getRate(stats)),
          formatPercent,
        ),
        createRow(
          "Becher pro Spiel",
          pick(({ stats }) =>
            stats.gamesWithHits ? stats.hits / stats.gamesWithHits : null,
          ),
          formatDecimal,
        ),
        createRow(
          "Längste Siegserie",
          pick(({ stats }) => stats.bestWinStreak),
          format,
        ),
        createRow(
          "Aktuelle Serie",
          pick(({ stats }) => stats.currentWinStreak),
          format,
        ),
      ],
    },
    {
      title: "BiPo Knecht",
      rows: [
        createRow(
          "Trefferquote",
          pick(({ throws }) => throws && getAccuracy(throws)),
          formatPercent,
        ),
        createRow(
          "Becher pro Spiel",
          pick(({ throws }) => throws && throws.points / throws.games),
          formatDecimal,
        ),
        createRow(
          "Treffer in Folge",
          pick(({ throws }) => throws?.bestStreak),
          format,
        ),
        createRow(
          "Bomben",
          pick(({ throws }) => throws?.bombs),
          format,
        ),
        createRow(
          "Bouncer",
          pick(({ throws }) => throws?.bouncers),
          format,
        ),
        createRow(
          "On Fire",
          pick(({ throws }) => throws?.onFires),
          format,
        ),
        createRow(
          "Letzte Becher",
          pick(({ throws }) => throws?.lastCups),
          format,
        ),
      ],
    },
  ]
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => row !== null),
    }))
    .filter(({ rows }) => rows.length);
};
