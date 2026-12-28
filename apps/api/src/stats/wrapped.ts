import {
  ELO_START,
  FINAL_STAGE_NAME,
  getEloRanks,
  getEloStateAt,
  getEventCups,
  getStandings,
  getWinner,
  THIRD_PLACE_STAGE_NAME,
  WRAPPED_TYPE_KEYS,
  type CompetitionDetail,
  type GameEvent,
  type StatGame,
  type Wrapped,
  type WrappedCard,
  type WrappedPlayer,
  type WrappedTypeKey,
} from "@bipo/shared";
import { ApiError } from "../errors";
import { getRecordHistories } from "./achievements";
import { getMiles } from "./miles";
import { findPlayer, getPlayer } from "./service";
import type { StatsData } from "./store";

// Ein Jahr ist das Kalenderjahr. Spiele bis 6 Uhr zaehlen zum Abend davor
const DAY_MS = 86_400_000;
const NIGHT_SHIFT_MS = 6 * 60 * 60 * 1000;
const MIN_GAMES_FOR_TYPE = 10;
const MIN_GAMES_STRICT = 20;
const MIN_RIVAL_GAMES = 3;
const COMEBACK_DEFICIT = 3;

const isInYear = (time: number, year: number) =>
  new Date(time).getFullYear() === year;
const getNight = (time: number) =>
  new Date(time - NIGHT_SHIFT_MS).setHours(0, 0, 0, 0);
const percentText = (value: number) => `${Math.round(value * 100)} %`;
const count = <K>(counts: Map<K, number>, key: K) =>
  counts.set(key, (counts.get(key) ?? 0) + 1);
const getMax = <K>(counts: Map<K, number>) =>
  [...counts].sort((a, b) => b[1] - a[1])[0];

// ─── Spiele des Jahres je Spieler ───

type Entry = {
  game: StatGame;
  side: 0 | 1;
  hasWon: boolean;
  own: number;
  other: number;
  hits: number;
};

const getEntries = (games: StatGame[]) => {
  const entries = new Map<string, Entry[]>();
  for (const game of games)
    for (const [index, { players }] of game.sides.entries()) {
      const side = index as 0 | 1;
      for (const id of new Set(players.flatMap((player) => player.id ?? []))) {
        if (!entries.has(id)) entries.set(id, []);
        const hits = players.find((player) => player.id === id)!.hits;
        entries.get(id)!.push({
          game,
          side,
          hasWon: getWinner(game) === side,
          own: game.sides[side].score,
          other: game.sides[side ? 0 : 1].score,
          hits,
        });
      }
    }
  return entries;
};

// Sieg trotz mindestens 3 Bechern Rueckstand, nur mit dem Knecht bekannt
const isComeback = (
  events: GameEvent[] | undefined,
  { side, hasWon }: Entry,
) => {
  let lead = 0;
  return (
    hasWon &&
    !!events?.some((event) => {
      const scorer =
        event.type === "owncup" || event.type === "penalty"
          ? 1 - event.side
          : event.side;
      lead += (scorer === side ? 1 : -1) * getEventCups(event).length;
      return lead <= -COMEBACK_DEFICIT;
    })
  );
};

