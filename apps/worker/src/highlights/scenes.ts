import {
  applyAction,
  createInitialState,
  getCelebrations,
  getHighlightMoments,
  getKnechtConfig,
  type Game,
  type HighlightMoment,
  type KnechtCelebrationKind,
  type KnechtState,
  type LiveState,
} from "@bipo/shared";

// Welche Szenen ins Video kommen, aus welchen Stuecken sie bestehen und was wann darueber liegt. Ohne Dateien und ffmpeg.
// Zeiten sind Serverzeit in Millisekunden, innerhalb einer Szene Sekunden ab ihrem Beginn

const MAX_MS = 120_000;
const MERGE_MS = 1500; // so nahe Szenen gehen ineinander ueber
// Weniger ist kein Highlight-Video
const MIN_CLIPS = 3;
// Mindestens das muss von einem Wurf zu sehen sein
const MIN_BEFORE_MS = 3000;
const MIN_AFTER_MS = 1000;

export type Piece = {
  id: string;
  cameraId: string;
  leftSide: number;
  start: number;
  end: number;
};
export type Part = { piece: Piece; from: number; to: number };

// Setzt einen Zeitraum aus Stuecken einer Kamera zusammen, moeglichst wenigen. Fehlt vorne oder hinten etwas, wird er kuerzer
const coverWith = (pieces: Piece[], from: number, to: number): Part[] => {
  const parts: Part[] = [];
  let position = from;
  while (position < to) {
    const next = pieces
      .filter(({ start, end }) => start <= position && end > position)
      .reduce<Piece | undefined>(
        (best, piece) => (!best || piece.end > best.end ? piece : best),
        undefined,
      );
    if (next) {
      const end = Math.min(to, next.end);
      parts.push({ piece: next, from: position, to: end });
      position = end;
      continue;
    }
    if (parts.length) break;
    const starts = pieces
      .map(({ start }) => start)
      .filter((start) => start > position && start < to);
    if (!starts.length) break;
    position = Math.min(...starts);
  }
  return parts;
};
const getLength = (parts: Part[]) =>
  parts.reduce((sum, { from, to }) => sum + to - from, 0);
export const cover = (pieces: Piece[], from: number, to: number) =>
  [...new Set(pieces.map(({ cameraId }) => cameraId))]
    .map((cameraId) =>
      coverWith(
        pieces.filter((piece) => piece.cameraId === cameraId),
        from,
        to,
      ),
    )
    .reduce<Part[]>(
      (best, parts) => (getLength(parts) > getLength(best) ? parts : best),
      [],
    );

type Range = { from: number; to: number };
const merge = (ranges: Range[]) => {
  const merged: Range[] = [];
  for (const { from, to } of [...ranges].sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && from <= last.to + MERGE_MS) last.to = Math.max(last.to, to);
    else merged.push({ from, to });
  }
  return merged;
};
const isShown = (parts: Part[], { time }: HighlightMoment) =>
  !!parts.length &&
  parts[0]!.from <= time - MIN_BEFORE_MS &&
  parts.at(-1)!.to >= time + MIN_AFTER_MS;

// Die wichtigsten zuerst, bis das Video voll ist
export const pickClips = (
  moments: HighlightMoment[],
  pieces: Piece[],
): Part[][] => {
  let ranges: Range[] = [];
  const available = moments
    .filter((moment) => isShown(cover(pieces, moment.from, moment.to), moment))
    .sort((a, b) => b.score - a.score || a.time - b.time);
  for (const { from, to } of available) {
    const next = merge([...ranges, { from, to }]);
    if (next.reduce((sum, range) => sum + range.to - range.from, 0) <= MAX_MS)
      ranges = next;
  }
  const clips = ranges
    .map(({ from, to }) => cover(pieces, from, to))
    .filter((parts) => parts.length);
  return clips.length < MIN_CLIPS ? [] : clips;
};

export type Animation = {
  name: string; // Datei in assets/animations
  from: number;
  to: number;
  player: string;
};
export type Sound = "miss" | "airball" | "fanfare";
export type Clip = {
  parts: Part[];
  seconds: number;
  leftSide: number;
  panels: { state: KnechtState; from: number; to: number }[];
  animations: Animation[];
  sounds: { name: Sound; at: number }[];
};

