import {
  getWrappedYear,
  type Wrapped,
  type WrappedCard,
  type WrappedPlayer,
  type WrappedTypeKey,
} from "@bipo/shared";
import type { ComputedRef, InjectionKey, Ref } from "vue";

// ─── Von der Seite an alle Folien ───

export type WrappedContext = {
  year: ComputedRef<number>;
  slides: ComputedRef<Wrapped>;
  player: Ref<WrappedPlayer | undefined>;
  choose: (slug: string) => Promise<unknown>;
  next: () => void;
  restart: () => void;
};
export const WRAPPED_CONTEXT: InjectionKey<WrappedContext> = Symbol("wrapped");
export const useWrapped = () => inject(WRAPPED_CONTEXT)!;

export const WRAPPED_MONTHS = [
  "Jan",
  "Feb",
  "Mär",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dez",
];
const WHITE = "#FFFFFF",
  ROSE = "#FFD9DC",
  BLUE = "#51C4EB";
export const WRAPPED_CUPS = [
  [WHITE],
  [ROSE, WHITE],
  [WHITE, BLUE, ROSE],
  [ROSE, WHITE, ROSE, WHITE],
];

export const formatNumber = (value: number) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: 1 });
export const getFirstName = (name: string) => name.split(" ")[0]!;
// Eine Person mit vollem Namen, mehrere mit Vornamen: "Giulia & Simon"
export const getFirstNames = (players: { name: string }[]) =>
  players.length === 1
    ? players[0]!.name
    : players.map(({ name }) => getFirstName(name)).join(" & ") ||
      UNKNOWN_PLAYER;

const HEAT_LEVELS = [1, 3, 6, 10];
// Farbe eines Abends, die letzte gilt auch fuer alle hoeheren Stufen
export const getHeatColor = (games: number, palette: string[]) =>
  games < 0
    ? "transparent"
    : palette[
        Math.min(
          HEAT_LEVELS.filter((level) => games >= level).length,
          palette.length - 1,
        )
      ];

// ─── Schon angesehen? ───

const SEEN_KEY = "bp-wrapped-seen";
const getSeenKey = () => String(getWrappedYear(Date.now()));
export const hasSeenWrapped = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === getSeenKey();
  } catch {
    return false;
  }
};
export const markWrappedSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, getSeenKey());
  } catch {
    /* privater Modus */
  }
};

// ─── Spielertypen ───

type WrappedType = {
  isRare: boolean;
  icon: string;
  article: string;
  title: string; // mit Trennstelle, falls das Wort nicht auf die Karte passt
  titleSize: number;
  plainTitle: string;
  label: string;
  color: string;
  ink: string;
  rim: string; // Rand der Karte
  fill: string;
  highlight: keyof WrappedCard | null;
  rule: string;
};

