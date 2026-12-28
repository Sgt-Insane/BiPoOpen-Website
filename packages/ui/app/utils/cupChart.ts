import {
  getCupHistory,
  getEventHits,
  getEventScore,
  getMediaUrl,
  getTrickshotThrows,
  MATCH_FORMATION_NAMES,
  type GameEvent,
  type Pair,
} from "@bipo/shared";
import { formatScore } from "./format";
import {
  formatGameClock,
  getShortNames,
  isHit,
  type ThrowGame,
} from "./gameThrows";
import type { KnechtIconName } from "./knechtIcons";
import { getSideName } from "./match";

// Becherverlauf als fertig ausgelegte Grafik (Pixel bei gegebener Breite), gezeichnet von MatchCupChart

// ─── Besondere Momente (Fahnen ueber dem Diagramm) ───
// Selten und spannend. Normale Treffer, Fehlwuerfe, Kanten und der Nachwurf gehoeren nicht dazu
export type CupMoment = {
  key: string;
  index: number; // Stelle in den Ereignissen
  isThrow: boolean;
  side: 0 | 1;
  position: number | null;
  scoreSide: 0 | 1; // auf wessen Linie die Fahne zeigt, beim eigenen Becher der Gegner
  icon: KnechtIconName;
  title: string;
  importance: number; // bei Platzmangel werden unwichtige Fahnen zuerst kleiner
  time: number | null;
  count: number; // kurz hintereinander: "Balls Back ×2"
};

// Gleicher Moment desselben Spielers innerhalb dieser Zeit: eine Fahne
const GROUP_WINDOW = 90_000;

export const getCupMoments = (events: GameEvent[]): CupMoment[] => {
  const trickshots = getTrickshotThrows(events);
  const history = getCupHistory(events);
  const formations = new Map(
    history?.formations.map(({ event, formation }) => [event, formation.name]),
  );
  const matchFormations = new Map(
    history?.matchFormations.map(({ event, kind }) => [event, kind]),
  );
  const lastOvertime = events.findLastIndex(({ type }) => type === "overtime");
  // Nur der entscheidende letzte Becher, nicht die vor einer Verlaengerung
  const finalLastCup = events.findLastIndex(
    ({ type, data }, index) =>
      type === "lastCup" && !data.double && index > lastOvertime,
  );

  const moments: CupMoment[] = [];
  for (const [index, event] of events.entries()) {
    const { type, side, position, data, time } = event;
    const { side: scoringSide, cups } = getEventScore(event);
    const scoreSide = cups ? scoringSide : side;
    const add = (
      icon: KnechtIconName,
      title: string,
      importance: number,
      extra: Partial<CupMoment> = {},
    ) => {
      const moment = {
        key: `${index}-${title}`,
        index,
        isThrow: position !== null,
        side,
        position,
        scoreSide,
        icon,
        title,
        importance,
        time: time?.getTime() ?? null,
        count: 1,
        ...extra,
      };
      const twin = moments.findLast(
        (other) =>
          other.title === title &&
          other.side === moment.side &&
          other.position === moment.position,
      );
      const isClose =
        twin &&
        (twin.time !== null && moment.time !== null
          ? moment.time - twin.time <= GROUP_WINDOW
          : index - twin.index <= 2);
      if (isClose) twin.count++;
      else moments.push(moment);
    };
    if (type === "overtime") add("overtime", "Verlängerung", 6);
    if (type === "reRack") add("reRack", "Re-Rack", 3);
    if (type === "deathcup") add("deathcup", "Deathcup", 9);
    if (type === "bomb") add("bomb", "Bombe", 8);
    if (type === "hit" && trickshots.has(event))
      add("trickshot", "Trickshot", 8);
    if (type === "owncup") add("owncup", "Eigener Becher", 7);
    if (type === "penalty") {
      if (data.card === "red" || cups > 0) add("penalty", "Strafbier", 7);
      else add("warning", "Verwarnung", 2);
    }
    if (index === finalLastCup) add("lastCup", "Letzter Becher", 5);
    // On Fire nur einmal je Spieler und Zug: Zwischen dem Treffer und dem Lauf koennen andere Wuerfe liegen
    const isKnownFire = () =>
      events
        .slice(
          events.findLastIndex(
            (other, at) =>
              at < index && other.position !== null && other.side !== side,
          ) + 1,
          index,
        )
        .some(
          (other) => other.type === "onfire" && other.position === position,
        );
    if (type === "onfire" && !isKnownFire()) add("onfire", "On Fire", 4);
    if (type === "bouncer" || ("bouncer" in data && data.bouncer))
      add("bouncer", "Bouncer", 3);
    if (type === "ballsback") add("ballsback", "Balls Back", 2);
    // Stellung der stehenden Becher, z.B. Berliner Mauer: Fahne beim Team, das sie abgeraeumt hat
    const formation = formations.get(event);
    if (formation) add("formation", formation, 4, { side: scoringSide });
    // Mirror Match und Symmetry Match: Fahne beim Team, dessen Wurf sie ausgeloest hat
    const kind = matchFormations.get(event);
    if (kind)
      add(
        kind === "mirror-match" ? "mirrorMatch" : "symmetryMatch",
        MATCH_FORMATION_NAMES[kind],
        4,
      );
  }
  return moments;
};

