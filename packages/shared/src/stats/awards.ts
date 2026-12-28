import { getAccuracy, type ThrowStats } from "./throwStats";

// Titel nach dem Spiel (nicht die Abzeichen im Spielerprofil).
// Jeder Spieler bekommt genau einen: das Auffaelligste aus seinem Spiel, positiv oder negativ.
// Reihenfolge: erst die seltenen Titel (echte Highlights), dann haeufigere, zuletzt fuer jeden, der noch keinen
// hat, sein auffaelligster Wert. Jeder Titel (ausser dem letzten Rueckfall) wird hoechstens einmal je Spiel
// vergeben, und zwar an den Spieler, auf den er am besten passt.
// Schwellen nach 60 Knecht-Spielen mit Wurfverlauf (162 Spieler, Stand 11/2026): Trefferquote Median 20 %,
// oberes Viertel ab 26 %, oberste 10 % ab 35 %, unteres Viertel unter 16 %; beste Serie meist 2, ab 3 selten;
// laengste Serie ohne Treffer Median 10, oberes Viertel ab 14; Wuerfe Median 29, oberes Viertel ab 42.
export type GameAward = { icon: string; title: string; detail: string };

type Entry = ThrowStats & { side: number; points: number };

const format = (points: number) => points.toLocaleString("de-DE");

type AwardContext = {
  averageAccuracy: number;
  maxStreak: number;
  teamSize: (side: number) => number;
  teamPoints: (side: number) => number;
  // Bester/schlechtester Wert im Spiel (nur eindeutig: bei Gleichstand keiner)
  isTop: (s: Entry, value: (s: Entry) => number) => boolean;
  isBottom: (s: Entry, value: (s: Entry) => number) => boolean;
  won: (side: number) => boolean;
};
// strength: wie gut der Titel passt (hoeher = besser), null = passt nicht
type AwardRule = {
  icon: string;
  title: string;
  strength: (s: Entry, ctx: AwardContext) => number | null;
  detail: (s: Entry, ctx: AwardContext) => string;
};

const plural = (count: number, one: string, many: string) =>
  `${format(count)} ${count === 1 ? one : many}`;
const when = (condition: boolean, strength: number) =>
  condition ? strength : null;