const getMetrics = (id: string, entries: Entry[], { events }: StatsData) => {
  const share = (list: Entry[], test: (entry: Entry) => boolean) =>
    list.length ? list.filter(test).length / list.length : 0;
  const partners = new Map<string, number>();
  for (const { game, side } of entries)
    for (const partner of new Set(
      game.sides[side].players.flatMap((player) => player.id ?? []),
    ))
      if (partner !== id) count(partners, partner);
  const comebacks = new Set(
    entries.filter((entry) => isComeback(events.get(entry.game.id), entry)),
  );
  const tracked = entries.filter(({ game }) => game.hasPlayerHits);
  const open = entries.filter(({ game }) => game.kind === "open");
  const competitive = entries.filter(({ game }) => game.kind !== "open");
  const [partnerId, partnerGames] = getMax(partners) ?? [];
  return {
    id,
    games: entries.length,
    wins: entries.filter(({ hasWon }) => hasWon).length,
    winrate: share(entries, ({ hasWon }) => hasWon),
    averageHits: tracked.length
      ? tracked.reduce((sum, { hits }) => sum + hits, 0) / tracked.length
      : 0,
    shutouts: entries.filter(
      ({ game, hasWon, other }) => hasWon && game.hasScores && other === 0,
    ).length,
    comebacks: comebacks.size,
    clutchRate: share(
      entries,
      (entry) =>
        entry.hasWon &&
        (comebacks.has(entry) ||
          (entry.game.hasScores && entry.own - entry.other <= 2)),
    ),
    oneCupLosses: entries.filter(
      ({ game, own, other }) => game.hasScores && own - other === -1,
    ).length,
    competitiveGames: competitive.length,
    competitiveWinrate: share(competitive, ({ hasWon }) => hasWon),
    openGames: open.length,
    openWinrate: share(open, ({ hasWon }) => hasWon),
    nightShare: share(entries, ({ game }) => {
      const hour = new Date(game.time).getHours();
      return hour >= 22 || hour < 6;
    }),
    partnerCount: partners.size,
    partner: partnerId ? { id: partnerId, games: partnerGames! } : null,
  };
};
type Metrics = ReturnType<typeof getMetrics>;

// ─── Folien fuer alle ───

const getNumbers = (
  data: StatsData,
  games: StatGame[],
  playerIds: string[],
  year: number,
): Wrapped["numbers"] => {
  const nights = new Map<number, number>();
  for (const { time } of games) count(nights, getNight(time));
  const peak = getMax(nights);
  const before = new Set(
    data.games
      .filter(
        ({ isRanked, time }) =>
          isRanked && time && time < new Date(year, 0, 1).getTime(),
      )
      .flatMap(({ sides }) =>
        sides.flatMap(({ players }) => players.map(({ id }) => id)),
      ),
  );
  const miles = getMiles(data);
  const gameIds = new Set(games.map(({ id }) => id));
  const milesDone = miles.runs.filter(
    ({ gameId }) => gameId && gameIds.has(gameId),
  ).length;
  return {
    games: games.length,
    cups: Math.round(
      games.reduce(
        (sum, { sides }) => sum + sides[0].score + sides[1].score,
        0,
      ),
    ),
    players: playerIds.length,
    newPlayers: playerIds.filter((id) => !before.has(id)).length,
    milesDue:
      milesDone +
      miles.open.reduce(
        (sum, { gameIds: open }) =>
          sum + open.filter((id) => gameIds.has(id)).length,
        0,
      ),
    milesDone,
    peakDay: peak
      ? {
          label: new Date(peak[0])
            .toLocaleDateString("de-DE", {
              weekday: "short",
              day: "numeric",
              month: "long",
            })
            .replace(".", ""),
          games: peak[1],
        }
      : null,
  };
};

const getTeam = ({ teams }: CompetitionDetail, id: string | null) =>
  teams.find((team) => team.id === id);

const getTournament = ({ competitions, games }: StatsData, year: number) => {
  const detail = competitions.find(
    ({ competition }) =>
      competition.type === "tournament" &&
      competition.isRanked &&
      competition.startsAt?.getFullYear() === year,
  );
  const champion =
    detail && getTeam(detail, getStandings(detail, games).ranking[0] ?? null);
  if (!champion) return null;
  const played = games.filter(
    ({ competitionId }) => competitionId === detail.competition.id,
  );
  const stages = detail.stages
    .filter(
      ({ type, name }) => type === "ko" && name !== THIRD_PLACE_STAGE_NAME,
    )
    .slice(-3);
  const final = played.find(
    ({ matchupId }) => matchupId === stages.at(-1)?.matchups[0]?.id,
  );
  type Match = NonNullable<
    Wrapped["tournament"]
  >["rounds"][number]["matches"][number];
  return {
    name: detail.competition.name,
    slug: detail.competition.slug,
    teams: detail.teams.length,
    games: played.length,
    champion: { name: champion.name, players: champion.players },
    final: final?.hasScores
      ? {
          score: [final.sides[0].score, final.sides[1].score]
            .sort((a, b) => b - a)
            .join(":"),
          minutes: final.durationMinutes && Math.round(final.durationMinutes),
        }
      : null,
    rounds: stages.map(({ name, matchups }) => ({
      name,
      matches: matchups.map(({ id, team1Id, team2Id }) => {
        const game = played.find(({ matchupId }) => matchupId === id);
        const match = [team1Id, team2Id].map((teamId) => {
          const side =
            game?.sides.findIndex(({ teamId: other }) => other === teamId) ??
            -1;
          return {
            name: getTeam(detail, teamId)?.name ?? "",
            score: game?.hasScores ? (game.sides[side]?.score ?? null) : null,
            hasWon: side >= 0 && getWinner(game!) === side,
          };
        });
        return (match[1]!.hasWon ? match.reverse() : match) as Match;
      }),
    })),
  };
};

