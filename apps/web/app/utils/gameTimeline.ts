import type { Game } from "@bipo/shared";

// Zeitstrahl fuer Spiele: Abende mit vielen Spielen werden zu einem Block, alle anderen Spiele stehen je Tag dazwischen.

// Ein Spielabend geht oft ueber Mitternacht: Spiele vor 6 Uhr zaehlen zum Vortag
const DAY_CUTOFF_MS = 6 * 3_600_000;

type Side = Game["sides"][number];
export type Entity = {
  id: string;
  name: string;
  imageId: string | null;
  isTeam?: boolean;
};
// alias: Teilbilanz unter anderem Namen, z.B. Jonas Weck als Liga-Team "Hopfenstreife"
export type Participant = Entity & { alias?: { label: string; team: Entity } };
export type GetParticipants = (side: Side, game: Game) => Participant[];

export type SessionResult = "W" | "L" | "D";
export type SessionRecord = {
  entity: Entity;
  results: SessionResult[]; // chronologisch
  wins: number;
  losses: number;
  hitDifference: number;
  aliases: { label: string; team: Entity; wins: number; losses: number }[];
};
export type GameSession = {
  kind: "session";
  key: string;
  day: Date;
  games: Game[];
  durationMs: number;
  records: SessionRecord[];
};
export type GameSinglesDay = {
  kind: "singles";
  key: string;
  day: Date | null;
  games: Game[];
};
export type TimelineEntry = GameSession | GameSinglesDay;

const ALIAS_LABELS: Partial<Record<string, string>> = {
  league: "Liga",
  cup: "Cup",
};
const toTeam = (team: NonNullable<Side["team"]>): Entity => ({
  id: team.id,
  name: team.name,
  imageId: team.logoId,
  isTeam: !!team.logoId,
});
const toPlayers = (side: Side): Entity[] =>
  side.players.flatMap(({ player }) =>
    player
      ? [{ id: player.id, name: player.name, imageId: player.imageId }]
      : [],
  );

// Es zaehlt die Person. In Liga und Pokal steht ihr Team als Unterpunkt darunter, ausser es heisst wie sie
export const getPeople: GetParticipants = (side, { competition }) => {
  const label = ALIAS_LABELS[competition?.type ?? ""];
  return toPlayers(side).map((player) => ({
    ...player,
    alias:
      label && side.team && side.team.name !== player.name
        ? { label, team: toTeam(side.team) }
        : undefined,
  }));
};
// Fuer die Bilder an den Schlagzeilen: das Team mit Logo, sonst seine Spieler
const getSideEntities = (side: Side): Entity[] =>
  side.team?.logoId ? [toTeam(side.team)] : toPlayers(side);
const getName = ({ team, players }: Side) =>
  team?.name ?? players.flatMap(({ player }) => player?.name ?? []).join(" & ");

const getCalendarDate = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());
const getEveningDate = (date: Date) =>
  getCalendarDate(new Date(date.getTime() - DAY_CUTOFF_MS));
const getIds = (game: Game, getParticipants: GetParticipants) =>
  game.sides.flatMap((side) => getParticipants(side, game).map(({ id }) => id));

// Spiele nach Mitternacht gehoeren noch zum Abend, wenn jemand daraus an dem Abend schon gespielt hat. Sonst zaehlt der Kalendertag
const splitEveningByDay = (
  evening: Date,
  games: Game[],
  getParticipants: GetParticipants,
) => {
  const people = new Set<string>();
  const today: Game[] = [];
  const nextDay: Game[] = [];
  for (const game of games) {
    const ids = getIds(game, getParticipants);
    if (
      getCalendarDate(game.playedAt!).getTime() === evening.getTime() ||
      ids.some((id) => people.has(id))
    ) {
      today.push(game);
      ids.forEach((id) => people.add(id));
    } else nextDay.push(game);
  }
  return [
    ...(today.length ? [{ day: evening, games: today }] : []),
    ...(nextDay.length
      ? [{ day: getCalendarDate(nextDay[0]!.playedAt!), games: nextDay }]
      : []),
  ];
};

// Bilanz je Teilnehmer, im Doppel zaehlt das Ergebnis fuer beide. Beste zuerst
export const getSessionRecords = (
  games: Game[],
  getParticipants: GetParticipants = getPeople,
): SessionRecord[] => {
  const records = new Map<string, SessionRecord>();
  for (const game of games)
    game.sides.forEach((side, index) => {
      const difference = side.score - game.sides[index ? 0 : 1].score;
      const result: SessionResult =
        difference > 0 ? "W" : difference < 0 ? "L" : "D";
      const add = (tally: { wins: number; losses: number }) => {
        if (result === "W") tally.wins++;
        if (result === "L") tally.losses++;
      };
      for (const { alias, ...entity } of getParticipants(side, game)) {
        const record = records.get(entity.id) ?? {
          entity,
          results: [],
          wins: 0,
          losses: 0,
          hitDifference: 0,
          aliases: [],
        };
        records.set(entity.id, record);
        record.results.push(result);
        record.hitDifference += difference;
        add(record);
        if (!alias) continue;
        let tally = record.aliases.find(
          ({ label, team }) =>
            label === alias.label && team.id === alias.team.id,
        );
        if (!tally)
          record.aliases.push((tally = { ...alias, wins: 0, losses: 0 }));
        add(tally);
      }
    });
  return [...records.values()].sort(
    (a, b) =>
      b.wins - a.wins ||
      a.losses - b.losses ||
      b.hitDifference - a.hitDifference ||
      a.entity.name.localeCompare(b.entity.name, "de"),
  );
};

