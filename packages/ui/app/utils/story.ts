import {
  getAccuracy,
  getAwards,
  getThrowStats,
  type GameAward,
  type GameDetail,
  type Pair,
} from "@bipo/shared";
import { formatDelta } from "./format";
import { formatGameClock, getSideColor, type ThrowGame } from "./gameThrows";
import { formatPoints } from "./knechtMatch";
import { getSideName, UNKNOWN_PLAYER } from "./match";

// Story-Bild: Statistik eines gezaehlten Spiels als durchsichtiges PNG (1080 x 1920). In Instagram oder Snapchat liegt es
// ueber einem eigenen Foto. 'light' = weisse Schrift mit Schatten fuer dunkle Fotos, 'dark' = dunkle Schrift fuer helle

export type StoryGame = ThrowGame &
  Pick<GameDetail, "cupColors"> &
  Partial<Pick<GameDetail, "elo">>;
export type StoryTheme = "light" | "dark";
export type StoryPosition = "top" | "middle" | "bottom";

export type StoryPlayer = {
  side: 0 | 1;
  name: string;
  hits: number;
  throws: number;
  accuracy: number;
  points: string;
  bestStreak: number;
  award: GameAward | null;
  eloDelta: number | null;
};
export type StoryData = {
  sides: Pair<{ name: string; color: string; score: string }>;
  result: string;
  winner: 0 | 1 | null;
  date: string;
  players: StoryPlayer[];
};

export const getStoryData = (game: StoryGame): StoryData => {
  const { sides, playedAt, endedAt, elo } = game;
  const [first, second] = sides.map(({ score }) => score ?? 0) as [
    number,
    number,
  ];
  const winner = first === second ? null : first > second ? 0 : 1;
  const stats = getThrowStats(game.events, game);
  const entries = sides.flatMap(({ players }, side) =>
    players.map(({ player, score }, position) => ({
      ...stats[side]![position]!,
      side: side as 0 | 1,
      points: score ?? 0,
      player,
    })),
  );
  const awards = getAwards(entries);
  // Mehrere Namen stehen in der Mehrzahl, ein Teamname nie
  const getResult = () =>
    winner === null
      ? "Unentschieden"
      : `${getSideName(sides[winner])} ${!sides[winner].team && sides[winner].players.length > 1 ? "gewinnen" : "gewinnt"}`;
  const duration =
    playedAt && endedAt
      ? `${formatGameClock((endedAt.getTime() - playedAt.getTime()) / 1000)} min`
      : "";
  return {
    sides: ([0, 1] as const).map((side) => ({
      name: getSideName(sides[side]),
      color: getSideColor(game.cupColors, side),
      score: formatPoints(sides[side].score ?? 0),
    })) as StoryData["sides"],
    winner,
    result: [getResult(), duration].filter(Boolean).join("  ·  "),
    date:
      playedAt?.toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }) ?? "",
    players: entries.map(
      ({ side, player, hits, throws, points, bestStreak }, index) => ({
        side,
        hits,
        throws,
        bestStreak,
        name: player?.name ?? UNKNOWN_PLAYER,
        accuracy: getAccuracy({ hits, throws }),
        points: formatPoints(points),
        award: awards[index] ?? null,
        eloDelta:
          elo?.[side].find(({ playerId }) => playerId === player?.id)?.delta ??
          null,
      }),
    ),
  };
};

// ─── Zeichnen ───
const WIDTH = 1080;
const HEIGHT = 1920;
// Abstand zu den Bedienelementen von Instagram und Snapchat
const SAFE_TOP = 250;
const SAFE_BOTTOM = 340;
const MAX_CONTENT = HEIGHT - SAFE_TOP - 80;
const PADDING = 70;
const INNER = WIDTH - PADDING * 2;
const CENTER = WIDTH / 2;
const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const THEMES = {
  light: {
    text: "#FFFFFF",
    muted: "rgba(255, 255, 255, .82)",
    grid: "rgba(255, 255, 255, .45)",
    note: "none",
    noteTint: ".45",
    shadow: "rgba(0, 0, 0, .45)",
  },
  dark: {
    text: "#0C1E47",
    muted: "rgba(12, 30, 71, .72)",
    grid: "rgba(12, 30, 71, .35)",
    note: "rgba(255, 255, 255, .75)",
    noteTint: ".18",
    shadow: "transparent",
  },
};
// Dieselben Farben fuer den Becherverlauf (MatchCupChart)
export const getStoryChartStyle = (theme: StoryTheme) => {
  const { text, muted, grid, note, noteTint } = THEMES[theme];
  return {
    "--bp-text-strong": text,
    "--bp-text-muted": muted,
    "--bp-border": grid,
    "--bp-surface": "#FFFFFF",
    "--chart-note": note,
    "--chart-note-tint": noteTint,
  };
};

