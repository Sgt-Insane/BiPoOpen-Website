import {
  CUP_COUNT,
  getAccuracy,
  getAwards,
  getCupHistory,
  getMediaUrl,
  getThrowStats,
  type GameAward,
  type GameDetail,
  type GameEvent,
  type Pair,
} from "@bipo/shared";
import { getCupMoments } from "./cupChart";
import { formatDelta } from "./format";
import {
  formatGameClock,
  getSideColor,
  isHit,
  type ThrowGame,
} from "./gameThrows";
import type { KnechtIconName } from "./knechtIcons";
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
  bombs: number;
  award: GameAward | null;
  eloDelta: number | null;
  imageId: string | null;
  cups: number[]; // Treffer je Becher aus Sicht des Werfers
};
export type StoryData = {
  sides: Pair<{ name: string; color: string; score: string }>;
  result: string;
  winner: 0 | 1 | null;
  date: string;
  highlights: string[]; // das Besondere am Spiel
  players: StoryPlayer[];
};

// Nur der Becher, in den der Ball wirklich fiel, nicht die, die bei Bombe und Bouncer dazukommen
export const getHitCups = (
  events: GameEvent[],
  side: 0 | 1,
  position: number,
) => {
  const cups = Array<number>(CUP_COUNT).fill(0);
  const falls = (getCupHistory(events)?.racks[side ? 0 : 1] ?? []).flatMap(
    (phase) => [...phase.falls],
  );
  for (const event of events) {
    if (event.side !== side || event.position !== position || !isHit(event))
      continue;
    const { data } = event;
    // Der Knecht stellt den letzten Becher an die Spitze, im Verlauf steht seine alte Stelle
    const cup =
      (event.type === "lastCup"
        ? falls.find(([, fall]) => fall.event === event)?.[0]
        : undefined) ??
      ("cupIndex1" in data
        ? data.cupIndex1
        : "cupIndex" in data
          ? data.cupIndex
          : undefined);
    if (cup !== undefined) cups[cup]!++;
  }
  return cups;
};