// Fehlwuerfe hoert man nur. Der Ton beim Treffer nervt, deshalb gibt es ihn hier nicht
const SILENT_KINDS: KnechtCelebrationKind[] = ["miss", "airball"];
const FANFARES = ["bomb", "on-fire", "overtime", "nachwurf", "win"];
const SECONDS = 2.2;
const HIT_SECONDS = 1.4;
// So lange vor dem naechsten Eintrag ist das Bild wieder frei
const CLEAR_BEFORE = 1.3;

export const getAnimationName = (
  kind: KnechtCelebrationKind,
  formation?: { effect: string; name: string },
) =>
  formation
    ? `formation-${formation.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
    : kind;

export const planVideo = (
  { sides }: Pick<Game, "sides">,
  { startSide, rules, actions }: LiveState,
  pieces: Piece[],
): Clip[] => {
  const config = getKnechtConfig(sides, startSide, rules);
  const states = [createInitialState(config)];
  for (const action of actions) {
    try {
      states.push(applyAction(states.at(-1)!, action));
    } catch {
      break;
    }
  }
  const played = actions.slice(0, states.length - 1);
  return pickClips(getHighlightMoments(config, played), pieces).map((parts) => {
    const start = parts[0]!.from;
    const seconds = getLength(parts) / 1000;
    const events = played
      .map((action, index) => ({
        action,
        index,
        at: (action.time - start) / 1000,
      }))
      .filter(({ at }) => at < seconds);
    const shown = events.filter(({ at }) => at >= 0);

    const panels: Clip["panels"] = [];
    const first = events.length - shown.length;
    [
      { index: first, at: 0 },
      ...shown.map(({ index, at }) => ({ index: index + 1, at })),
    ].forEach(({ index, at }) => {
      if (panels.length) panels.at(-1)!.to = at;
      panels.push({ state: states[index]!, from: at, to: seconds });
    });

    const animations: Animation[] = [];
    const sounds: Clip["sounds"] = [];
    shown.forEach(({ action, index, at }, order) => {
      const before = states[index]!;
      const after = states[index + 1]!;
      const team = before.activeTeamIndex;
      const { throwKinds, formations, matchFormation, followUps } =
        getCelebrations(before, after, action, played[index - 1]);
      // Wie im Knecht: der Werfer, beim Trickshot der Faenger
      const position =
        action.type === "trickshot"
          ? action.catcher
          : "player" in action
            ? action.player
            : null;
      const player =
        position === null
          ? ""
          : (sides["team" in action ? action.team : team].players[position]
              ?.player?.name ?? "");
      const list = [
        ...throwKinds
          .filter((kind) => !SILENT_KINDS.includes(kind))
          .map((kind) => ({
            name: getAnimationName(kind),
            player,
          })),
        ...formations.map(({ formation }) => ({
          name: getAnimationName("formation", formation),
          player: "",
        })),
        ...(matchFormation ? [{ name: matchFormation, player: "" }] : []),
        ...followUps.map((kind) => ({
          name: getAnimationName(kind),
          player,
        })),
      ];
      const next = shown[order + 1]?.at;
      const end =
        next === undefined
          ? seconds
          : Math.min(seconds, Math.max(next - CLEAR_BEFORE, at + HIT_SECONDS));
      let from = at;
      for (const entry of list) {
        if (from + 1 > end) break;
        const to = Math.min(
          end,
          from + (entry.name === "hit" ? HIT_SECONDS : SECONDS),
        );
        animations.push({ ...entry, from, to });
        from = to;
      }

      if (after.banner && FANFARES.includes(after.banner))
        sounds.push({ name: "fanfare", at });
      else if (action.type === "throw" && action.outcome !== "hit")
        sounds.push({ name: action.outcome, at });
    });
    return {
      parts,
      seconds,
      leftSide: parts[0]!.piece.leftSide,
      panels: panels.filter(({ from, to }) => to > from),
      animations,
      sounds,
    };
  });
};