// Die 1. Liga, deren Finale im Jahr entschieden wurde
const getLeague = ({ competitions, games }: StatsData, year: number) => {
  for (const detail of competitions) {
    const { type, division, season, id } = detail.competition;
    if (type !== "league" || division !== 1 || !season) continue;
    const { ranking, tables, matchups } = getStandings(detail, games);
    const last = games.findLast(({ competitionId }) => competitionId === id);
    if (!ranking.length || !last || !isInYear(last.time, year)) continue;
    const getLeagueTeam = (teamId: string | null) => {
      const team = getTeam(detail, teamId);
      return { name: team?.name ?? "", logoId: team?.logoId ?? null };
    };
    const series = detail.stages
      .filter(
        ({ type: stageType, name }) =>
          stageType === "final_four" && name !== THIRD_PLACE_STAGE_NAME,
      )
      .map(({ name, matchups: pairings }) => ({
        isFinal: name === FINAL_STAGE_NAME,
        boxes: pairings.map(({ id: matchupId, team1Id, team2Id }) => {
          const { wins, winnerTeamId } = matchups.find(
            (result) => result.matchupId === matchupId,
          )!;
          const sides = [
            { ...getLeagueTeam(team1Id), wins: wins[0] },
            { ...getLeagueTeam(team2Id), wins: wins[1] },
          ];
          if (winnerTeamId === team2Id) sides.reverse();
          return { winner: sides[0]!, loser: sides[1]! };
        }),
      }));
    const rows = tables[0]!.rows;
    return {
      championId: ranking[0]!,
      championPlayerIds: getTeam(detail, ranking[0]!)!.players.map(
        (player) => player.id,
      ),
      slide: {
        season: season.slice(2).replace("-", "/"),
        table: rows.slice(0, 6).map((row) => ({
          ...getLeagueTeam(row.teamId),
          place: row.place,
          games: row.games,
          wins: row.wins,
          difference: row.hits - row.hitsAgainst,
        })),
        semis: series
          .filter(({ isFinal }) => !isFinal)
          .flatMap(({ boxes }) => boxes),
        final: series.find(({ isFinal }) => isFinal)!.boxes[0]!,
        championPlace:
          rows.findIndex(({ teamId }) => teamId === ranking[0]) + 1,
      },
    };
  }
  return null;
};

// Weltrangliste am Jahresanfang, am Ende jedes Monats und jeder Woche
const getSnapshots = ({ playerElo }: StatsData, year: number, now: number) => {
  const entries = [...playerElo.values()];
  const take = (time: number) => ({
    ranks: getEloRanks(entries, time),
    ratings: new Map(
      entries.flatMap((entry) => {
        const state = getEloStateAt(entry, time);
        return state ? [[entry.key, state.rating] as const] : [];
      }),
    ),
  });
  const start = new Date(year, 0, 1).getTime();
  const end = Math.min(new Date(year + 1, 0, 1).getTime() - 1, now);
  const months = Array.from({ length: 12 }, (_, month) =>
    new Date(year, month, 1).getTime() > now
      ? null
      : take(Math.min(new Date(year, month + 1, 1).getTime() - 1, now)),
  );
  const leaders = new Map<string, number>();
  for (let time = start; time < end; time += 7 * DAY_MS) {
    const leader = [
      ...getEloRanks(entries, Math.min(time + 7 * DAY_MS - 1, end)),
    ].find(([, rank]) => rank === 1)?.[0];
    if (leader) count(leaders, leader);
  }
  return {
    before: take(start - 1),
    months,
    final: take(end),
    leaders,
    lastMonth: months.findLastIndex(Boolean),
  };
};
type Snapshots = ReturnType<typeof getSnapshots>;