// Nach Seltenheit sortiert: seltene Titel werden zuerst verteilt
const AWARD_RULES: AwardRule[] = [
  // Alle 10 Becher allein abgeraeumt (im 1 gegen 1 normal, daher nur mit Mitspielern)
  // Nur mit echten Treffern: ein Deathcup bringt die restlichen Becher als Punkte, ist aber kein Abraeumen
  {
    icon: "🔟",
    title: "10/10",
    strength: (s, ctx) =>
      when(
        ctx.teamSize(s.side) > 1 && s.points >= 10 && s.deathcups === 0,
        s.points,
      ),
    detail: () => "Alle 10 Becher allein abgeräumt",
  },
  {
    icon: "💯",
    title: "Makellos",
    strength: (s) => when(s.throws >= 5 && s.hits === s.throws, s.throws),
    detail: (s) => `${s.hits}/${s.throws}, jeder Wurf ein Treffer`,
  },
  {
    icon: "💀",
    title: "Sensenmann",
    strength: (s) => when(s.deathcups > 0, s.deathcups),
    detail: () => "Deathcup versenkt, Spiel sofort beendet",
  },
  {
    icon: "🎪",
    title: "Zirkusartist",
    strength: (s) => when(s.trickshotHits > 0, s.trickshotHits),
    detail: (s) =>
      plural(s.trickshotHits, "Trickshot verwandelt", "Trickshots verwandelt"),
  },
  {
    icon: "🧨",
    title: "Bombenleger",
    strength: (s) => when(s.bombs > 0, s.bombs),
    detail: (s) => plural(s.bombs, "Bombe gelegt", "Bomben gelegt"),
  },
  {
    icon: "🤸",
    title: "Fangkünstler",
    strength: (s) => when(s.trickshotCatches >= 2, s.trickshotCatches),
    detail: (s) => `${s.trickshotCatches} Bälle für einen Trickshot gefangen`,
  },
  {
    icon: "🙈",
    title: "Eigentor-Spezialist",
    strength: (s) => when(s.ownCups > 0, s.ownCups),
    detail: (s) =>
      plural(
        s.ownCups,
        "eigener Becher vom Tisch geräumt",
        "eigene Becher vom Tisch geräumt",
      ),
  },
  {
    icon: "🟨",
    title: "Verwarnt",
    strength: (s) => when(s.penalties > 0, s.penalties),
    detail: (s) =>
      plural(
        s.penalties,
        "Verwarnung oder Strafbier",
        "Verwarnungen und Strafbiere",
      ),
  },
  {
    icon: "🔥",
    title: "Feuerteufel",
    strength: (s) => when(s.onFires > 0, s.onFires),
    detail: (s) =>
      plural(s.onFires, "Treffer im On-Fire-Modus", "Treffer im On-Fire-Modus"),
  },
  {
    icon: "🏀",
    title: "Bouncer-König",
    strength: (s) => when(s.bouncers > 0, s.bouncers),
    detail: (s) => `${s.bouncers} Bouncer über den Tisch`,
  },
  // 🪃 gibt es unter Windows 10 nicht
  {
    icon: "🔄",
    title: "Bumerang",
    strength: (s) => when(s.ballsBacks >= 2, s.ballsBacks),
    detail: (s) => `${s.ballsBacks}× Balls Back, die Bälle kommen immer zurück`,
  },
  // Im Team fast alles allein gemacht (10/10 ist schon oben)
  {
    icon: "🦸",
    title: "Alleinunterhalter",
    strength: (s, ctx) =>
      when(ctx.teamSize(s.side) > 1 && s.points >= 7, s.points),
    detail: (s, ctx) =>
      `${format(s.points)} von ${format(ctx.teamPoints(s.side))} Bechern fürs Team`,
  },
  // Laengste Serie des Spiels, aber erst ab 4 Treffern in Folge
  {
    icon: "🎯",
    title: "Scharfschütze",
    strength: (s, ctx) =>
      when(s.bestStreak >= 4 && s.bestStreak === ctx.maxStreak, s.bestStreak),
    detail: (s) => `Längste Serie im Spiel: ${s.bestStreak} Treffer in Folge`,
  },
  // Der letzte Becher faellt in jedem Spiel: nur auszeichnen, wenn es knapp war (Gegner bei mindestens 8)
  // und das eigene Team gewonnen hat (ein letzter Becher vor der Verlaengerung entscheidet nichts)
  {
    icon: "🧊",
    title: "Eiskalt",
    strength: (s, ctx) =>
      when(
        s.lastCups > 0 &&
          ctx.teamPoints(1 - s.side) >= 8 &&
          ctx.teamPoints(s.side) > ctx.teamPoints(1 - s.side),
        ctx.teamPoints(1 - s.side),
      ),
    detail: (s, ctx) =>
      `Letzten Becher zum ${format(ctx.teamPoints(s.side))} : ${format(ctx.teamPoints(1 - s.side))} versenkt`,
  },
  // Oberste 10 % (ab 35 %), bei genug Wuerfen
  {
    icon: "🦅",
    title: "Adlerauge",
    strength: (s) =>
      when(s.throws >= 10 && getAccuracy(s) >= 35, getAccuracy(s)),
    detail: (s) => `${getAccuracy(s)} % Trefferquote (${s.hits}/${s.throws})`,
  },
  {
    icon: "😬",
    title: "Kantenkönig",
    strength: (s) => when(s.edges >= 2, s.edges),
    detail: (s) => `${s.edges}× nur die Kante, so knapp`,
  },
  {
    icon: "✈️",
    title: "Luftpost",
    strength: (s) => when(s.airballs >= 3, s.airballs),
    detail: (s) => `${s.airballs} Airballs, die Wand freut sich`,
  },
  // Nur wer deutlich schlechter als der Rest getroffen hat, nicht wenn alle schwach waren
  {
    icon: "🎳",
    title: "Zielwasser vergessen",
    strength: (s, ctx) =>
      when(
        s.throws >= 6 &&
          getAccuracy(s) < 25 &&
          getAccuracy(s) <= ctx.averageAccuracy - 10,
        100 - getAccuracy(s),
      ),
    detail: (s) => `Nur ${s.hits} Treffer bei ${s.throws} Würfen`,
  },
];