type TextOptions = {
  size: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
};
const createPen = (context: CanvasRenderingContext2D, theme: StoryTheme) => {
  const { text, muted, shadow } = THEMES[theme];
  context.shadowColor = shadow;
  context.shadowBlur = 18;
  context.shadowOffsetY = 4;
  return {
    color: text,
    muted,
    context,
    // Nie kuerzen: Passt der Text nicht, wird die Schrift kleiner
    write: (
      value: string,
      x: number,
      y: number,
      {
        size,
        weight = 800,
        color = text,
        align = "left",
        maxWidth = Infinity,
      }: TextOptions,
    ) => {
      context.font = `${weight} ${size}px ${FONT}`;
      const { width } = context.measureText(value);
      if (width > maxWidth)
        context.font = `${weight} ${Math.floor((size * maxWidth) / width)}px ${FONT}`;
      context.fillStyle = color;
      context.textAlign = align;
      context.fillText(value, x, y);
    },
    bar: (
      x: number,
      y: number,
      width: number,
      height: number,
      color: string,
    ) => {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(x, y, width, height, Math.min(width, height) / 2);
      context.fill();
    },
  };
};
type Pen = ReturnType<typeof createPen>;

// Jede Vorlage gibt zurueck, wie hoch sie geworden ist
const drawBrand = ({ write, muted }: Pen, { date }: StoryData) =>
  write(["WECK BIPO OPEN", date].filter(Boolean).join("  ·  "), CENTER, 70, {
    size: 34,
    weight: 700,
    color: muted,
    align: "center",
  });

const drawResult = (pen: Pen, data: StoryData) => {
  data.sides.forEach(({ name, color, score }, side) => {
    const top = 120 + side * 150;
    const textColor =
      data.winner === null || data.winner === side ? pen.color : pen.muted;
    pen.bar(PADDING, top, 18, 112, color);
    pen.write(name, PADDING + 48, top + 80, {
      size: 66,
      color: textColor,
      maxWidth: INNER - 260,
    });
    pen.write(score, WIDTH - PADDING, top + 96, {
      size: 128,
      weight: 900,
      color: textColor,
      align: "right",
    });
  });
  pen.write(data.result, CENTER, 480, {
    size: 40,
    weight: 700,
    color: pen.muted,
    align: "center",
    maxWidth: INNER,
  });
  return 520;
};

const drawCurve = (
  { write, context }: Pen,
  { sides }: StoryData,
  chart: HTMLImageElement | null,
) => {
  write(":", CENTER, 200, { size: 110, weight: 900, align: "center" });
  write(sides[0].score, CENTER - 40, 210, {
    size: 120,
    weight: 900,
    color: sides[0].color,
    align: "right",
  });
  write(sides[1].score, CENTER + 40, 210, {
    size: 120,
    weight: 900,
    color: sides[1].color,
  });
  if (!chart) return 260;
  const height = (chart.height * INNER) / chart.width;
  context.drawImage(chart, PADDING, 270, INNER, height);
  return 300 + height;
};

const drawPlayer = (
  pen: Pen,
  { sides, winner }: StoryData,
  player: StoryPlayer,
) => {
  const {
    side,
    name,
    accuracy,
    hits,
    throws,
    points,
    bestStreak,
    eloDelta,
    award,
  } = player;
  const opponent = sides[side ? 0 : 1];
  const { color, score } = sides[side];
  pen.write(name, CENTER, 200, {
    size: 104,
    weight: 900,
    align: "center",
    maxWidth: INNER,
  });
  pen.write(
    `${winner === null ? "Unentschieden" : winner === side ? "Sieg" : "Niederlage"} ${score} : ${opponent.score} gegen ${opponent.name}`,
    CENTER,
    262,
    {
      size: 38,
      weight: 700,
      color: pen.muted,
      align: "center",
      maxWidth: INNER,
    },
  );
  const tiles = [
    [`${accuracy} %`, `${hits}/${throws} Treffer`],
    [points, "Becher"],
    [String(bestStreak), "in Folge"],
    ...(eloDelta === null ? [] : [[formatDelta(eloDelta), "Elo"]]),
  ] as [string, string][];
  const width = (INNER - 24 * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([value, label], index) => {
    const x = PADDING + index * (width + 24);
    pen.bar(x, 320, width, 12, color);
    pen.write(value, x + width / 2, 450, {
      size: tiles.length > 3 ? 76 : 88,
      weight: 900,
      align: "center",
      maxWidth: width,
    });
    pen.write(label, x + width / 2, 506, {
      size: 32,
      weight: 700,
      color: pen.muted,
      align: "center",
      maxWidth: width,
    });
  });
  if (!award) return 560;
  pen.write(`${award.icon}  ${award.title}`, CENTER, 620, {
    size: 56,
    weight: 900,
    align: "center",
    maxWidth: INNER,
  });
  pen.write(award.detail, CENTER, 676, {
    size: 34,
    weight: 700,
    color: pen.muted,
    align: "center",
    maxWidth: INNER,
  });
  return 720;
};

