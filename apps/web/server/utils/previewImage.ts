// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- die Datei hat keinen Inhalt zum Importieren
/// <reference path="../wasm.d.ts" />
import { deflateSync, crc32 } from "node:zlib";
import { getGameType, getMediaUrl, type GameDetail } from "@bipo/shared";
import decodeWebp, { init as initWebp } from "@jsquash/webp/decode.js";
import webpWasm from "@jsquash/webp/codec/dec/webp_dec.wasm?module";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?module";
import satori, { type Font } from "satori";

// Zeichnet ein Vorschaubild: satori legt aus, resvg macht ein PNG daraus. Beides laeuft ohne Zusatzprogramme im Container

const WIDTH = 1200;
const HEIGHT = 630;
const PADDING = 64;
const CONTENT_WIDTH = WIDTH - 2 * PADDING;
const GAP = 48;
const VISUAL_SIZE = 340;
const RANKING_WIDTH = 480;
const RED = "#EA5160";
const IMAGE_TIMEOUT_MS = 2500;

// ─── Bausteine ───
type Style = Record<string, string | number>;
type Node = { type: string; props: Record<string, unknown> };
const box = (
  style: Style,
  ...children: (Node | string | null | undefined | false)[]
): Node => ({
  type: "div",
  props: {
    style: { display: "flex", ...style },
    children: children.filter((child) => child || child === ""),
  },
});
const image = (src: string, size: number, style: Style = {}): Node => ({
  type: "img",
  props: { src, width: size, height: size, style },
});
const toDataUrl = (type: string, bytes: Uint8Array | string) =>
  `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

const getIconUrl = (name: PreviewIcon) => {
  const shapes: readonly (typeof PREVIEW_ICONS)[PreviewIcon][number][] =
    PREVIEW_ICONS[name];
  const paths = shapes.map((shape) => {
    const fill =
      "fill" in shape && shape.fill
        ? 'fill="#fff" stroke="none"'
        : "soft" in shape && shape.soft
          ? 'fill="#fff" fill-opacity=".22"'
          : "";
    return "d" in shape
      ? `<path d="${shape.d}" ${fill}/>`
      : `<circle cx="${shape.cx}" cy="${shape.cy}" r="${shape.r}" ${fill}/>`;
  });
  return toDataUrl(
    "image/svg+xml",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="480" height="480" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${paths.join("")}</svg>`,
  );
};

// ─── Bilder von Spielern und Teams ───
// resvg kann kein WebP: auspacken und als PNG weitergeben
const toPng = ({
  data,
  width,
  height,
}: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}) => {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++)
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(
      rows,
      y * (width * 4 + 1) + 1,
    );
  const chunk = (type: string, body: Buffer) => {
    const content = Buffer.concat([Buffer.from(type), body]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(body.length, 0);
    frame.writeUInt32BE(crc32(content), 4);
    return Buffer.concat([frame.subarray(0, 4), content, frame.subarray(4)]);
  };
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 6, 0, 0, 0]); // 8 Bit, RGBA
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

