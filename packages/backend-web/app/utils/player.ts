import type { PlayerProfile, StatsFormat, StatsPeriod } from '@bipo/shared';

export const PERIOD_OPTIONS: { value: StatsPeriod; label: string }[] = [
    { value: 'all', label: 'Gesamte Zeit' }, { value: '1m', label: 'Letzter Monat' }, { value: '3m', label: 'Letzte 3 Monate' },
    { value: '6m', label: 'Letzte 6 Monate' }, { value: '1y', label: 'Letztes Jahr' },
];
export const FORMAT_OPTIONS: { value: Exclude<StatsFormat, 'all'>; label: string }[] = [{ value: '1v1', label: '1 vs 1' }, { value: '2v2', label: '2 vs 2' }];

export const getRate = ({ games, wins }: { games: number; wins: number }) => (games ? Math.round(wins / games * 100) : 0);
export const formatCount = (count: number, singular: string, plural: string) => `${count.toLocaleString('de-DE')} ${count === 1 ? singular : plural}`;

// ─── Aktivitaet ───

export type ActivityDay = { date: number; games: number; wins: number; level: number };
export const ACTIVITY_LEVELS = 5;
// 0 = kein Spiel, danach 1, 2-3, 4-6 und ab 7 Spielen
const getLevel = (games: number) => (games > 6 ? 4 : games > 3 ? 3 : games > 1 ? 2 : games);

const DAY = 24 * 60 * 60 * 1000;
const getMaxIndex = (values: number[]) => values.indexOf(Math.max(...values));

// Kalender eines Jahres: Spalten sind Wochen ab Montag. Tage nach heute und ausserhalb des Jahres bleiben leer.
// Gerechnet wird in UTC, damit die Zeitumstellung keinen Tag verschiebt
export const getActivityYear = (days: PlayerProfile['days'], year: number, today: number) => {
    const counts = new Map(days.map(day => [day.date, day]));
    const start = Date.UTC(year, 0, 1);
    const dayCount = (Date.UTC(year + 1, 0, 1) - start) / DAY;
    const offset = (new Date(start).getUTCDay() + 6) % 7;
    const weekCount = Math.ceil((offset + dayCount) / 7);
    const monthGames = Array.from({ length: 12 }, () => 0);
    const weekdayGames = Array.from({ length: 7 }, () => 0);
    let games = 0, playDays = 0, streak = 0, longestStreak = 0;
    const cells = Array.from({ length: weekCount * 7 }, (_, index): ActivityDay | null => {
        const date = start + (index - offset) * DAY;
        if (index < offset || index >= offset + dayCount || date > today) return null;
        const { games: count, wins } = counts.get(date) ?? { games: 0, wins: 0 };
        games += count;
        monthGames[new Date(date).getUTCMonth()]! += count;
        weekdayGames[index % 7]! += count;
        if (count) playDays++;
        streak = count ? streak + 1 : 0;
        longestStreak = Math.max(longestStreak, streak);
        return { date, games: count, wins, level: getLevel(count) };
    });
    const topMonth = getMaxIndex(monthGames);
    return {
        cells, weekCount, games, playDays, longestStreak, topMonth, topMonthGames: monthGames[topMonth]!, topWeekday: getMaxIndex(weekdayGames),
        // Spalte mit dem Monatsersten
        monthColumns: monthGames.map((_, month) => Math.floor((offset + (Date.UTC(year, month, 1) - start) / DAY) / 7)),
    };
};
