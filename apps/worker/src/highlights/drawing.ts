import {
  CUP_ROWS,
  getStandingCups,
  type Game,
  type KnechtState,
  type TeamIndex,
} from "@bipo/shared";
import { Resvg } from "@resvg/resvg-wasm";
import satori from "satori";
import { loadDrawing, type AnimationFile } from "./assets";

// Zeichnet, was sich von Spiel zu Spiel unterscheidet: die Leiste mit den Bechern und den Namen unter einer Animation

export const PANEL = { width: 900, height: 140, x: 190, y: 572 };
const PILL_HEIGHT = 28;
const TEAM_WIDTH = 270;
const DEFAULT_COLORS = ["#3f7bf0", "#ee3a48"];
const CUP = 27;
const STEP = 25;

type Style = Record<string, string | number>;
type Node = { type: string; props: Record<string, unknown> };
const box = (style: Style, ...children: (Node | string)[]): Node => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});

const draw = async (node: Node, width: number, height: number) => {
  const fonts = await loadDrawing();
  const image = new Resvg(
    await satori(node as never, { width, height, fonts }),
  ).render();
  try {
    return image.asPng();
  } finally {
    image.free();
  }
};

type Sides = Game["sides"];
const getNames = ({ players }: Sides[number]) =>
  players.map(({ player }) => player?.name ?? "").join(" & ");

// Becher von oben. Links zeigt die Spitze nach rechts, beide Seiten sehen aus wie hinter der Kamera
const drawRack = (
  { racks }: KnechtState,
  team: TeamIndex,
  isLeft: boolean,
  color: string,
) => {
  const rack = racks[team];
  const standing = new Set(getStandingCups(rack));
  const cups = CUP_ROWS.flatMap((row, depth) =>
    row.map((cup, position) => {
      const offset = (position - (row.length - 1) / 2) * CUP;
      return {
        cup,
        x: isLeft ? (3 - depth) * STEP : depth * STEP,
        y: 1.5 * CUP + (isLeft ? -offset : offset),
      };
    }),
  );
  return box(
    { position: "relative", width: 3 * STEP + CUP, height: 4 * CUP },
    ...cups.map(({ cup, x, y }) => {
      const isStanding = standing.has(cup);
      const isPending = rack.pending.includes(cup);
      return box(
        {
          position: "absolute",
          left: x,
          top: y,
          width: CUP - 2,
          height: CUP - 2,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: CUP,
          border: `2px solid ${isStanding || isPending ? color : "#3a3f46"}`,
          background: isStanding ? `${color}a0` : "transparent",
          color: isStanding ? "#ffffff" : isPending ? color : "#565c65",
          fontSize: 11,
          fontWeight: 900,
        },
        String(cup + 1),
      );
    }),
  );
};

export const drawPanel = (
  sides: Sides,
  cupColors: string[],
  state: KnechtState,
  leftSide: number,
) => {
  const colors = DEFAULT_COLORS.map((color, side) => cupColors[side] ?? color);
  const order = (leftSide ? [1, 0] : [0, 1]) as [TeamIndex, TeamIndex];
  const isOver = state.status === "over";
  const active = isOver ? state.winnerTeamIndex : state.activeTeamIndex;
  const drawTeam = (team: TeamIndex, isLeft: boolean) => {
    const side = sides[team];
    const names = getNames(side);
    const title = side.team?.name ?? names;
    const width = TEAM_WIDTH - 36;
    return box(
      {
        flexDirection: "column",
        justifyContent: "center",
        width: TEAM_WIDTH,
        padding: "0 18px",
        [isLeft ? "borderLeft" : "borderRight"]: `5px solid ${colors[team]}`,
        borderRadius: isLeft ? "16px 0 0 16px" : "0 16px 16px 0",
        alignItems: isLeft ? "flex-start" : "flex-end",
        whiteSpace: "nowrap",
      },
      // Lange Namen werden kleiner statt abgeschnitten
      box(
        {
          fontSize: Math.max(
            9,
            Math.min(19, width / (Math.max(1, title.length) * 0.56)),
          ),
          fontWeight: 900,
        },
        title,
      ),
      ...(side.team
        ? [
            box(
              {
                marginTop: 3,
                fontSize: Math.max(
                  8,
                  Math.min(13, width / (Math.max(1, names.length) * 0.54)),
                ),
                color: "#adb2ba",
              },
              names,
            ),
          ]
        : []),
      box(
        {
          alignItems: "baseline",
          marginTop: 4,
          fontSize: 14,
          color: "#c9cdd3",
        },
        box(
          {
            marginRight: 6,
            fontSize: 30,
            fontWeight: 900,
            lineHeight: 1,
            color: "#ffffff",
          },
          String(getStandingCups(state.racks[team]).length),
        ),
        "Becher",
      ),
    );
  };
  const label = isOver
    ? active === null
      ? "Unentschieden"
      : `Sieg für ${sides[active].team?.name ?? getNames(sides[active])}!`
    : state.nachwurfTeamIndex !== null
      ? "Nachwurf"
      : "Am Zug";
  const isLeftActive = active === order[0];
  const arrow = (isLeft: boolean) =>
    box({
      width: 0,
      height: 0,
      [isLeft ? "marginRight" : "marginLeft"]: 7,
      borderTop: "5px solid transparent",
      borderBottom: "5px solid transparent",
      [isLeft ? "borderRight" : "borderLeft"]: "8px solid #ffffff",
    });
  const showsArrow = !isOver && active !== null;
  return draw(
    box(
      {
        position: "relative",
        width: "100%",
        height: "100%",
        paddingTop: PILL_HEIGHT / 2,
        fontFamily: "Roboto, Roboto Ext",
        fontWeight: 700,
        color: "#eceef1",
      },
      box(
        {
          flex: 1,
          justifyContent: "space-between",
          borderRadius: 16,
          background: "rgba(18, 20, 23, 0.9)",
        },
        drawTeam(order[0], true),
        box(
          { flex: 1, alignItems: "center", justifyContent: "space-around" },
          drawRack(state, order[0], true, colors[order[0]]!),
          box({ width: 2, height: 90, background: "#3a3f46" }),
          drawRack(state, order[1], false, colors[order[1]]!),
        ),
        drawTeam(order[1], false),
      ),
      box(
        {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          justifyContent: "center",
        },
        box(
          {
            alignItems: "center",
            height: PILL_HEIGHT,
            padding: "0 16px",
            borderRadius: PILL_HEIGHT,
            background: active === null ? "#565c65" : colors[active]!,
            color: "#ffffff",
            fontSize: 14,
          },
          ...(showsArrow && isLeftActive ? [arrow(true)] : []),
          label,
          ...(showsArrow && !isLeftActive ? [arrow(false)] : []),
        ),
      ),
    ),
    PANEL.width,
    PANEL.height,
  );
};

// So breit wie das Bild, der Name steht mittig
export const drawSubtitle = (
  { text, height, background }: NonNullable<AnimationFile["subtitle"]>,
  player: string,
  width: number,
) =>
  draw(
    box(
      {
        width: "100%",
        height: "100%",
        justifyContent: "center",
        fontFamily: "Roboto, Roboto Ext",
        fontWeight: 700,
      },
      box(
        {
          alignItems: "center",
          padding: "0 16px",
          borderRadius: height,
          background,
          color: "#ffffff",
          fontSize: 16,
        },
        text.replace("{player}", player).replace(/^ · /, ""),
      ),
    ),
    width,
    height,
  );