// Fehlt ein Bild, kommen Initialen. Es darf die Vorschau nie aufhalten
const loadImage = async (id: string) => {
  try {
    const response = await fetch(useRuntimeConfig().apiUrl + getMediaUrl(id), {
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "";
    const bytes = await response.arrayBuffer();
    return type.includes("webp")
      ? toDataUrl("image/png", toPng(await decodeWebp(bytes)))
      : toDataUrl(type, new Uint8Array(bytes));
  } catch {
    return null;
  }
};

const getInitials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return `${words[0]?.[0] ?? "?"}${words.length > 1 ? words.at(-1)![0] : ""}`.toUpperCase();
};
type LoadedFace = PreviewFace & { src: string | null };
const loadFace = async (face: PreviewFace): Promise<LoadedFace> => ({
  ...face,
  src: face.imageId ? await loadImage(face.imageId) : null,
});

// Spieler rund mit Ring, Logos von Teams vollstaendig auf weissem Grund
const drawFace = ({ name, src, isTeam }: LoadedFace, size: number) => {
  const border = Math.max(3, Math.round(size / 28));
  const frame = {
    width: size,
    height: size,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: isTeam ? Math.round(size * 0.2) : size,
    backgroundColor: "#fff",
  };
  if (!src)
    return box(
      {
        ...frame,
        color: RED,
        fontSize: Math.round(size * 0.38),
        fontWeight: 900,
      },
      getInitials(name),
    );
  if (isTeam)
    return box(
      frame,
      image(src, Math.round(size * 0.84), { objectFit: "contain" }),
    );
  return box(
    frame,
    image(src, size - border * 2, { objectFit: "cover", borderRadius: size }),
  );
};

// ─── Aufbau ───
// Satori zeichnet Emoji nicht, sie wuerden als leere Kaestchen erscheinen
const clean = (text: string) =>
  text
    .replace(
      /\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[\u{1F3FB}-\u{1F3FF}]/gu,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
const getTitleSize = (title: string, width: number) => {
  const longestWord = Math.max(...title.split(" ").map((word) => word.length));
  const size =
    title.length <= 14
      ? 92
      : title.length <= 26
        ? 78
        : title.length <= 44
          ? 62
          : 50;
  return Math.min(size, Math.floor(width / (longestWord * 0.6)));
};

const drawVersus = (versus: LoadedFace[], text: string) =>
  box(
    {
      width: CONTENT_WIDTH,
      flex: 1,
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 34,
    },
    box(
      {
        width: CONTENT_WIDTH,
        alignItems: "flex-start",
        justifyContent: "center",
      },
      ...versus.flatMap((face, index) => [
        index > 0 &&
          box(
            {
              width: 130,
              height: 220,
              alignItems: "center",
              justifyContent: "center",
              fontSize: 64,
              fontWeight: 900,
              opacity: 0.8,
            },
            "vs.",
          ),
        box(
          {
            width: 440,
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
          },
          drawFace(face, 220),
          box(
            {
              fontSize: face.name.length > 18 ? 40 : 48,
              fontWeight: 900,
              lineHeight: 1.1,
              textAlign: "center",
              justifyContent: "center",
            },
            clean(face.name),
          ),
        ),
      ]),
    ),
    box(
      { fontSize: 32, fontWeight: 700, opacity: 0.9, textAlign: "center" },
      text,
    ),
  );

const drawRanking = (faces: (LoadedFace & { note?: string })[]) =>
  box(
    { width: RANKING_WIDTH, flexShrink: 0, flexDirection: "column", gap: 16 },
    ...faces.map((face, index) =>
      box(
        {
          alignItems: "center",
          gap: 18,
          padding: "16px 20px",
          borderRadius: 26,
          backgroundColor: index
            ? "rgba(255,255,255,.14)"
            : "rgba(255,255,255,.26)",
        },
        box({ width: 32, fontSize: 38, fontWeight: 900 }, String(index + 1)),
        drawFace(face, 84),
        box(
          { width: RANKING_WIDTH - 192, flexDirection: "column" },
          box(
            {
              fontSize: face.name.length > 18 ? 27 : 32,
              fontWeight: 900,
              lineHeight: 1.1,
            },
            clean(face.name),
          ),
          face.note &&
            box(
              { marginTop: 4, fontSize: 24, fontWeight: 700, opacity: 0.85 },
              face.note,
            ),
        ),
      ),
    ),
  );

const drawIcon = (icon: PreviewIcon) =>
  box(
    {
      width: VISUAL_SIZE,
      height: VISUAL_SIZE,
      flexShrink: 0,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 80,
      backgroundColor: "rgba(255,255,255,.14)",
    },
    image(getIconUrl(icon), 240),
  );

const drawContent = async (preview: Preview, logo: string) => {
  const text = clean(preview.text);
  if (preview.versus)
    return drawVersus(await Promise.all(preview.versus.map(loadFace)), text);
  const { face, ranking, icon, kicker, stats } = preview;
  const title = clean(preview.title);
  const textWidth =
    CONTENT_WIDTH - GAP - (ranking?.length ? RANKING_WIDTH : VISUAL_SIZE);
  const visual = ranking?.length
    ? drawRanking(
        await Promise.all(
          ranking
            .slice(0, 3)
            .map(async (entry) => ({ ...entry, ...(await loadFace(entry)) })),
        ),
      )
    : face
      ? drawFace(await loadFace(face), VISUAL_SIZE)
      : icon
        ? drawIcon(icon)
        : box(
            {
              width: VISUAL_SIZE,
              height: VISUAL_SIZE,
              flexShrink: 0,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 80,
              backgroundColor: "#fff",
            },
            image(logo, 270),
          );
  return box(
    { width: CONTENT_WIDTH, flex: 1, alignItems: "center", gap: GAP },
    box(
      { width: textWidth, flexDirection: "column" },
      kicker &&
        box(
          { marginBottom: 14, fontSize: 30, fontWeight: 700, opacity: 0.85 },
          clean(kicker),
        ),
      box(
        {
          fontSize: getTitleSize(title, textWidth),
          fontWeight: 900,
          lineHeight: 1.05,
        },
        title,
      ),
      stats?.length
        ? box(
            { marginTop: 34, gap: 16 },
            ...stats.map(({ value, label }) =>
              box(
                {
                  flexDirection: "column",
                  padding: "16px 24px",
                  borderRadius: 24,
                  backgroundColor: "rgba(255,255,255,.16)",
                },
                box({ fontSize: 44, fontWeight: 900, lineHeight: 1.1 }, value),
                box({ fontSize: 24, fontWeight: 700, opacity: 0.85 }, label),
              ),
            ),
          )
        : box(
            {
              marginTop: 24,
              fontSize: text.length > 90 ? 29 : 34,
              fontWeight: 700,
              lineHeight: 1.35,
              opacity: 0.92,
            },
            text,
          ),
    ),
    visual,
  );
};

// ─── Einmal vorbereiten ───
const prepare = async () => {
  // Der WebP-Leser gibt sein Ergebnis als ImageData zurueck, das es in Node nicht gibt
  globalThis.ImageData ??= class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number,
    ) {}
  } as unknown as typeof ImageData;
  await Promise.all([initWasm(resvgWasm), initWebp(webpWasm)]);
  const storage = useStorage("assets:server");
  const read = async (key: string) =>
    Buffer.from((await storage.getItemRaw<Uint8Array>(key))!);
  const fonts = await Promise.all(
    ["latin", "latin-ext"].flatMap((subset) =>
      ([700, 900] as const).map(async (weight): Promise<Font> => ({
        name: `Roboto ${subset}`,
        weight,
        style: "normal",
        data: await read(`fonts:roboto-${subset}-${weight}-normal.woff`),
      })),
    ),
  );
  return { fonts, logo: toDataUrl("image/png", await read("logo.png")) };
};
let prepared: ReturnType<typeof prepare> | undefined;
const getAssets = () => (prepared ??= prepare());
const BACKGROUND = `linear-gradient(135deg, ${RED} 0%, #C2323F 100%)`;
const FONT = "Roboto latin, Roboto latin-ext";
const render = async (
  page: Node,
  width: number,
  height: number,
  fonts: Font[],
) =>
  Buffer.from(
    new Resvg(await satori(page as never, { width, height, fonts }))
      .render()
      .asPng(),
  );