// Zug je Ereignis: Wuerfe eines Teams am Stueck, Balls Back und Nachwurf bleiben im Zug.
// Eigene Becher und Karten sind keine Wuerfe und gehoeren zum laufenden Zug. Nach einer Verlaengerung beginnt ein neuer
export const getVisits = (events: GameEvent[]) => {
  let visit = -1;
  let current: 0 | 1 | null = null;
  return events.map(({ type, side, position }) => {
    if (type === "overtime") current = null;
    const isThrow =
      position !== null && type !== "owncup" && type !== "penalty";
    if (position !== null && (visit < 0 || (isThrow && side !== current)))
      visit++;
    if (isThrow) current = side;
    return visit;
  });
};

// ─── Auslegung ───
export type MeasureText = (
  text: string,
  weight: number,
  size: number,
) => number;

// Masse in Pixeln. Fahnen bewusst klein, damit sie den Verlauf nicht ueberdecken
export const CUP_CHART = {
  legendRow: 18,
  legendLogoRow: 28,
  legendLogo: 24,
  legendGap: 8,
  plotHeight: 130,
  endsWidth: 52,
  axisHeight: 24,
  noteRow: 19,
  noteHeight: 15,
  noteGap: 6,
  notePad: 5,
  noteIcon: 10,
  noteFont: 9,
  noteTextGap: 3,
  maxNoteRows: 3,
};
const C = CUP_CHART;
const LEGEND_MARK = 20; // Farbstrich und Abstand vor jedem Namen
const LEGEND_GAP = 14;
const LEGEND_FONT = 12;
const MIN_END_GAP = 30; // Endstaende bei knappem Ergebnis nicht uebereinander
const MAX_END_Y = C.plotHeight - 12;
const RARE = 5; // ab dieser Wichtigkeit ist ein Moment selten