// Block nur bei einem richtigen Spieleabend: Mit 2 bis 4 Personen sind es kleine Runden, auch wenn sie 5 bis 7 Spiele machen
const isPlayEvening = (games: Game[]) =>
  games.length >= 6 &&
  new Set(games.flatMap((game) => getIds(game, getPeople))).size >= 5;

// Neueste zuerst
export const buildGameTimeline = (
  games: Game[],
  {
    isSession = isPlayEvening,
    getParticipants = getPeople,
  }: {
    isSession?: (games: Game[]) => boolean;
    getParticipants?: GetParticipants;
  } = {},
): TimelineEntry[] => {
  const evenings: { day: Date | null; games: Game[] }[] = [];
  const chronological = [...games].sort(
    (a, b) =>
      (a.playedAt?.getTime() ?? Infinity) -
        (b.playedAt?.getTime() ?? Infinity) || 0,
  );
  for (const game of chronological) {
    const day = game.playedAt && getEveningDate(game.playedAt);
    const last = evenings.at(-1);
    if (last && last.day?.getTime() === day?.getTime()) last.games.push(game);
    else evenings.push({ day, games: [game] });
  }

  const entries: TimelineEntry[] = [];
  for (const { day, games: eveningGames } of evenings) {
    const [first] = eveningGames;
    if (day && isSession(eveningGames)) {
      const last = eveningGames.at(-1)!;
      entries.push({
        kind: "session",
        key: `session-${first!.id}`,
        day,
        games: eveningGames,
        durationMs:
          (last.endedAt ?? last.playedAt!).getTime() -
          first!.playedAt!.getTime(),
        records: getSessionRecords(eveningGames, getParticipants),
      });
      continue;
    }
    for (const group of day
      ? splitEveningByDay(day, eveningGames, getParticipants)
      : [{ day, games: eveningGames }]) {
      const last = entries.at(-1);
      if (
        last?.kind === "singles" &&
        last.day?.getTime() === group.day?.getTime()
      )
        last.games.push(...group.games);
      else
        entries.push({
          kind: "singles",
          key: `singles-${group.games[0]!.id}`,
          ...group,
        });
    }
  }
  return entries.reverse();
};

// ─── Anzeige ───