// Haeufigere Momente: fast jedes Spiel hat welche. Erst nach den seltenen Titeln, gleiche Regeln (je Titel ein Spieler).
const COMMON_RULES: AwardRule[] = [
  {
    icon: "🔗",
    title: "Serientäter",
    strength: (s) => when(s.bestStreak >= 3, s.bestStreak),
    detail: (s) => `${s.bestStreak} Treffer in Folge`,
  },
  {
    icon: "🏆",
    title: "Topscorer",
    strength: (s, ctx) =>
      when(s.points >= 6 && ctx.isTop(s, (entry) => entry.points), s.points),
    detail: (s) => `Meiste Becher im Spiel: ${format(s.points)}`,
  },
  {
    icon: "🎯",
    title: "Treffsicher",
    strength: (s, ctx) =>
      when(
        s.throws >= 10 && getAccuracy(s) >= 26 && ctx.isTop(s, getAccuracy),
        getAccuracy(s),
      ),
    detail: (s) =>
      `${getAccuracy(s)} %, beste Quote im Spiel (${s.hits}/${s.throws})`,
  },
  {
    icon: "🔄",
    title: "Rückholer",
    strength: (s) => when(s.ballsBacks >= 1, s.ballsBacks),
    detail: (s) =>
      s.ballsBacks === 1
        ? "Balls Back geholt"
        : `${s.ballsBacks}× Balls Back geholt`,
  },
  {
    icon: "🤲",
    title: "Fänger",
    strength: (s) => when(s.trickshotCatches >= 1, s.trickshotCatches),
    detail: (s) =>
      plural(
        s.trickshotCatches,
        "Ball für einen Trickshot gefangen",
        "Bälle für einen Trickshot gefangen",
      ),
  },
  {
    icon: "🏁",
    title: "Schlussmacher",
    strength: (s, ctx) => when(s.lastCups > 0 && ctx.won(s.side), s.lastCups),
    detail: () => "Den letzten Becher versenkt",
  },
  {
    icon: "🛩️",
    title: "Bruchpilot",
    strength: (s) => when(s.airballs >= 2, s.airballs),
    detail: (s) => `${s.airballs} Airballs`,
  },
  // Oberes Viertel (ab 14 Wuerfen ohne Treffer) und die laengste im Spiel
  {
    icon: "🏜️",
    title: "Durststrecke",
    strength: (s, ctx) =>
      when(
        s.longestDrought >= 14 && ctx.isTop(s, (entry) => entry.longestDrought),
        s.longestDrought,
      ),
    detail: (s) => `${s.longestDrought} Würfe am Stück ohne Treffer`,
  },
  // Unteres Viertel (unter 16 %) und die schlechteste im Spiel
  {
    icon: "🥶",
    title: "Kalte Hand",
    strength: (s, ctx) =>
      when(
        s.throws >= 10 && getAccuracy(s) < 16 && ctx.isBottom(s, getAccuracy),
        100 - getAccuracy(s),
      ),
    detail: (s) => `${getAccuracy(s)} % Trefferquote (${s.hits}/${s.throws})`,
  },
  {
    icon: "🏋️",
    title: "Dauerwerfer",
    strength: (s, ctx) =>
      when(s.throws >= 42 && ctx.isTop(s, (entry) => entry.throws), s.throws),
    detail: (s) => `${s.throws} Würfe, meiste im Spiel`,
  },
  {
    icon: "🧱",
    title: "Fels in der Brandung",
    strength: (s, ctx) =>
      when(
        ctx.teamSize(s.side) > 1 && s.points > ctx.teamPoints(s.side) / 2,
        s.points,
      ),
    detail: (s, ctx) =>
      `${format(s.points)} von ${format(ctx.teamPoints(s.side))} Bechern fürs Team`,
  },
];

