import type { Db } from "../index";
import seasons from "./league-seasons.json";
import type { LegacyData, LegacyGame } from "./legacy";
import { getPlayerKey, normalize } from "@bipo/shared";

// Vergleicht alt und neu. Die alte Seite wird direkt aus dem Abzug gezaehlt, nicht ueber transform.ts:
// Sonst wuerde ein Fehler dort auf beiden Seiten gleich aussehen.

const SKIPPED = "Weck BiPo Open 2026 Test";
type Stats = { games: number; wins: number; hits: number };

const legacyStats = (data: LegacyData) => {
  const stats = new Map<string, Stats>();
  const add = (name: string, won: boolean, hits: number) => {
    const key = getPlayerKey(name);
    if (!key) return;
    const entry = stats.get(key) ?? { games: 0, wins: 0, hits: 0 };
    stats.set(key, {
      games: entry.games + 1,
      wins: entry.wins + (won ? 1 : 0),
      hits: entry.hits + hits,
    });
  };
  const addGame = (game: LegacyGame, toPlayer = (name: string) => name) => {
    const scores = [game.team1, game.team2].map((team) =>
      team.players.reduce((sum, player) => sum + player.score, 0),
    );
    [game.team1, game.team2].forEach((team, side) =>
      team.players.forEach((player) =>
        add(
          toPlayer(player.name),
          scores[side]! > scores[1 - side]!,
          player.score,
        ),
      ),
    );
  };
  data.openGames.forEach((game) => addGame(game));
  data.leagueGames.forEach((game) => {
    const teams = seasons
      .find((season) => season.slug === (game.season ?? "2025-26"))!
      .divisions.flatMap((division) => division.teams);
    addGame(
      game,
      (name) =>
        teams.find((team) => normalize(team.teamName) === normalize(name))!
          .playerName,
    );
  });
  for (const tournament of data.tournaments.filter(
    (entry) => entry.name !== SKIPPED,
  )) {
    for (const match of [
      ...tournament.groupPhase.matches,
      ...tournament.koPhase.matches,
    ].flat()) {
      const { result } = match;
      if (!result) continue;
      const hits = [
        [result.team1Player1Score, result.team1Player2Score],
        [result.team2Player1Score, result.team2Player2Score],
      ];
      const scores = [result.team1Score, result.team2Score];
      [match.team1ID, match.team2ID].forEach((teamId, side) =>
        tournament.teams
          .find((team) => team._id === teamId)!
          .players.forEach((player, index) =>
            add(
              player,
              scores[side]! > scores[1 - side]!,
              hits[side]![index] ?? 0,
            ),
          ),
      );
    }
  }
  return stats;
};

const legacyChampions = (data: LegacyData) =>
  new Map(
    data.tournaments
      .filter((entry) => entry.name !== SKIPPED)
      .map((tournament) => {
        const final = tournament.koPhase.matches.at(-1)?.[0];
        const winnerId =
          final?.result &&
          (final.result.team1Score > final.result.team2Score
            ? final.team1ID
            : final.team2ID);
        return [
          tournament.name,
          tournament.teams.find((team) => team._id === winnerId)?.name.trim() ??
            null,
        ];
      }),
  );

export const report = async (db: Db, data: LegacyData): Promise<string[]> => {
  const problems: string[] = [];
  const compare = (label: string, before: unknown, after: unknown) => {
    const [a, b] = [JSON.stringify(before), JSON.stringify(after)];
    if (a !== b) problems.push(`${label}: alt ${a}, neu ${b}`);
  };

  const playedMatches = data.tournaments
    .filter((entry) => entry.name !== SKIPPED)
    .flatMap((entry) =>
      [...entry.groupPhase.matches, ...entry.koPhase.matches].flat(),
    )
    .filter((match) => match.result);
  const count = (type: "tournament" | "league" | "cup") =>
    db.game.count({ where: { stage: { competition: { type } } } });
  compare("Turnierspiele", playedMatches.length, await count("tournament"));
  compare(
    "Liga-Spiele",
    data.leagueGames.filter((game) => !game.cupId).length,
    await count("league"),
  );
  compare(
    "Pokalspiele",
    data.leagueGames.filter((game) => game.cupId).length,
    await count("cup"),
  );
  compare(
    "Offene Spiele",
    data.openGames.length,
    await db.game.count({ where: { stageId: null } }),
  );

  const allGames = [...data.openGames, ...data.leagueGames];
  compare(
    "Wuerfe",
    allGames.reduce((sum, game) => sum + (game.turns?.length ?? 0), 0),
    await db.gameEvent.count({ where: { position: { not: null } } }),
  );
  compare(
    "Ereignisse",
    allGames.reduce((sum, game) => sum + (game.events?.length ?? 0), 0),
    await db.gameEvent.count({ where: { position: null } }),
  );
  compare("Shots", data.shots.length, await db.shot.count());

  // Spiele, Siege und Treffer je Spieler
  const rows = await db.$queryRaw<
    { name: string; games: number; wins: number; hits: number }[]
  >`
        SELECT p.name, count(*)::int AS games, (count(*) FILTER (WHERE own.score > other.score))::int AS wins, coalesce(sum(gp.score), 0)::float AS hits
        FROM game_players gp
        JOIN players p ON p.id = gp.player_id
        JOIN game_sides own ON own.game_id = gp.game_id AND own.side = gp.side
        JOIN game_sides other ON other.game_id = gp.game_id AND other.side = 1 - gp.side
        GROUP BY p.id`;
  const after = new Map(
    rows.map(({ name, games, wins, hits }) => [
      normalize(name),
      { games, wins, hits },
    ]),
  );
  const before = legacyStats(data);
  const round = (stats: Stats | undefined) =>
    stats && { ...stats, hits: Math.round(stats.hits * 100) / 100 };
  for (const name of new Set([...before.keys(), ...after.keys()]))
    compare(`Spieler ${name}`, round(before.get(name)), round(after.get(name)));

  // Turniersieger
  const winners = await db.$queryRaw<{ competition: string; team: string }[]>`
        SELECT c.name AS competition, t.name AS team
        FROM competitions c
        JOIN stages s ON s.competition_id = c.id AND s.name = 'Finale'
        JOIN games g ON g.stage_id = s.id
        JOIN game_sides own ON own.game_id = g.id
        JOIN game_sides other ON other.game_id = g.id AND other.side = 1 - own.side AND own.score > other.score
        JOIN teams t ON t.id = own.team_id
        WHERE c.type = 'tournament'`;
  const champions = new Map(winners.map((row) => [row.competition, row.team]));
  for (const [name, champion] of legacyChampions(data))
    compare(`Sieger ${name}`, champion, champions.get(name) ?? null);

  return problems;
};