const getWrappedRanking = (
  data: StatsData,
  { before, months, final, leaders, lastMonth }: Snapshots,
): Wrapped["ranking"] => {
  const rows = [...final.ranks].map(([id, rank]) => ({
    player: getPlayer(data, id),
    rating: final.ratings.get(id)!,
    rank,
    januaryRank: months[0]?.ranks.get(id) ?? null,
    ranks: months.map((month) => month?.ranks.get(id) ?? null),
  }));
  if (!rows.length) return null;
  const riser = rows
    .map(({ player, rank, januaryRank }) => ({
      player,
      gain: (januaryRank ?? rank) - rank,
    }))
    .sort((a, b) => b.gain - a.gain)[0]!;
  const jump = [...final.ratings]
    .map(([id, rating]) => ({
      id,
      gain: rating - (before.ratings.get(id) ?? ELO_START),
    }))
    .sort((a, b) => b.gain - a.gain)[0]!;
  const leader = getMax(leaders);
  return {
    lastMonth,
    top: rows.slice(0, 5),
    riser: riser.gain > 0 ? riser : null,
    jump:
      jump.gain > 0
        ? { player: getPlayer(data, jump.id), gain: jump.gain }
        : null,
    longestLeader: leader
      ? { player: getPlayer(data, leader[0]), weeks: leader[1] }
      : null,
  };
};

// Bestmarken aller Zeiten
const getWrappedRecords = (data: StatsData): Wrapped["records"] => {
  const totals = [
    ...getEntries(data.games.filter(({ isRanked }) => isRanked)),
  ].map(([id, entries]) => ({
    id,
    wins: entries.filter(({ hasWon }) => hasWon).length,
    hits: Math.round(entries.reduce((sum, { hits }) => sum + hits, 0)),
  }));
  const histories = getRecordHistories(data);
  const getBest = (key: "wins" | "hits") => {
    const best = totals.toSorted((a, b) => b[key] - a[key])[0];
    return { id: best?.id, value: best?.[key] ?? 0 };
  };
  const getRecord = (key: "most-games" | "win-streak" | "losing-streak") => ({
    id: histories[key].reigns.at(-1)?.holderIds[0],
    value: histories[key].best,
  });
  const records = {
    games: getRecord("most-games"),
    wins: getBest("wins"),
    hits: getBest("hits"),
    winStreak: getRecord("win-streak"),
    losingStreak: getRecord("losing-streak"),
  };
  return (Object.keys(records) as (keyof typeof records)[]).flatMap((key) => {
    const { id, value } = records[key];
    return id && value ? [{ key, player: getPlayer(data, id), value }] : [];
  });
};

const create = (data: StatsData, year: number, now: number) => {
  const games = data.games.filter(
    ({ isRanked, time }) => isRanked && time && isInYear(time, year),
  );
  const entries = getEntries(games);
  const metrics = new Map(
    [...entries].map(([id, list]) => [id, getMetrics(id, list, data)]),
  );
  const snapshots = getSnapshots(data, year, now);
  const league = getLeague(data, year);
  const getTeamName = (id: string) =>
    data.competitions
      .filter(({ competition }) => competition.type === "league")
      .sort((a, b) =>
        b.competition.season!.localeCompare(a.competition.season!),
      )
      .flatMap(({ teams }) => teams)
      .find(({ players }) => players.some((player) => player.id === id))
      ?.name ?? null;
  const slides: Wrapped = {
    year,
    numbers: getNumbers(data, games, [...entries.keys()], year),
    tournament: getTournament(data, year),
    league: league?.slide ?? null,
    ranking: getWrappedRanking(data, snapshots),
    records: getWrappedRecords(data),
    players: [...metrics.values()]
      .map(({ id, games: gameCount }) => ({
        ...getPlayer(data, id),
        gameCount,
        teamName: getTeamName(id),
      }))
      .sort(
        (a, b) =>
          b.gameCount - a.gameCount || a.name.localeCompare(b.name, "de"),
      ),
  };
  return {
    slides,
    entries,
    metrics,
    snapshots,
    leagueChampionIds: league?.championPlayerIds ?? [],
  };
};
type YearData = ReturnType<typeof create>;

