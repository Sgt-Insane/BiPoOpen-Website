import type { Highlights } from "@bipo/shared";
import { formatTournamentStart } from "../../../../packages/ui/app/utils/format";
import { CUP_PATH_SEGMENT } from "./league";
import { getTournamentPath } from "./links";
import { hasPhotos } from "./photos";

export type HomeSlide = {
  key: string;
  kicker: string;
  title: string;
  subtitle?: string;
  link: { to: string; label: string };
} & (
  | { kind: "countdown"; startsAt: number }
  | { kind: "league"; teams: Highlights["leagues"][number]["top"] }
  | { kind: "cup"; cup: NonNullable<Highlights["cup"]> }
  | { kind: "month"; players: NonNullable<Highlights["month"]>["top"] }
  | { kind: "tournament"; others: string[] }
  | { kind: "miles"; miles: NonNullable<Highlights["miles"]> }
);

const MONTHS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

const getLeagueSlideTitle = ({
  winnerName,
  top: [first, second],
}: Highlights["leagues"][number]) => {
  if (winnerName) return `${winnerName} holt die Meisterschaft`;
  return first!.place === second?.place
    ? "Kopf-an-Kopf an der Spitze"
    : `${first!.name} führt`;
};
const getCupSlideTitle = ({
  winnerName,
  decided,
  total,
  bestOf,
}: NonNullable<Highlights["cup"]>) =>
  winnerName
    ? `${winnerName} holt den Cup`
    : `${decided} von ${total} ${bestOf === 1 ? "Spielen gespielt" : "Duellen entschieden"}`;

// Die grossen Kacheln oben auf der Startseite. Jede erscheint nur, wenn es etwas zu zeigen gibt
export const getHomeSlides = (
  { leagues, cup, month, next, tournament, miles }: Highlights,
  now: number,
): HomeSlide[] => [
  ...(next && now < next.startsAt.getTime()
    ? [
        {
          kind: "countdown" as const,
          key: "countdown",
          kicker: next.name.replace(/^Weck /, ""),
          title: "Countdown läuft",
          startsAt: next.startsAt.getTime(),
          subtitle: formatTournamentStart(next.startsAt),
          link: next.isRegistrationOpen
            ? {
                to: `${getTournamentPath(next.slug)}/Anmeldung`,
                label: "Team anmelden",
              }
            : { to: getTournamentPath(next.slug), label: "Zum Turnier" },
        },
      ]
    : []),
  ...leagues.map((league) => ({
    kind: "league" as const,
    key: `league-${league.division}`,
    kicker: `BiPo League · ${league.division}. Liga`,
    title: getLeagueSlideTitle(league),
    teams: league.top,
    link: {
      to: `/League/${league.season}/${league.division}`,
      label: "Zur Tabelle",
    },
  })),
  ...(cup
    ? [
        {
          kind: "cup" as const,
          key: "cup",
          kicker: `League Cup · ${cup.round}`,
          title: getCupSlideTitle(cup),
          cup,
          link: {
            to: `/League/${cup.season}/${CUP_PATH_SEGMENT}`,
            label: "Zum Cup",
          },
        },
      ]
    : []),
  ...(month
    ? [
        {
          kind: "month" as const,
          key: "month",
          kicker: `Offene Spiele · ${MONTHS[month.month]}`,
          players: month.top,
          title: `${month.games} ${month.games === 1 ? "Spiel" : "Spiele"} ${month.isCurrent ? "diesen Monat" : `im ${MONTHS[month.month]}`}`,
          link: { to: "/Weltrangliste", label: "Zur Weltrangliste" },
        },
      ]
    : []),
  ...(tournament?.podium[0]
    ? [
        {
          kind: "tournament" as const,
          key: "tournament",
          kicker: tournament.name.replace(/^Weck /, ""),
          title: `${tournament.podium[0].name} holt den Titel`,
          subtitle: tournament.podium[0].players.join(" & "),
          others: tournament.podium.slice(1).map(({ name }) => name),
          link: hasPhotos(tournament.slug)
            ? {
                to: `${getTournamentPath(tournament.slug)}/Fotos`,
                label: "Fotos ansehen",
              }
            : { to: getTournamentPath(tournament.slug), label: "Zum Turnier" },
        },
      ]
    : []),
  ...(miles
    ? [
        {
          kind: "miles" as const,
          key: "miles",
          kicker: "Nackte Meilen",
          miles,
          title: miles.open
            ? `${miles.open} ${miles.open === 1 ? "Meile" : "Meilen"} noch offen`
            : "Alle Meilen gelaufen",
          link: { to: "/Nackte-Meilen", label: "Wer schuldet was?" },
        },
      ]
    : []),
];

export const getCountdown = (milliseconds: number) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return [
    { value: Math.floor(seconds / 86_400), label: "Tage" },
    { value: Math.floor(seconds / 3600) % 24, label: "Std" },
    { value: Math.floor(seconds / 60) % 60, label: "Min" },
    { value: seconds % 60, label: "Sek" },
  ];
};
