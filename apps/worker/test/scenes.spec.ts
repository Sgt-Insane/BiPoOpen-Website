import { existsSync } from "node:fs";
import {
  createLiveState,
  FORMATIONS,
  type Game,
  type HighlightMoment,
  type KnechtAction,
  type KnechtCelebrationKind,
} from "@bipo/shared";
import { expect, it } from "vitest";
import { CELEBRATION_LOOKS } from "../../../packages/ui/app/utils/knechtCelebrationLooks";
import { getAnimationPath, getAnimations } from "../src/highlights/assets";
import {
  cover,
  getAnimationName,
  pickClips,
  planVideo,
  type Piece,
} from "../src/highlights/scenes";

const createPieces = (count: number, cameraId = "a"): Piece[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `${cameraId}${index}`,
    cameraId,
    leftSide: 1,
    start: index * 10_000,
    end: index * 10_000 + 12_000,
  }));
const moment = (time: number, score: number): HighlightMoment => ({
  index: 0,
  time,
  score,
  from: time - 6000,
  to: time + 3000,
});

it("setzt eine Szene aus moeglichst wenigen Stuecken zusammen", () => {
  const pieces = createPieces(4);
  expect(cover(pieces, 1000, 11_000).map(({ piece }) => piece.id)).toEqual([
    "a0",
  ]);
  expect(
    cover(pieces, 9000, 18_000).map(({ piece, from, to }) => [
      piece.id,
      from,
      to,
    ]),
  ).toEqual([
    ["a0", 9000, 12_000],
    ["a1", 12_000, 18_000],
  ]);
  // Vorne fehlt etwas: spaeter anfangen. Zwei Kameras werden nie gemischt
  expect(cover(pieces, -5000, 5000)[0]!.from).toBe(0);
  expect(
    cover([pieces[0]!, ...createPieces(2, "b").slice(1)], 5000, 20_000).map(
      ({ piece }) => piece.cameraId,
    ),
  ).toEqual(["b"]);
});

it("nimmt die wichtigsten Szenen, hoechstens zwei Minuten", () => {
  const pieces = createPieces(60);
  const moments = Array.from({ length: 50 }, (_, index) =>
    moment(10_000 + index * 11_000, index === 40 ? 100 : 20),
  );
  const clips = pickClips(moments, pieces);
  const seconds = clips
    .flat()
    .reduce((sum, { from, to }) => sum + to - from, 0);
  expect(seconds).toBeLessThanOrEqual(120_000);
  expect(clips.some(([part]) => part!.from === 444_000)).toBe(true);
  // Zu wenig fuer ein Video, und ohne Aufnahme gibt es keine Szene
  expect(pickClips(moments.slice(0, 2), pieces)).toEqual([]);
  expect(pickClips(moments, [])).toEqual([]);
});

it("legt Becherstand, Animationen und Toene passend auf die Szene", () => {
  const act = (
    seconds: number,
    cup?: number,
    extraCups?: number[],
  ): KnechtAction => ({
    type: "throw",
    player: 0,
    ...(cup === undefined
      ? { outcome: "miss" as const }
      : { outcome: "hit" as const, cup, ...(extraCups && { extraCups }) }),
    time: seconds * 1000,
    clock: "server",
  });
  const sides = ["Anna", "Ben"].map((name) => ({
    team: null,
    score: 0,
    players: [{ player: { name }, score: 0 }],
  })) as unknown as Game["sides"];
  const clips = planVideo(
    { sides },
    {
      ...createLiveState(),
      startSide: 0,
      // erster Treffer Anna, Bombe von Ben, spaeter noch eine
      actions: [
        act(20, 0),
        act(24),
        act(50, 3),
        act(54, 3, [4, 5]),
        act(70),
        act(74),
        act(100, 6),
        act(104, 6, [7, 8]),
      ],
    },
    createPieces(20),
  );
  expect(clips).toHaveLength(3);
  const [first, bomb] = clips;
  expect(first!.panels.map(({ from, to }) => [from, to])).toEqual([
    [0, 6],
    [6, 9],
  ]);
  expect(first!.animations).toMatchObject([
    { name: "hit", player: "Anna", from: 6 },
  ]);
  // Der Treffer selbst bleibt stumm
  expect(first!.sounds).toEqual([]);
  expect(bomb!.animations.map(({ name }) => name)).toContain("bomb");
  expect(bomb!.sounds.map(({ name }) => name)).toEqual(["fanfare"]);
});

it("hat zu jeder Animation einen Film", async () => {
  const kinds = (
    Object.keys(CELEBRATION_LOOKS) as KnechtCelebrationKind[]
  ).filter((kind) => !["miss", "airball", "formation"].includes(kind));
  const names = [
    ...kinds.map((kind) => getAnimationName(kind)),
    ...FORMATIONS.map((formation) => getAnimationName("formation", formation)),
  ];
  const animations = await getAnimations();
  // Fehlt einer: pnpm --filter @bipo/worker animations
  for (const name of names) {
    expect(animations, name).toHaveProperty(name);
    expect(existsSync(getAnimationPath(name)), name).toBe(true);
    const { subtitle } = animations[name]!;
    if (subtitle) expect(subtitle.text, name).toContain("{player}");
  }
});