// "Dauer 3 h 51" bzw. "Dauer 45 min"
const formatDuration = (durationMs: number) => {
  const minutes = Math.round(durationMs / 60_000);
  if (minutes < 1) return "";
  return minutes < 60
    ? `Dauer ${minutes} min`
    : `Dauer ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
};
export const formatGameCount = (count: number) =>
  count === 1 ? "1 Spiel" : `${count} Spiele`;

// "9 Spiele · 6 Teams · Dauer 3 h 51"
export const getSessionMeta = (
  { games, records, durationMs }: GameSession,
  noun: string,
) =>
  [
    formatGameCount(games.length),
    `${records.length} ${noun}`,
    formatDuration(durationMs),
  ]
    .filter(Boolean)
    .join(" · ");

// ─── Schlagzeilen ───
// Bis zu drei echte Geschichten eines Abends. "Meiste Siege" zaehlt bewusst nicht: wer viel spielt, gewinnt viel.

export type SessionHighlight = {
  kind: string;
  entities: Entity[];
  text: string;
};
const MAX_HIGHLIGHTS = 3;
// Ein Drittel der Spiele hat nur einen Becher Unterschied, ab 6 ist es selten (etwa 8 %)
const BLOWOUT_MARGIN = 6;

// "(3–0)" ohne Zeilenumbruch am Strich (Wortverbinder um den Halbgeviertstrich)
export const formatRecord = (wins: number, losses: number) =>
  `(${wins}\u2060–\u2060${losses})`;
const joinNames = (names: string[]) =>
  names.length <= 2
    ? names.join(" & ")
    : `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;

export const getUnbeaten = (
  records: SessionRecord[],
  minWins: number,
  noun: string,
): SessionHighlight | null => {
  const unbeaten = records.filter(
    ({ results, wins }) => wins >= minWins && wins === results.length,
  );
  const entities = unbeaten.map(({ entity }) => entity);
  if (!unbeaten.length) return null;
  if (unbeaten.length === 1)
    return {
      kind: "unbeaten",
      entities,
      text: `${entities[0]!.name} bleibt ungeschlagen ${formatRecord(unbeaten[0]!.wins, 0)}`,
    };
  return {
    kind: "unbeaten",
    entities,
    text: `${unbeaten.length === 2 ? joinNames(entities.map(({ name }) => name)) : `${unbeaten.length} ${noun}`} bleiben ungeschlagen`,
  };
};

// Nackte Meile: 0 Treffer in einem Spiel, auch im Doppel. Steht immer ganz oben
export const getNakedMiles = (games: Game[]): SessionHighlight | null => {
  const players = games.flatMap(({ sides }) =>
    sides.flatMap((side) =>
      side.players.flatMap(({ player, score }) =>
        player && score === 0 ? [player] : [],
      ),
    ),
  );
  const entities = [
    ...new Map(
      players.map(({ id, name, imageId }) => [id, { id, name, imageId }]),
    ).values(),
  ];
  return entities.length
    ? {
        kind: "nakedMile",
        entities,
        text: `${entities.length === 1 ? "Nackte Meile" : "Nackte Meilen"} für ${joinNames(entities.map(({ name }) => name))}`,
      }
    : null;
};

const getSummary = ({ sides }: Game) => {
  const [winner, loser] =
    sides[0].score > sides[1].score ? sides : [sides[1], sides[0]];
  return {
    entities: getSideEntities(winner),
    text: `${getName(winner)} ${winner.players.length > 1 ? "schlagen" : "schlägt"} ${getName(loser)} ${winner.score.toLocaleString("de-DE")}:${loser.score.toLocaleString("de-DE")}`,
    winnerScore: winner.score,
    loserScore: loser.score,
  };
};

// Verlaengerung mit den meisten Bechern. Ein normales Spiel geht bis 10
export const getThriller = (games: Game[]): SessionHighlight | null => {
  const overtimes = games
    .map(getSummary)
    .filter(({ winnerScore }) => winnerScore > 10)
    .sort(
      (a, b) => b.winnerScore + b.loserScore - a.winnerScore - a.loserScore,
    );
  const [thriller] = overtimes;
  return thriller
    ? {
        kind: "thriller",
        entities: thriller.entities,
        text: `Krimi: ${thriller.text} n. V.${overtimes.length > 1 ? ` (${overtimes.length}× Verlängerung)` : ""}`,
      }
    : null;
};

export const getBlowout = (games: Game[]): SessionHighlight | null => {
  const getMargin = ({
    winnerScore,
    loserScore,
  }: ReturnType<typeof getSummary>) => winnerScore - loserScore;
  const [blowout] = games
    .map(getSummary)
    .filter((game) => getMargin(game) >= BLOWOUT_MARGIN)
    .sort((a, b) => getMargin(b) - getMargin(a));
  return blowout
    ? {
        kind: "blowout",
        entities: blowout.entities,
        text: `${blowout.loserScore ? "Deklassierung" : "Zu Null"}: ${blowout.text}`,
      }
    : null;
};

const getLongestStreak = (results: SessionResult[]) => {
  let best = 0;
  let current = 0;
  for (const result of results)
    best = Math.max(best, (current = result === "W" ? current + 1 : 0));
  return best;
};
// Ohne die Ungeschlagenen, die stehen schon da
export const getStreak = (
  records: SessionRecord[],
  minWins: number,
): SessionHighlight | null => {
  const [best] = records
    .filter(({ results, wins }) => wins < results.length)
    .map(({ entity, results }) => ({
      entity,
      streak: getLongestStreak(results),
    }))
    .filter(({ streak }) => streak >= minWins)
    .sort((a, b) => b.streak - a.streak);
  return best
    ? {
        kind: "streak",
        entities: [best.entity],
        text: `${best.entity.name} gewinnt ${best.streak} Spiele in Folge`,
      }
    : null;
};

export const getWinless = (
  records: SessionRecord[],
  minLosses: number,
): SessionHighlight | null => {
  const [worst] = records
    .filter(
      ({ results, losses }) => losses >= minLosses && losses === results.length,
    )
    .sort((a, b) => b.losses - a.losses);
  return worst
    ? {
        kind: "winless",
        entities: [worst.entity],
        text: `${worst.entity.name} geht leer aus ${formatRecord(0, worst.losses)}`,
      }
    : null;
};

export const pickHighlights = (highlights: (SessionHighlight | null)[]) =>
  highlights.filter((highlight) => highlight !== null).slice(0, MAX_HIGHLIGHTS);

export const getSessionHighlights = (
  { games, records }: Pick<GameSession, "games" | "records">,
  noun: string,
) =>
  pickHighlights([
    getNakedMiles(games),
    getUnbeaten(records, 3, noun),
    getThriller(games),
    getBlowout(games),
    getStreak(records, 4),
    getWinless(records, 3),
  ]);