const MAX_HIGHLIGHTS = 3;
const getHighlights = (events: GameEvent[], players: StoryPlayer[]) => {
  const moments = getCupMoments(events);
  const count = (icon: KnechtIconName) =>
    moments
      .filter((moment) => moment.icon === icon)
      .reduce((sum, moment) => sum + moment.count, 0);
  const bombs = players.reduce((sum, player) => sum + player.bombs, 0);
  const trickshots = count("trickshot");
  const formations = [
    ...new Set(
      moments
        .filter(({ icon }) =>
          ["formation", "mirrorMatch", "symmetryMatch"].includes(icon),
        )
        .map(({ title }) => title),
    ),
  ];
  const streak = players.reduce<StoryPlayer | null>(
    (best, player) =>
      player.bestStreak > (best?.bestStreak ?? 2) ? player : best,
    null,
  );
  return [
    count("deathcup") && "💀  Deathcup",
    bombs && `💣  ${bombs === 1 ? "Eine Bombe" : `${bombs} Bomben`}`,
    trickshots &&
      `🎪  ${trickshots === 1 ? "Trickshot" : `${trickshots} Trickshots`}`,
    count("overtime") && "⏱️  Verlängerung",
    formations.length && `✨  ${formations.slice(0, 2).join(" · ")}`,
    streak && `🔥  ${streak.name}: ${streak.bestStreak} in Folge`,
  ]
    .filter((line) => typeof line === "string")
    .slice(0, MAX_HIGHLIGHTS);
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
      cups: getHitCups(game.events, side as 0 | 1, position),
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
  const players = entries.map(
    (
      { side, player, hits, throws, points, bestStreak, bombs, cups },
      index,
    ): StoryPlayer => ({
      side,
      hits,
      throws,
      bestStreak,
      bombs,
      cups,
      name: player?.name ?? UNKNOWN_PLAYER,
      imageId: player?.imageId ?? null,
      accuracy: getAccuracy({ hits, throws }),
      points: formatPoints(points),
      award: awards[index] ?? null,
      eloDelta:
        elo?.[side].find(({ playerId }) => playerId === player?.id)?.delta ??
        null,
    }),
  );
  return {
    players,
    highlights: getHighlights(game.events, players),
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
    panel: "rgba(12, 18, 32, .58)",
  },
  dark: {
    text: "#0C1E47",
    muted: "rgba(12, 30, 71, .72)",
    grid: "rgba(12, 30, 71, .35)",
    note: "rgba(255, 255, 255, .75)",
    noteTint: ".18",
    shadow: "transparent",
    panel: "rgba(255, 255, 255, .74)",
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
  const { text, muted, grid, shadow } = THEMES[theme];
  context.shadowColor = shadow;
  context.shadowBlur = 18;
  context.shadowOffsetY = 4;
  // Kleiner, bis der Text in die Breite passt
  const fit = (value: string, size: number, weight: number, width: number) => {
    context.font = `${weight} ${size}px ${FONT}`;
    const needed = context.measureText(value).width;
    return needed > width ? Math.floor((size * width) / needed) : size;
  };
  return {
    color: text,
    muted,
    grid,
    context,
    fit,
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
      context.font = `${weight} ${fit(value, size, weight, maxWidth)}px ${FONT}`;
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

const drawResult = (
  pen: Pen,
  { sides, winner, result, highlights }: StoryData,
) => {
  const getColor = (side: number) =>
    winner === null || winner === side ? pen.color : pen.muted;
  // Der Doppelpunkt bleibt in der Mitte, beide Zahlen sind gleich gross
  const half = INNER / 2 - 45;
  const size = Math.min(
    ...sides.map(({ score }) => pen.fit(score, 330, 900, half)),
  );
  pen.write(":", CENTER, 370, {
    size: 200,
    weight: 900,
    color: pen.muted,
    align: "center",
  });
  const column = INNER / 2 - 20;
  const names = sides.map(({ name }) => name.split(" & "));
  sides.forEach(({ score, color }, side) => {
    pen.write(score, CENTER + (side ? 45 : -45), 400, {
      size,
      weight: 900,
      color: getColor(side),
      align: side ? "left" : "right",
    });
    const x = side ? CENTER + 20 : PADDING;
    pen.bar(x, 460, column, 14, color);
    const nameSize = Math.min(
      ...names[side]!.map((name) => pen.fit(name, 58, 800, column)),
    );
    names[side]!.forEach((name, line) =>
      pen.write(name, x + column / 2, 540 + line * 66, {
        size: nameSize,
        color: getColor(side),
        align: "center",
      }),
    );
  });
  let y = 554 + Math.max(...names.map(({ length }) => length)) * 66;
  pen.write(result, CENTER, y, {
    size: 40,
    weight: 700,
    color: pen.muted,
    align: "center",
    maxWidth: INNER,
  });
  y += 40;
  for (const line of highlights)
    pen.write(line, CENTER, (y += 74), {
      size: 52,
      align: "center",
      maxWidth: INNER,
    });
  return y + 30;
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

// Profilbild rund, der Rand in der Teamfarbe
const PORTRAIT_SIZE = 280;
const drawPortrait = (
  { context }: Pen,
  portrait: HTMLImageElement,
  color: string,
  top: number,
) => {
  const radius = PORTRAIT_SIZE / 2;
  const y = top + radius + 12;
  const addCircle = (size: number) => {
    context.beginPath();
    context.arc(CENTER, y, size, 0, Math.PI * 2);
  };
  addCircle(radius + 12);
  context.fillStyle = color;
  context.fill();
  context.save();
  addCircle(radius);
  context.clip();
  const { naturalWidth, naturalHeight } = portrait;
  const side = Math.min(naturalWidth, naturalHeight);
  context.drawImage(
    portrait,
    (naturalWidth - side) / 2,
    (naturalHeight - side) / 2,
    side,
    side,
    CENTER - radius,
    y - radius,
    PORTRAIT_SIZE,
    PORTRAIT_SIZE,
  );
  context.restore();
};

const TILE_GAP = 24;
const drawPlayer = (
  pen: Pen,
  { sides, winner }: StoryData,
  player: StoryPlayer,
  portrait?: HTMLImageElement | null,
) => {
  const {
    side,
    name,
    accuracy,
    hits,
    throws,
    points,
    bestStreak,
    bombs,
    eloDelta,
    award,
  } = player;
  const opponent = sides[side ? 0 : 1];
  const { color, score } = sides[side];
  if (portrait) drawPortrait(pen, portrait, color, 110);
  let y = portrait ? 520 : 200;
  pen.write(name, CENTER, y, {
    size: 104,
    weight: 900,
    align: "center",
    maxWidth: INNER,
  });
  pen.write(
    `${winner === null ? "Unentschieden" : winner === side ? "Sieg" : "Niederlage"} ${score} : ${opponent.score} gegen ${opponent.name}`,
    CENTER,
    (y += 62),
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
    ...(bombs ? [[String(bombs), bombs === 1 ? "Bombe" : "Bomben"]] : []),
    ...(eloDelta === null ? [] : [[formatDelta(eloDelta), "Elo"]]),
  ] as [string, string][];
  // Vier Kacheln als 2 x 2, damit keine allein steht
  const perRow = tiles.length === 4 ? 2 : 3;
  const width = (INNER - TILE_GAP * (perRow - 1)) / perRow;
  y += 58;
  tiles.forEach(([value, label], index) => {
    const row = Math.floor(index / perRow);
    // Eine unvollstaendige Reihe steht in der Mitte
    const inRow = Math.min(perRow, tiles.length - row * perRow);
    const center =
      CENTER + ((index % perRow) - (inRow - 1) / 2) * (width + TILE_GAP);
    const top = y + row * 220;
    pen.bar(center - width / 2, top, width, 12, color);
    pen.write(value, center, top + 116, {
      size: 92,
      weight: 900,
      align: "center",
      maxWidth: width,
    });
    pen.write(label, center, top + 168, {
      size: 34,
      weight: 700,
      color: pen.muted,
      align: "center",
      maxWidth: width,
    });
  });
  y += Math.ceil(tiles.length / perRow) * 220;
  if (!award) return y;
  pen.write(`${award.icon}  ${award.title}`, CENTER, y + 50, {
    size: 56,
    weight: 900,
    align: "center",
    maxWidth: INNER,
  });
  pen.write(award.detail, CENTER, y + 106, {
    size: 34,
    weight: 700,
    color: pen.muted,
    align: "center",
    maxWidth: INNER,
  });
  return y + 140;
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

// Je Spieler ein Becherdreieck aus Sicht des Werfers (Becher 1 vorne), die Zahl zaehlt die Treffer in diesen Becher
const CUP_ROWS = [[6, 7, 8, 9], [3, 4, 5], [1, 2], [0]];
const drawCups = (pen: Pen, { players, sides }: StoryData) => {
  const { context } = pen;
  pen.write("Trefferbild", CENTER, 170, {
    size: 76,
    weight: 900,
    align: "center",
  });
  const columns = players.length > 4 ? 3 : 2;
  const cell = INNER / columns;
  const step = (cell - 40) / 4;
  const radius = step * 0.44;
  const rowHeight = step * 0.87;
  const cellHeight = 150 + rowHeight * 3 + radius * 2;
  const rows = Math.ceil(players.length / columns);
  const most = Math.max(1, ...players.flatMap(({ cups }) => cups));
  players.forEach(({ name, side, cups }, index) => {
    const row = Math.floor(index / columns);
    // Eine unvollstaendige Reihe steht in der Mitte
    const inRow = Math.min(columns, players.length - row * columns);
    const center = CENTER + ((index % columns) - (inRow - 1) / 2) * cell;
    const top = 230 + row * cellHeight;
    pen.write(name, center, top + 40, {
      size: 46,
      align: "center",
      maxWidth: cell - 40,
    });
    CUP_ROWS.forEach((line, lineIndex) =>
      line.forEach((cup, position) => {
        const x = center + (position - (line.length - 1) / 2) * step;
        const y = top + 90 + radius + lineIndex * rowHeight;
        const hits = cups[cup]!;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        if (hits) {
          context.save();
          context.globalAlpha = 0.55 + (0.45 * hits) / most;
          context.fillStyle = sides[side].color;
          context.fill();
          context.restore();
        }
        context.strokeStyle = hits ? pen.color : pen.grid;
        context.lineWidth = hits ? 5 : 3;
        context.stroke();
        // Auf der Teamfarbe immer weiss
        if (hits)
          pen.write(String(hits), x, y + radius * 0.38, {
            size: Math.round(radius * 1.05),
            weight: 900,
            color: THEMES.light.text,
            align: "center",
          });
      }),
    );
  });
  return 230 + rows * cellHeight;
};

export type StoryTemplate =
  | { type: "result" | "curve" | "cups" | "awards" }
  | { type: "player"; index: number; portrait?: HTMLImageElement | null };

type StoryLook = {
  theme: StoryTheme;
  position: StoryPosition;
  hasPanel: boolean; // halbdurchsichtige Flaeche hinter der Schrift, fuer unruhige Fotos
};
const PANEL_MARGIN = 30;
const PANEL_BOTTOM = 20;

// Erst auf einen Entwurf, weil sich die Hoehe erst beim Zeichnen ergibt, dann an die gewaehlte Stelle
export const drawStory = (
  data: StoryData,
  template: StoryTemplate,
  { theme, position, hasPanel }: StoryLook,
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
          ? drawPlayer(
              pen,
              data,
              data.players[template.index]!,
              template.portrait,
            )
          : template.type === "cups"
            ? drawCups(pen, data)
            : drawAwards(pen, data),
  );

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const top = Math.round(
    {
      top: SAFE_TOP,
      middle: (HEIGHT - height) / 2,
      bottom: HEIGHT - SAFE_BOTTOM - height,
    }[position],
  );
  const context = canvas.getContext("2d")!;
  if (hasPanel) {
    context.fillStyle = THEMES[theme].panel;
    context.beginPath();
    context.roundRect(
      PANEL_MARGIN,
      top,
      WIDTH - PANEL_MARGIN * 2,
      height + PANEL_BOTTOM,
      48,
    );
    context.fill();
  }
  context.drawImage(draft, 0, top);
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

// ─── Schriftfarbe passend zum Foto ───
// Helligkeit (0 bis 255) von Bildpunkten aus getImageData
export const getBrightness = (rgba: ArrayLike<number>) => {
  let sum = 0;
  for (let index = 0; index < rgba.length; index += 4)
    sum +=
      0.299 * rgba[index]! +
      0.587 * rgba[index + 1]! +
      0.114 * rgba[index + 2]!;
  return rgba.length ? sum / (rgba.length / 4) : 0;
};
// Weiss mit Schatten bleibt bis zu mittlerer Helligkeit gut lesbar
export const getThemeForBrightness = (brightness: number): StoryTheme =>
  brightness > 160 ? "dark" : "light";

// Wo die Schrift liegt, als Anteil der Hoehe
const TEXT_AREAS: Record<StoryPosition, [number, number]> = {
  top: [0.13, 0.5],
  middle: [0.3, 0.7],
  bottom: [0.42, 0.82],
};
export const getThemeForPhoto = (
  photo: HTMLImageElement,
  position: StoryPosition,
) => {
  const [width, height] = [27, 48];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  drawPhoto(context, photo, width, height);
  const [from, to] = TEXT_AREAS[position].map((share) =>
    Math.round(share * height),
  ) as [number, number];
  return getThemeForBrightness(
    getBrightness(context.getImageData(0, from, width, to - from).data),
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

// Ohne Bild oder ohne Netz bleibt das Story-Bild ohne Portraet
const PORTRAIT_TIMEOUT_MS = 4000;
export const loadPortrait = async (imageId: string | null) => {
  if (!imageId) return null;
  const image = new Image();
  image.src = getMediaUrl(imageId);
  return Promise.race([
    image.decode().then(
      () => image,
      () => null,
    ),
    new Promise<null>((resolve) =>
      setTimeout(resolve, PORTRAIT_TIMEOUT_MS, null),
    ),
  ]);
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