// Rechnet je Datenstand einmal
const cache = new WeakMap<StatsData, Map<number, YearData>>();
const getYear = (data: StatsData, year: number) => {
  if (!cache.has(data)) cache.set(data, new Map());
  const years = cache.get(data)!;
  if (!years.has(year)) years.set(year, create(data, year, Date.now()));
  const result = years.get(year)!;
  if (!result.entries.size)
    throw new ApiError(404, "Für dieses Jahr gibt es kein Wrapped");
  return result;
};

export const getWrapped = (data: StatsData, year: number): Wrapped =>
  getYear(data, year).slides;

// ─── Spielertyp ───

const getPercentile = (value: number, values: number[]) =>
  values.length <= 1
    ? 100
    : Math.round(
        (values.filter((other) => other < value).length / (values.length - 1)) *
          100,
      );

type Text = NonNullable<WrappedPlayer["type"]>["sentence"];
// sentence`Du hast ${'33 Spiele'} gemacht`: Eingesetztes steht fett
const sentence = (
  strings: TemplateStringsArray,
  ...bold: (string | number)[]
): Text =>
  strings
    .flatMap((text, index) => [
      { text, isBold: false },
      ...(index < bold.length
        ? [{ text: String(bold[index]), isBold: true }]
        : []),
    ])
    .filter(({ text }) => text);

const getTitles = (
  { slides, leagueChampionIds, snapshots }: YearData,
  id: string,
) => ({
  open: !!slides.tournament?.champion.players.some(
    (player) => player.id === id,
  ),
  league: leagueChampionIds.includes(id),
  rank: snapshots.final.ranks.get(id) === 1,
});

const getLegendSentence = ({
  open,
  league,
  rank,
}: ReturnType<typeof getTitles>): Text => {
  const parts = [
    ...(open ? [sentence`${"BiPo Open"} gewonnen`] : []),
    ...(league ? [sentence`${"Liga-Meister"} geworden`] : []),
    ...(rank ? [sentence`${"Platz 1"} der Weltrangliste`] : []),
  ];
  const plain = (text: string) => ({ text, isBold: false });
  return [
    plain(
      `${parts.length === 3 ? "Alle drei großen" : "Zwei der drei großen"} Titel in einem Jahr: `,
    ),
    ...parts.flatMap((part, index) => [
      ...(index ? [plain(index === parts.length - 1 ? " und " : ", ")] : []),
      ...part,
    ]),
    plain(
      parts.length === 3
        ? ". Mehr geht nicht."
        : ". Das schaffen die wenigsten.",
    ),
  ];
};