export const drawPreview = async (preview: Preview): Promise<Buffer> => {
  const { fonts, logo } = await getAssets();
  const page = box(
    {
      width: WIDTH,
      height: HEIGHT,
      flexDirection: "column",
      padding: `48px ${PADDING}px 56px`,
      backgroundImage: BACKGROUND,
      color: "#fff",
      fontFamily: FONT,
    },
    box(
      {
        alignItems: "center",
        gap: 16,
        fontSize: 28,
        fontWeight: 900,
        letterSpacing: 1,
      },
      box(
        {
          width: 60,
          height: 60,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 16,
          backgroundColor: "#fff",
        },
        image(logo, 48),
      ),
      "WECK BIPO OPEN",
    ),
    await drawContent(preview, logo),
  );
  return render(page, WIDTH, HEIGHT, fonts);
};

// ─── Ergebniskarte fuer Benachrichtigungen ───
const RESULT = { width: 1024, height: 512, column: 340, face: 170 };
// Farben der Chips aus MatchElement (helles Design)
const CHIP_COLORS = {
  open: { backgroundColor: "#eef0f2", color: "#3b4048" },
  league: { backgroundColor: "#d3f7ff", color: "#1f7f95" },
  cup: { backgroundColor: "#fde6e8", color: "#b42236" },
  tournament: { backgroundColor: "#eaf0f8", color: "#1e3a6b" },
};
const PIN_ICON = toDataUrl(
  "image/svg+xml",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><path d="M12 22s7-6.6 7-12a7 7 0 0 0-14 0c0 5.4 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
);