// Rueckfall, damit jeder eine bekommt: der auffaelligere Wert des Spielers, auch mehrfach im selben Spiel
const fallbackAward = (s: Entry): GameAward =>
  s.longestDrought >= 10
    ? {
        icon: "🐌",
        title: "Langer Atem",
        detail: `${s.longestDrought} Würfe am Stück ohne Treffer, drangeblieben`,
      }
    : {
        icon: "🍺",
        title: "Lieferdienst",
        detail: `${format(s.points)} Becher an den Gegner geliefert${s.bestStreak > 1 ? ` · ${s.bestStreak} in Folge` : ""}`,
      };

// Wer 0 Becher hat, schuldet eine nackte Meile
const NACKT_AWARD: GameAward = {
  icon: "🍑",
  title: "Nackt",
  detail: "0 Becher, die nackte Meile ruft",
};

// Je Spieler (gleiche Reihenfolge wie stats) ein Titel oder null
export const getAwards = (stats: Entry[]): (GameAward | null)[] => {
  const hits = stats.reduce((sum, entry) => sum + entry.hits, 0);
  const throws = stats.reduce((sum, entry) => sum + entry.throws, 0);
  const teamPoints = (side: number) =>
    stats
      .filter((entry) => entry.side === side)
      .reduce((sum, entry) => sum + entry.points, 0);
  const extreme = (s: Entry, value: (s: Entry) => number, sign: 1 | -1) =>
    stats.every(
      (entry) => entry === s || sign * value(s) > sign * value(entry),
    );
  const ctx: AwardContext = {
    averageAccuracy: getAccuracy({ hits, throws }),
    maxStreak: Math.max(0, ...stats.map((entry) => entry.bestStreak)),
    teamSize: (side) => stats.filter((entry) => entry.side === side).length,
    teamPoints,
    isTop: (s, value) => extreme(s, value, 1),
    isBottom: (s, value) => extreme(s, value, -1),
    won: (side) => teamPoints(side) > teamPoints(1 - side),
  };
  // Nackt bekommt jeder ohne Becher, auch mehrere Spieler
  const result: (GameAward | null)[] = stats.map((entry) =>
    entry.points === 0 ? NACKT_AWARD : null,
  );

  // Seltene Titel zuerst, je Titel an den Spieler, auf den er am besten passt, dann die haeufigeren
  [...AWARD_RULES, ...COMMON_RULES].forEach((rule) => {
    let best = -1;
    let bestStrength = -Infinity;
    stats.forEach((entry, index) => {
      if (result[index]) return;
      const strength = rule.strength(entry, ctx);
      if (strength !== null && strength > bestStrength) {
        best = index;
        bestStrength = strength;
      }
    });
    if (best >= 0)
      result[best] = {
        icon: rule.icon,
        title: rule.title,
        detail: rule.detail(stats[best]!, ctx),
      };
  });

  // Wer noch nichts hat (z.B. ohne eigenes Handy kaum aufgefallen), bekommt seinen auffaelligsten Wert.
  // Nur wer gar nicht geworfen hat, bleibt ohne.
  return result.map(
    (award, index) =>
      award ?? (stats[index]!.throws ? fallbackAward(stats[index]!) : null),
  );
};