// Reihenfolge wie WRAPPED_TYPE_KEYS
export const WRAPPED_TYPES: Record<WrappedTypeKey, WrappedType> = {
  legend: {
    isRare: true,
    icon: "👑",
    article: "DIE",
    title: "LEGENDE",
    titleSize: 30,
    plainTitle: "Legende",
    label: "Die Legende",
    color: "#F3CF6B",
    ink: "#2E2003",
    highlight: null,
    rim: "linear-gradient(160deg, #FFF6D6 0%, #F3CF6B 40%, #A87A12 75%, #F3CF6B 100%)",
    fill: "linear-gradient(160deg, #FBE3A0 0%, #F3CF6B 55%, #E0B23A 100%)",
    rule: "Mindestens zwei der drei großen Titel im Jahr: BiPo Open, Liga-Meister, Platz 1 der Weltrangliste am Jahresende.",
  },
  dominator: {
    isRare: true,
    icon: "💎",
    article: "DER",
    title: "DOMINATOR",
    titleSize: 30,
    plainTitle: "Dominator",
    label: "Der Dominator",
    color: "#BFE3FF",
    ink: "#0B2340",
    highlight: "wins",
    rim: "linear-gradient(160deg, #F2FAFF 0%, #BFE3FF 40%, #4E7FB8 75%, #BFE3FF 100%)",
    fill: "linear-gradient(160deg, #D8EEFF 0%, #BFE3FF 55%, #93C4EE 100%)",
    rule: "Siegquote ab 75 % bei mindestens 100 Spielen im Jahr.",
  },
  broom: {
    isRare: false,
    icon: "🧹",
    article: "DER",
    title: "BESEN",
    titleSize: 30,
    plainTitle: "Besen",
    label: "Der Besen",
    color: "#7FA6FF",
    ink: "#0B1F52",
    highlight: null,
    rim: "linear-gradient(160deg, #E8EFFF 0%, #7FA6FF 40%, #2F5BC9 75%, #7FA6FF 100%)",
    fill: "linear-gradient(160deg, #C6D6FF 0%, #7FA6FF 55%, #5C88F0 100%)",
    rule: "Der höchste Anteil an Siegen zu null, also ohne einen Treffer des Gegners. Ab 20 Spielen.",
  },
  comeback: {
    isRare: false,
    icon: "🔄",
    article: "DAS",
    title: "COMEBACK-KID",
    titleSize: 30,
    plainTitle: "Comeback-Kid",
    label: "Das Comeback-Kid",
    color: "#FFA766",
    ink: "#4A2306",
    highlight: "clutch",
    rim: "linear-gradient(160deg, #FFEEDF 0%, #FFA766 40%, #C9661F 75%, #FFA766 100%)",
    fill: "linear-gradient(160deg, #FFD3AE 0%, #FFA766 55%, #F28A3C 100%)",
    rule: "Der höchste Anteil an Siegen nach mindestens 3 Bechern Rückstand.",
  },
  fox: {
    isRare: false,
    icon: "🦊",
    article: "DER",
    title: "TURNIER\u00ADFUCHS",
    titleSize: 30,
    plainTitle: "Turnierfuchs",
    label: "Der Turnierfuchs",
    color: "#4FD8BA",
    ink: "#06392F",
    highlight: null,
    rim: "linear-gradient(160deg, #E2FBF5 0%, #4FD8BA 40%, #16967A 75%, #4FD8BA 100%)",
    fill: "linear-gradient(160deg, #B5F1E3 0%, #4FD8BA 55%, #34C2A2 100%)",
    rule: "Der größte Vorsprung der Siegquote in Liga, Pokal und Turnier gegenüber offenen Spielen. Ab 10 Wettkampfspielen.",
  },
  sniper: {
    isRare: false,
    icon: "🎯",
    article: "DER",
    title: "SCHARF\u00ADSCHÜTZE",
    titleSize: 30,
    plainTitle: "Scharfschütze",
    label: "Der Scharfschütze",
    color: "#FF8A96",
    ink: "#4A0F17",
    highlight: "hits",
    rim: "linear-gradient(160deg, #FFE9EB 0%, #FF8A96 40%, #B32A3A 75%, #FF8A96 100%)",
    fill: "linear-gradient(160deg, #FFC7CD 0%, #FF8A96 55%, #E85A6A 100%)",
    rule: "Die meisten Treffer pro Spiel. Ab 20 Spielen.",
  },
  inseparable: {
    isRare: false,
    icon: "💞",
    article: "",
    title: "UNZER\u00ADTRENNLICH",
    titleSize: 30,
    plainTitle: "Unzertrennlich",
    label: "Unzertrennlich",
    color: "#E9C79C",
    ink: "#3D2A12",
    highlight: "partner",
    rim: "linear-gradient(160deg, #FFF5E8 0%, #E9C79C 40%, #A87A45 75%, #E9C79C 100%)",
    fill: "linear-gradient(160deg, #F5E0C2 0%, #E9C79C 55%, #D6AA72 100%)",
    rule: "Der höchste Anteil an Spielen mit immer demselben Partner. Ab 20 Spielen.",
  },
  teamplayer: {
    isRare: false,
    icon: "🤝",
    article: "DER",
    title: "TEAM\u00ADPLAYER",
    titleSize: 30,
    plainTitle: "Teamplayer",
    label: "Der Teamplayer",
    color: "#7ED6EA",
    ink: "#0C3A47",
    highlight: "partner",
    rim: "linear-gradient(160deg, #E8FAFF 0%, #7ED6EA 40%, #2B8FA8 75%, #7ED6EA 100%)",
    fill: "linear-gradient(160deg, #BFEFFA 0%, #7ED6EA 55%, #55C2DA 100%)",
    rule: "Die meisten verschiedenen Partner im Verhältnis zur Anzahl Spiele. Ab 20 Spielen.",
  },
  marathon: {
    isRare: false,
    icon: "🏃",
    article: "DER",
    title: "MARATHON\u00ADLÄUFER",
    titleSize: 30,
    plainTitle: "Marathonläufer",
    label: "Der Marathonläufer",
    color: "#6EE7A0",
    ink: "#0C3A1E",
    highlight: "games",
    rim: "linear-gradient(160deg, #E9FFF1 0%, #6EE7A0 40%, #23905A 75%, #6EE7A0 100%)",
    fill: "linear-gradient(160deg, #C9F7DB 0%, #6EE7A0 55%, #3DBF7A 100%)",
    rule: "Die meisten Spiele im Jahr.",
  },
  opportunist: {
    isRare: false,
    icon: "🦸",
    article: "DER",
    title: "GELEGEN\u00ADHEITSHELD",
    titleSize: 27,
    plainTitle: "Gelegenheitsheld",
    label: "Der Gelegenheitsheld",
    color: "#C9EE7E",
    ink: "#24380A",
    highlight: "wins",
    rim: "linear-gradient(160deg, #F6FFE6 0%, #C9EE7E 40%, #6E9E2A 75%, #C9EE7E 100%)",
    fill: "linear-gradient(160deg, #E2F7BC 0%, #C9EE7E 55%, #A2D652 100%)",
    rule: "Weniger Spiele als der Durchschnitt, aber die beste Siegquote. Ab 10 Spielen.",
  },
  nightOwl: {
    isRare: false,
    icon: "🌙",
    article: "DER",
    title: "NACHT\u00ADSCHWÄRMER",
    titleSize: 30,
    plainTitle: "Nachtschwärmer",
    label: "Der Nachtschwärmer",
    color: "#B9A3FF",
    ink: "#241052",
    highlight: null,
    rim: "linear-gradient(160deg, #F2EDFF 0%, #B9A3FF 40%, #6E4FD6 75%, #B9A3FF 100%)",
    fill: "linear-gradient(160deg, #DCCFFF 0%, #B9A3FF 55%, #9B80F5 100%)",
    rule: "Der höchste Anteil an Spielen nach 22 Uhr. Ab 20 Spielen.",
  },
  unlucky: {
    isRare: false,
    icon: "🍀",
    article: "DER",
    title: "PECH\u00ADVOGEL",
    titleSize: 30,
    plainTitle: "Pechvogel",
    label: "Der Pechvogel",
    color: "#FF9CCF",
    ink: "#4A0B2C",
    highlight: null,
    rim: "linear-gradient(160deg, #FFEAF5 0%, #FF9CCF 40%, #C23D86 75%, #FF9CCF 100%)",
    fill: "linear-gradient(160deg, #FFC9E4 0%, #FF9CCF 55%, #F06AAE 100%)",
    rule: "Der höchste Anteil an Niederlagen mit genau einem Becher Unterschied. Ab 20 Spielen.",
  },
};

export const WRAPPED_CARD_STATS: { key: keyof WrappedCard; label: string }[] = [
  { key: "games", label: "SPIELE" },
  { key: "elo", label: "ELO" },
  { key: "wins", label: "SIEGE" },
  { key: "hits", label: "TREFFER" },
  { key: "clutch", label: "CLUTCH" },
  { key: "partner", label: "PARTNER" },
];