const getType = (
  data: StatsData,
  yearData: YearData,
  me: Metrics,
): WrappedPlayer["type"] => {
  if (me.games < MIN_GAMES_FOR_TYPE) return null;
  const pool = [...yearData.metrics.values()].filter(
    ({ games }) => games >= MIN_GAMES_FOR_TYPE,
  );
  const strict = pool.filter(({ games }) => games >= MIN_GAMES_STRICT);
  const averageGames =
    pool.reduce((sum, { games }) => sum + games, 0) / pool.length;
  const { year } = yearData.slides;

  const getCardValue = (pick: (metrics: Metrics) => number) =>
    Math.min(99, Math.max(1, getPercentile(pick(me), pool.map(pick))));
  const card: WrappedCard = {
    games: getCardValue(({ games }) => games),
    elo: getCardValue(
      ({ id }) => yearData.snapshots.final.ratings.get(id) ?? ELO_START,
    ),
    wins: getCardValue(({ winrate }) => winrate),
    hits: getCardValue(({ averageHits }) => averageHits),
    clutch: getCardValue(({ clutchRate }) => clutchRate),
    partner: getCardValue(({ partnerCount, games }) => partnerCount / games),
  };

  const titles = getTitles(yearData, me.id);
  if ([titles.open, titles.league, titles.rank].filter(Boolean).length >= 2)
    return { key: "legend", sentence: getLegendSentence(titles), card };
  if (me.games >= 100 && me.winrate >= 0.75)
    return {
      key: "dominator",
      sentence: sentence`Am Tisch gegen dich? Lieber nicht. ${percentText(me.winrate)} Siegquote bei ${`${me.games} Spielen in ${year}`}, so dominant ist kaum jemand.`,
      card,
    };

  // Sonst der staerkste Wert im Vergleich zu allen, die fuer den Typ zaehlen
  const candidates: { key: WrappedTypeKey; score: number; sentence: Text }[] =
    [];
  const add = (
    key: WrappedTypeKey,
    eligible: Metrics[],
    pick: (metrics: Metrics) => number,
    isPossible: boolean,
    getText: (percentile: number) => Text,
  ) => {
    if (!isPossible || !eligible.includes(me)) return;
    const score = getPercentile(pick(me), eligible.map(pick));
    candidates.push({ key, score, sentence: getText(score) });
  };
  const getGap = ({ competitiveWinrate, openWinrate }: Metrics) =>
    competitiveWinrate - openWinrate;
  const plural = (value: number, one: string, many: string) =>
    `${value} ${value === 1 ? one : many}`;
  add(
    "broom",
    strict,
    ({ shutouts, games }) => shutouts / games,
    me.shutouts > 0,
    () =>
      sentence`Du kehrst den Tisch leer. ${plural(me.shutouts, "Sieg", "Siege")} zu null, der Gegner hat keinen einzigen Becher getroffen.`,
  );
  add(
    "comeback",
    pool,
    ({ comebacks, games }) => comebacks / games,
    me.comebacks > 0,
    () =>
      sentence`Abgeschrieben? Niemals. ${plural(me.comebacks, "Spiel", "Spiele")} hast du nach Rückstand noch gedreht.`,
  );
  add(
    "fox",
    pool.filter(
      ({ competitiveGames, openGames }) => competitiveGames >= 10 && openGames,
    ),
    getGap,
    getGap(me) > 0,
    () =>
      sentence`Wenn es zählt, bist du da. In Liga, Pokal und Turnier gewinnst du ${percentText(me.competitiveWinrate)}, im offenen Spiel nur ${percentText(me.openWinrate)}.`,
  );
  add(
    "sniper",
    strict,
    ({ averageHits }) => averageHits,
    true,
    (score) =>
      sentence`Wenn du wirfst, wird getrunken. Im Schnitt ${`${me.averageHits.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Treffer`} pro Spiel, besser als ${`${score} %`} aller Spieler.`,
  );
  add(
    "inseparable",
    strict,
    ({ partner, games }) => (partner?.games ?? 0) / games,
    !!me.partner,
    () =>
      sentence`Du und ${getPlayer(data, me.partner!.id).name}, das ist eine feste Größe. ${percentText(me.partner!.games / me.games)} deiner Spiele habt ihr zusammen gespielt.`,
  );
  add(
    "teamplayer",
    strict,
    ({ partnerCount, games }) => partnerCount / games,
    me.partnerCount > 1,
    () =>
      sentence`Mit dir kann einfach jeder. ${`${me.partnerCount} verschiedene Partner`} in ${me.games} Spielen, so viele wie bei kaum jemandem.`,
  );
  add(
    "marathon",
    pool,
    ({ games }) => games,
    me.games >= averageGames,
    (score) =>
      sentence`Kein Abend ohne dich. Du hast ${`${me.games} Spiele`} gemacht, mehr als ${`${score} %`} aller Spieler.`,
  );
  add(
    "opportunist",
    pool.filter(({ games }) => games < averageGames),
    ({ winrate }) => winrate,
    true,
    () =>
      sentence`Selten da, aber wenn, dann richtig. Nur ${`${me.games} Spiele`}, davon aber ${percentText(me.winrate)} gewonnen.`,
  );
  add(
    "nightOwl",
    strict,
    ({ nightShare }) => nightShare,
    me.nightShare > 0,
    () =>
      sentence`Je später der Abend, desto besser dein Wurf. ${percentText(me.nightShare)} deiner Spiele liefen nach 22 Uhr.`,
  );
  add(
    "unlucky",
    strict,
    ({ oneCupLosses, games }) => oneCupLosses / games,
    me.oneCupLosses > 0,
    () =>
      sentence`So knapp, und das immer wieder. ${plural(me.oneCupLosses, "Niederlage", "Niederlagen")} mit nur einem Becher Unterschied. Nächstes Jahr fällt der Becher!`,
  );

  const [best] = candidates.sort(
    (a, b) =>
      b.score - a.score ||
      WRAPPED_TYPE_KEYS.indexOf(a.key) - WRAPPED_TYPE_KEYS.indexOf(b.key),
  );
  return best ? { key: best.key, sentence: best.sentence, card } : null;
};

// ─── Folien eines Spielers ───

const getCalendar = (entries: Entry[], year: number) => {
  const nights = new Map<number, number>(),
    months = new Map<number, number>(),
    weekdays = new Map<number, number>();
  for (const {
    game: { time },
  } of entries) {
    const night = new Date(getNight(time));
    count(nights, night.getTime());
    count(months, night.getMonth());
    count(weekdays, night.getDay());
  }
  const offset = (new Date(year, 0, 1).getDay() + 6) % 7;
  const days = [...nights.keys()].sort((a, b) => a - b);
  let run = 0,
    dayStreak = 0;
  days.forEach((day, index) => {
    run =
      index && Math.round((day - days[index - 1]!) / DAY_MS) === 1
        ? run + 1
        : 1;
    dayStreak = Math.max(dayStreak, run);
  });
  return {
    days: days.length,
    dayStreak,
    heatmap: Array.from(
      {
        length:
          Math.ceil(
            (offset + (new Date(year, 1, 29).getMonth() === 1 ? 366 : 365)) / 7,
          ) * 7,
      },
      (_, index) => {
        const date = new Date(year, 0, 1 - offset + index);
        return date.getFullYear() === year
          ? (nights.get(date.getTime()) ?? 0)
          : -1;
      },
    ),
    activeMonth: getMax(months)![0],
    favoriteWeekday: getMax(weekdays)![0],
  };
};

const getRivals = (data: StatsData, entries: Entry[]) => {
  const rivals = new Map<
    string,
    { ids: string[]; wins: number; losses: number }
  >();
  for (const { game, side, hasWon } of entries) {
    const ids = getOpponentIds(game, side);
    if (!ids.length || getWinner(game) === null) continue;
    const rival = rivals.get(ids.join()) ?? { ids, wins: 0, losses: 0 };
    if (hasWon) rival.wins++;
    else rival.losses++;
    rivals.set(ids.join(), rival);
  }
  const list = [...rivals.values()]
    .filter(({ wins, losses }) => wins + losses >= MIN_RIVAL_GAMES)
    .map(({ ids, wins, losses }) => ({
      players: ids.map((id) => getPlayer(data, id)),
      wins,
      losses,
    }));
  const getBest = (a: "wins" | "losses", b: "wins" | "losses") =>
    list
      .filter((rival) => rival[a] > rival[b])
      .sort((x, y) => y[a] - y[b] - (x[a] - x[b]) || y[a] - x[a])[0] ?? null;
  return {
    favoriteOpponent: getBest("wins", "losses"),
    nemesis: getBest("losses", "wins"),
  };
};
const getOpponentIds = ({ sides }: StatGame, side: 0 | 1) =>
  [
    ...new Set(sides[side ? 0 : 1].players.flatMap(({ id }) => id ?? [])),
  ].sort();

const RECORD_TITLES: Partial<
  Record<Wrapped["records"][number]["key"], string>
> = {
  games: "meiste Spiele",
  wins: "meiste Siege",
  hits: "meiste Treffer",
  winStreak: "längste Siegesserie",
};

export const getWrappedPlayer = (
  data: StatsData,
  year: number,
  slug: string,
): WrappedPlayer => {
  const yearData = getYear(data, year);
  const { slides, snapshots } = yearData;
  const player = findPlayer(data, slug);
  const { id } = player;
  const entries = yearData.entries.get(id);
  const metrics = yearData.metrics.get(id);
  if (!entries || !metrics)
    throw new ApiError(404, `${player.name} hat ${year} nicht gespielt`);

  let run = 0,
    bestStreak = 0;
  for (const { hasWon } of entries)
    bestStreak = Math.max(bestStreak, (run = hasWon ? run + 1 : 0));
  const maxHits = Math.max(
    0,
    ...entries.filter(({ game }) => game.hasPlayerHits).map(({ hits }) => hits),
  );
  const biggest = entries
    .filter(({ game, hasWon }) => hasWon && game.hasScores)
    .sort((a, b) => b.own - b.other - (a.own - a.other))[0];

  const ratings = snapshots.months.map(
    (month) => month?.ratings.get(id) ?? null,
  );
  const end = snapshots.final.ratings.get(id);
  const rank = snapshots.final.ranks.get(id) ?? null;
  const gameIds = new Set(entries.map(({ game }) => game.id));
  const miles = getMiles(data);
  const runs = miles.runs.filter(
    (entry) =>
      entry.player.id === id && entry.gameId && gameIds.has(entry.gameId),
  );

  const titles = getTitles(yearData, id);
  const achievements = [
    ...(titles.open
      ? [
          {
            icon: "🏆",
            text: `Sieger ${slides.tournament!.name.replace(/^Weck /, "")}`,
            isGold: true,
          },
        ]
      : []),
    ...(titles.league
      ? [
          {
            icon: "🏆",
            text: `Meister BiPo League ${slides.league!.season}`,
            isGold: true,
          },
        ]
      : []),
    ...(rank === 1
      ? [{ icon: "👑", text: "Platz 1 der Weltrangliste", isGold: true }]
      : []),
    ...slides.records
      .filter((record) => record.player.id === id && RECORD_TITLES[record.key])
      .map(({ key }) => ({
        icon: "📜",
        text: `Rekord: ${RECORD_TITLES[key]} aller Zeiten`,
        isGold: false,
      })),
    ...(rank && rank > 1 && rank <= 10
      ? [{ icon: "🌍", text: `Platz ${rank} der Weltrangliste`, isGold: false }]
      : []),
    ...(bestStreak >= 3
      ? [{ icon: "🔥", text: `${bestStreak} Siege am Stück`, isGold: false }]
      : []),
    ...(maxHits
      ? [
          {
            icon: "🎯",
            text: `${maxHits.toLocaleString("de-DE")} Treffer in einem Spiel`,
            isGold: false,
          },
        ]
      : []),
  ];

  return {
    player,
    games: metrics.games,
    wins: metrics.wins,
    hits: Math.round(entries.reduce((sum, { hits }) => sum + hits, 0)),
    maxHits,
    bestStreak,
    ...getCalendar(entries, year),
    rank,
    elo:
      end === undefined
        ? null
        : {
            ratings,
            start: snapshots.before.ratings.get(id) ?? ELO_START,
            end,
            januaryRank: snapshots.months[0]?.ranks.get(id) ?? null,
          },
    biggestWin: biggest
      ? {
          score: `${biggest.own.toLocaleString("de-DE")}:${biggest.other.toLocaleString("de-DE")}`,
          players: getOpponentIds(biggest.game, biggest.side).map((other) =>
            getPlayer(data, other),
          ),
        }
      : null,
    miles: {
      open:
        miles.open
          .find((entry) => entry.player.id === id)
          ?.gameIds.filter((gameId) => gameIds.has(gameId)).length ?? 0,
      done: runs.length,
      doneAt: runs[0]?.completedAt ?? null,
    },
    partner: metrics.partner && {
      player: getPlayer(data, metrics.partner.id),
      games: metrics.partner.games,
      wins: entries.filter(
        ({ game, side, hasWon }) =>
          hasWon &&
          game.sides[side].players.some(
            (other) => other.id === metrics.partner!.id,
          ),
      ).length,
    },
    ...getRivals(data, entries),
    type: getType(data, yearData, metrics),
    achievements: achievements.slice(0, 3),
  };
};