const drawAwards = (pen: Pen, { players, sides }: StoryData) => {
  pen.write("Titel", CENTER, 170, { size: 76, weight: 900, align: "center" });
  let y = 250;
  for (const { award, name, side } of players) {
    if (!award) continue;
    pen.bar(PADDING, y, 14, 96, sides[side].color);
    pen.write(award.icon, PADDING + 44, y + 70, { size: 60 });
    pen.write(name, PADDING + 140, y + 36, {
      size: 34,
      color: pen.muted,
      maxWidth: INNER - 150,
    });
    pen.write(award.title, PADDING + 140, y + 90, {
      size: 54,
      weight: 900,
      maxWidth: INNER - 150,
    });
    y += 130;
  }
  return y + 10;
};

export type StoryTemplate =
  { type: "result" | "curve" | "awards" } | { type: "player"; index: number };

// Erst auf einen Entwurf, weil sich die Hoehe erst beim Zeichnen ergibt, dann an die gewaehlte Stelle
export const drawStory = (
  data: StoryData,
  template: StoryTemplate,
  theme: StoryTheme,
  position: StoryPosition,
  chart: HTMLImageElement | null,
) => {
  const draft = document.createElement("canvas");
  draft.width = WIDTH;
  draft.height = MAX_CONTENT;
  const pen = createPen(draft.getContext("2d")!, theme);
  drawBrand(pen, data);
  const height = Math.ceil(
    template.type === "result"
      ? drawResult(pen, data)
      : template.type === "curve"
        ? drawCurve(pen, data, chart)
        : template.type === "player"
          ? drawPlayer(pen, data, data.players[template.index]!)
          : drawAwards(pen, data),
  );

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const top = {
    top: SAFE_TOP,
    middle: (HEIGHT - height) / 2,
    bottom: HEIGHT - SAFE_BOTTOM - height,
  }[position];
  canvas.getContext("2d")!.drawImage(draft, 0, Math.round(top));
  return canvas;
};

// ─── Eigenes Foto ───
// Ausschnitt, der das Story-Format fuellt (mittig, wie background-size: cover)
export const getCoverCrop = (width: number, height: number) => {
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  const [cropWidth, cropHeight] = [WIDTH / scale, HEIGHT / scale];
  return {
    x: (width - cropWidth) / 2,
    y: (height - cropHeight) / 2,
    width: cropWidth,
    height: cropHeight,
  };
};
const drawPhoto = (
  context: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  width: number,
  height: number,
) => {
  const crop = getCoverCrop(photo.naturalWidth, photo.naturalHeight);
  context.drawImage(
    photo,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    width,
    height,
  );
};

// Statistik fest auf dem Foto
export const withPhoto = (
  story: HTMLCanvasElement,
  photo: HTMLImageElement,
) => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;
  drawPhoto(context, photo, WIDTH, HEIGHT);
  context.drawImage(story, 0, 0);
  return canvas;
};

// ─── Becherverlauf als Bild ───
const CHART_SCALE = 2.5;
const CHART_MARGIN = 4; // Punkte am Rand ragen etwas ueber das Diagramm hinaus
const STYLES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-variant-numeric",
];

// Ein Bild kennt die Stylesheets der Seite nicht: Was gerade gilt, muss an jedes Element
export const renderChartImage = async (svg: SVGSVGElement) => {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const originals = svg.querySelectorAll<SVGElement>("*");
  copy.querySelectorAll<SVGElement>("*").forEach((element, index) => {
    const computed = getComputedStyle(originals[index]!);
    for (const name of STYLES)
      element.style.setProperty(name, computed.getPropertyValue(name));
  });
  const { width, height } = svg.viewBox.baseVal;
  copy.setAttribute(
    "viewBox",
    `${-CHART_MARGIN} 0 ${width + CHART_MARGIN * 2} ${height}`,
  );
  copy.setAttribute("width", String((width + CHART_MARGIN * 2) * CHART_SCALE));
  copy.setAttribute("height", String(height * CHART_SCALE));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return image;
};