// Oben Spielart und Ort, darunter Gewinner links, Verlierer abgeblendet. Mit Team das Logo, sonst die Spieler
export const drawResult = async ({
  sides,
  competition,
  stage,
  location,
}: GameDetail): Promise<Buffer> => {
  const { fonts } = await getAssets();
  const [winner, loser] =
    sides[0].score >= sides[1].score ? sides : [sides[1], sides[0]];
  const drawSide = async (
    { team, players }: GameDetail["sides"][number],
    isLoser: boolean,
  ) => {
    const names = players.map(({ player }) => player?.name ?? "Unbekannt");
    const faces = await Promise.all(
      (team?.logoId
        ? [{ name: team.name, imageId: team.logoId, isTeam: true }]
        : players.slice(0, 2).map(({ player }) => ({
            name: player?.name ?? "?",
            imageId: player?.imageId,
          }))
      ).map(loadFace),
    );
    const label = clean(
      team?.name ??
        (names.length > 2
          ? `${names[0]!.split(" ")[0]} & ${names.length - 1} weitere`
          : names.map((name) => name.split(" ")[0]).join(" & ")),
    );
    return box(
      {
        width: RESULT.column,
        flexDirection: "column",
        alignItems: "center",
        gap: 22,
        opacity: isLoser ? 0.6 : 1,
      },
      box(
        { height: RESULT.face },
        ...faces.map((face, index) =>
          box({ marginLeft: index ? -44 : 0 }, drawFace(face, RESULT.face)),
        ),
      ),
      box(
        {
          width: RESULT.column - 20,
          justifyContent: "center",
          fontSize: label.length > 18 ? 32 : 38,
          fontWeight: 900,
          lineHeight: 1.15,
          textAlign: "center",
        },
        label,
      ),
    );
  };
  const format = (score: number) => String(score).replace(".", ",");
  const { type, label: typeLabel } = getGameType({ competition });
  // Runde oder Gruppe. Die Hauptrunde der Liga sagt nichts Neues
  const stageName = stage?.type === "season" ? undefined : stage?.name;
  const place = location && clean(location.name);
  const header = box(
    {
      position: "absolute",
      top: 34,
      left: 0,
      width: RESULT.width,
      alignItems: "center",
      justifyContent: "center",
      gap: 20,
      fontSize: 32,
      fontWeight: 700,
    },
    box(
      { padding: "8px 20px", borderRadius: 14, ...CHIP_COLORS[type] },
      typeLabel,
    ),
    place &&
      box(
        { alignItems: "center", gap: 8 },
        image(PIN_ICON, 34),
        place.length > 32 ? `${place.slice(0, 31).trimEnd()}…` : place,
      ),
  );
  const hasLongScore = [winner, loser].some(
    ({ score }) => format(score).length > 2,
  );
  const page = box(
    {
      width: RESULT.width,
      height: RESULT.height,
      position: "relative",
      paddingTop: 70,
      alignItems: "center",
      justifyContent: "center",
      backgroundImage: BACKGROUND,
      color: "#fff",
      fontFamily: FONT,
    },
    header,
    await drawSide(winner, false),
    box(
      {
        width: RESULT.width - 2 * RESULT.column - 16,
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      },
      box(
        { fontSize: hasLongScore ? 76 : 108, fontWeight: 900, lineHeight: 1 },
        `${format(winner.score)} : ${format(loser.score)}`,
      ),
      stageName &&
        box(
          {
            justifyContent: "center",
            fontSize: 28,
            fontWeight: 700,
            opacity: 0.85,
            textAlign: "center",
          },
          stageName,
        ),
    ),
    await drawSide(loser, winner.score !== loser.score),
  );
  return render(page, RESULT.width, RESULT.height, fonts);
};
