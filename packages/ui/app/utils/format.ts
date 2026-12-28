// "0:04 Uhr"
export const formatClock = (date: Date) =>
  `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")} Uhr`;

// "Heute, 15:37 Uhr" / "Gestern, 21:10 Uhr" / "18.10., 0:04 Uhr" / "18.10.2025, 0:04 Uhr"
export const formatGameTime = (date: Date, now = new Date()) => {
  const getDay = (value: Date) =>
    Math.round(
      Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) /
        86_400_000,
    );
  const daysAgo = getDay(now) - getDay(date);
  if (daysAgo === 0) return `Heute, ${formatClock(date)}`;
  if (daysAgo === 1) return `Gestern, ${formatClock(date)}`;
  const day = date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return `${day}, ${formatClock(date)}`;
};

const WEEKDAYS = [
  "Sonntag",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
];
export const formatWeekday = (date: Date) => WEEKDAYS[date.getDay()]!;
// "Fr, 31.10." bzw. "Fr, 31.10.2025"
export const formatDay = (date: Date) =>
  `${formatWeekday(date).slice(0, 2)}, ${date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })}`;

// "24.12.26", immer nach deutscher Zeit
export const formatShortDate = (date: Date) =>
  date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    timeZone: "Europe/Berlin",
  });

// "Samstag, 26.06.2027 · 14:00 Uhr"
export const formatTournamentStart = (date: Date) => {
  const day = date.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Berlin",
  });
  return `${day} · ${date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" })} Uhr`;
};

// Veraenderung des Ratings: "+12", "−8", "±0"
export const formatDelta = (delta: number) =>
  delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "±0";

// 6.5 -> "6,5"
export const formatScore = (score: number) => score.toLocaleString("de-DE");

export const getInitials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    (words[0]?.[0] ?? "?") + (words.length > 1 ? words.at(-1)![0] : "")
  ).toUpperCase();
};