export const buildCupChart = (
  game: ThrowGame,
  width: number,
  measure: MeasureText,
) => {
  const { events, sides } = game;
  const running: Pair<number> = [0, 0];
  // Eine Bombe zaehlt je zur Haelfte fuer beide Werfer
  const scores = getEventHits(events).map(({ side, cups }) => {
    running[side] += cups;
    return [...running] as Pair<number>;
  });
  const hits = events.flatMap((event, index) =>
    isHit(event) || getEventScore(event).cups
      ? [{ index, time: event.time?.getTime() ?? null }]
      : [],
  );
  if (!hits.length) return null;

  // Legende: volle Teamnamen nebeneinander. Reicht der Platz nicht, werden beide gleich kleiner, nie gekuerzt
  const names = sides.map(getSideName);
  const logos = sides.map(({ team }) =>
    team?.logoId ? getMediaUrl(team.logoId) : null,
  );
  const marks = logos.map(
    (logo) => LEGEND_MARK + (logo ? C.legendLogo + 6 : 0),
  );
  const textWidths = names.map((name) => measure(name, 700, LEGEND_FONT));
  const room = width - marks[0]! - marks[1]! - LEGEND_GAP;
  const fullWidth = textWidths[0]! + textWidths[1]!;
  const size =
    fullWidth <= room
      ? LEGEND_FONT
      : Math.floor(((LEGEND_FONT * room) / fullWidth) * 2) / 2;
  const legendRow = logos.some(Boolean) ? C.legendLogoRow : C.legendRow;
  const legend = names.map((name, side) => {
    const x =
      side === 0
        ? 0
        : marks[0]! + (textWidths[0]! * size) / LEGEND_FONT + LEGEND_GAP;
    return {
      side: side as 0 | 1,
      name,
      size,
      x,
      y: legendRow / 2 + 4,
      logo: logos[side]!,
      textX: x + marks[side]!,
    };
  });
  const legendHeight = legendRow + C.legendGap;

  // Skalen
  const plotWidth = width - C.endsWidth;
  const start = game.playedAt?.getTime() ?? hits[0]!.time;
  const end = game.endedAt?.getTime() ?? hits.at(-1)!.time;
  const scale =
    start !== null &&
    end !== null &&
    end > start &&
    hits.every(({ time }) => time !== null)
      ? { start, duration: end - start }
      : null;
  const finals = scores.at(-1)!;
  const maxScore = Math.max(10, ...finals);
  const toX = (time: number) =>
    scale
      ? Math.min(1, Math.max(0, (time - scale.start) / scale.duration)) *
        plotWidth
      : 0;
  const toY = (score: number) =>
    C.plotHeight - (score / maxScore) * C.plotHeight;
  // Alle Treffer eines Zugs stehen uebereinander, damit man sieht, wie viele Becher in einem Zug gefallen sind
  const visits = getVisits(events);
  const hitVisits = [...new Set(hits.map(({ index }) => visits[index]!))];
  const visitX = new Map(
    hitVisits.map((visit, order) => [
      visit,
      scale
        ? toX(hits.find(({ index }) => visits[index] === visit)!.time!)
        : ((order + 1) / hitVisits.length) * plotWidth,
    ]),
  );

  // Treppenlinien und Punkte bei jedem neuen Stand
  const dots: { key: string; side: 0 | 1; x: number; y: number }[] = [];
  const lines = ([0, 1] as const).map((side) => {
    const points = [`0,${C.plotHeight}`];
    let current = 0;
    for (const { index } of hits) {
      const score = scores[index]![side];
      if (score === current) continue;
      const x = visitX.get(visits[index]!)!;
      points.push(
        `${x.toFixed(1)},${toY(current).toFixed(1)}`,
        `${x.toFixed(1)},${toY(score).toFixed(1)}`,
      );
      current = score;
      dots.push({ key: `${side}-${index}`, side, x, y: toY(score) });
    }
    return {
      side,
      points: [...points, `${plotWidth},${toY(current).toFixed(1)}`].join(" "),
    };
  });

  const ends = ([0, 1] as const)
    .map((side) => ({
      side,
      score: formatScore(finals[side]),
      y: toY(finals[side]),
    }))
    .sort((a, b) => a.y - b.y);
  // Ganz unten steht sonst "Becher" auf der Zeitachse
  ends[1]!.y = Math.min(MAX_END_Y, ends[1]!.y);
  if (ends[1]!.y - ends[0]!.y < MIN_END_GAP) {
    ends[1]!.y = Math.min(MAX_END_Y, ends[0]!.y + MIN_END_GAP);
    ends[0]!.y = ends[1]!.y - MIN_END_GAP;
  }

  const axis = scale
    ? [0, 1 / 3, 2 / 3, 1].map((part, index) => ({
        x: part * plotWidth,
        label: `${formatGameClock((scale.duration / 1000) * part)}${index === 3 ? " min" : ""}`,
        isEnd: index === 3,
        align: index === 0 ? ("start" as const) : ("middle" as const),
      }))
    : [];

  // Fahnen: Momente an einem Wurf stehen beim Zug, Re-Rack und Verlaengerung bei ihrer eigenen Zeit
  const shortNames = getShortNames(sides);
  const isTeamGame = sides.some(({ players }) => players.length > 1);
  const moments = getCupMoments(events).map((moment) => {
    const lastHit = hits.findLast(({ index }) => index <= moment.index);
    const lastHitX = lastHit ? visitX.get(visits[lastHit.index]!)! : 0;
    const ownX = scale && moment.time !== null ? toX(moment.time) : lastHitX;
    return {
      ...moment,
      x: moment.isThrow ? (visitX.get(visits[moment.index]!) ?? ownX) : ownX,
      y: toY(scores[moment.index]![moment.scoreSide]),
      clock:
        scale && moment.time !== null
          ? formatGameClock((moment.time - scale.start) / 1000)
          : "",
      name:
        isTeamGame && moment.position !== null
          ? (shortNames[moment.side]![moment.position] ?? "")
          : "",
      title:
        moment.count > 1 ? `${moment.title} ×${moment.count}` : moment.title,
    };
  });
  type Moment = (typeof moments)[number];

  // Stufen bei Platzmangel: 0 = "Bombe · Jonas 2:25", 1 = ohne Zeit, 2 = nur Name (im 1 gegen 1 nur Symbol), 3 = nur Symbol, 4 = ausgeblendet
  const levels = new Map(moments.map(({ key }) => [key, 0]));
  const place = () => {
    const rowEnds: number[] = [];
    const placed = moments.flatMap((moment) => {
      const level = levels.get(moment.key)!;
      if (level === 4) return [];
      const label =
        level <= 1
          ? [moment.title, moment.name].filter(Boolean).join(" · ")
          : level === 2
            ? moment.name
            : "";
      const clock = level === 0 ? moment.clock : "";
      const getTextWidth = (text: string, weight: number) =>
        text ? C.noteTextGap + measure(text, weight, C.noteFont) : 0;
      const noteWidth =
        label || clock
          ? C.notePad * 2 +
            C.noteIcon +
            getTextWidth(label, 700) +
            getTextWidth(clock, 500)
          : C.noteHeight + 2;
      const left = Math.max(
        0,
        Math.min(
          label || clock ? moment.x - 8 : moment.x - noteWidth / 2,
          width - noteWidth,
        ),
      );
      let row = rowEnds.findIndex((rowEnd) => rowEnd + 4 <= left);
      if (row < 0) row = rowEnds.length;
      rowEnds[row] = left + noteWidth;
      return [{ moment, label, clock, left, width: noteWidth, row }];
    });
    return { placed, rows: rowEnds.length };
  };
  // Bis alles passt: erst ueberall die Zeit weg, dann die gewoehnlichen Momente verkleinern und ausblenden, danach erst die seltenen.
  // In der Wurfliste bleiben sie stehen
  const byImportance = [...moments].sort(
    (a, b) => a.importance - b.importance || a.x - b.x,
  );
  const steps: { moment: Moment; level: number }[] = [
    ...byImportance.map((moment) => ({ moment, level: 1 })),
    ...[
      byImportance.filter(({ importance }) => importance < RARE),
      byImportance.filter(({ importance }) => importance >= RARE),
    ].flatMap((group) =>
      [2, 3, 4].flatMap((level) => group.map((moment) => ({ moment, level }))),
    ),
  ];
  let layout = place();
  for (const { moment, level } of steps) {
    if (layout.rows <= C.maxNoteRows) break;
    levels.set(moment.key, level);
    layout = place();
  }
  // Wo Platz frei geworden ist, bekommen die wichtigsten ihre Beschriftung zurueck
  for (const level of [0, 1, 2]) {
    for (const { key } of byImportance.toReversed()) {
      const previous = levels.get(key)!;
      if (previous === 4 || previous <= level) continue;
      levels.set(key, level);
      const next = place();
      if (next.rows <= C.maxNoteRows) layout = next;
      else levels.set(key, previous);
    }
  }

  const plotTop =
    legendHeight + (layout.rows ? layout.rows * C.noteRow + C.noteGap : 0);
  return {
    height: plotTop + C.plotHeight + (axis.length ? C.axisHeight : 6),
    plotTop,
    plotWidth,
    legend,
    lines,
    dots,
    ends,
    axis,
    notes: layout.placed.map(
      ({ moment, label, clock, left, width: noteWidth, row }) => {
        const top = legendHeight + row * C.noteRow;
        const iconX =
          label || clock
            ? left + C.notePad
            : left + (noteWidth - C.noteIcon) / 2;
        return {
          key: moment.key,
          index: moment.index,
          side: moment.side,
          icon: moment.icon,
          label,
          clock,
          left,
          top,
          width: noteWidth,
          iconX,
          lineX: moment.x,
          lineBottom: plotTop + moment.y,
        };
      },
    ),
  };
};
