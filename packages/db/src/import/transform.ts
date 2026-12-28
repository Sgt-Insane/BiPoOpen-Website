import {
  cupSettingsSchema,
  DEFAULT_PLACE_RADIUS,
  FINAL_FOUR_BEST_OF,
  FINAL_STAGE_NAME,
  findPlace,
  gameEventSchema,
  getKoRoundName,
  getKoRounds,
  getPlayerKey,
  getPlayerName,
  leagueSettingsSchema,
  normalize,
  THIRD_PLACE_STAGE_NAME,
  toSlug,
  tournamentSettingsSchema,
  type GameEvent,
} from "@bipo/shared";
import type { Prisma, StageType } from "../generated/client";
import fixedPlacesJson from "./fixed-places.json";
import seasons from "./league-seasons.json";
import mileRunsJson from "./mile-runs.json";
import type {
  LegacyData,
  LegacyGame,
  LegacyLocation,
  LegacySide,
  LegacyTournament,
  LegacyTournamentMatch,
} from "./legacy";
import { stableId } from "./stableId";

// Baut aus den alten Daten die Zeilen der neuen Tabellen. Rechnet nur, liest und schreibt nichts.

// Nur diese Turniere zaehlen heute fuer Profile, Elo und Rekorde (alt: BIPO_OPEN_TOURNAMENT_DATE_MAP)
const RANKED_TOURNAMENTS = ["2020", "2022", "2023", "2024", "2025", "2026"].map(
  (year) => `Weck BiPo Open ${year}`,
);
// Von den Plakaten, 2025 nach den Fotos. Ohne bekannte Uhrzeit (2020, 2023, 2025) gilt 14 Uhr
const TOURNAMENT_STARTS: Record<string, string> = {
  "Weck BiPo Open 2020": "2020-10-24T14:00+02:00",
  "Weck BiPo Open 2021": "2021-07-03T16:00+02:00",
  "Weck BiPo Open 2022": "2022-05-14T15:30+02:00",
  "Weck BiPo Open 2023": "2023-06-02T14:00+02:00",
  "Weck BiPo Open 2024": "2024-06-29T14:00+02:00",
  "Weck BiPo Open 2025": "2025-06-28T14:00+02:00",
  "Weck BiPo Open 2026": "2026-07-11T14:00+02:00",
};
const NEXT_TOURNAMENT = {
  name: "Weck BiPo Open 2027",
  startsAt: "2027-06-26T14:00+02:00",
};
// Nur der Sieger ist erfasst, alle Spiele stehen als 10:0 drin
const WINNER_ONLY_TOURNAMENTS = ["Weck BiPo Open 2020"];
// Turnierspiele hatten keinen Ort. Das BiPo Open findet immer im Stammhaus statt
const BIPO_OPEN = /^Weck BiPo Open \d{4}$/;
const BIPO_OPEN_PLACE = "Stammhaus";
// Die Hausnummer fehlt in OpenStreetMap, der Punkt liegt mitten auf der Strasse
const TOURNAMENT_PLACES: Record<string, LegacyLocation> = {
  "Kirmes 2023": {
    name: "Burgweg 30",
    address: "33378 Rheda-Wiedenbrück",
    lat: 51.82676,
    lng: 8.32328,
  },
};
export const SKIPPED_TOURNAMENTS = ["Weck BiPo Open 2026 Test"];

// Alte Liga-Spiele ohne Angabe gehoeren zur ersten Saison
const LEGACY_SEASON = "2025-26";
const LEGACY_LEAGUE = 1;

export type Rows = {
  players: Prisma.PlayerCreateManyInput[];
  teams: Prisma.TeamCreateManyInput[];
  teamMembers: Prisma.TeamMemberCreateManyInput[];
  competitions: Prisma.CompetitionCreateManyInput[];
  competitionTeams: Prisma.CompetitionTeamCreateManyInput[];
  stages: Prisma.StageCreateManyInput[];
  stageTeams: Prisma.StageTeamCreateManyInput[];
  matchups: Prisma.MatchupCreateManyInput[];
  locations: Prisma.LocationCreateManyInput[];
  games: Prisma.GameCreateManyInput[];
  gameSides: Prisma.GameSideCreateManyInput[];
  gamePlayers: Prisma.GamePlayerCreateManyInput[];
  gameEvents: Prisma.GameEventCreateManyInput[];
  shots: Prisma.ShotCreateManyInput[];
  mileRuns: Prisma.MileRunCreateManyInput[];
};

export const getTeamId = (name: string, players: string[]) =>
  stableId("team", normalize(name), ...players.map(getPlayerKey).sort());

export const getSideScore = (side: LegacySide) =>
  side.players.reduce((sum, player) => sum + player.score, 0);

const toDate = (time: number | null | undefined) =>
  time ? new Date(time) : null;

const byTime = (a: LegacyGame, b: LegacyGame) => (a.time ?? 0) - (b.time ?? 0);

export const getEvents = (game: LegacyGame): GameEvent[] => {
  const markers = game.events ?? [];
  const toMarker = (marker: (typeof markers)[number]) =>
    gameEventSchema.parse({
      type: marker.kind,
      data: {},
      side: marker.teamIndex,
      position: null,
      time: toDate(marker.time),
    });

  const turns = game.turns ?? [];
  return [
    ...turns.flatMap((turn, index) => [
      // afterTurnIndex: Das Ereignis steht vor dem Wurf mit diesem Index
      ...markers
        .filter((marker) => marker.afterTurnIndex === index)
        .map(toMarker),
      gameEventSchema.parse({
        type: turn.type,
        data: turn.data ?? {},
        side: turn.teamIndex,
        position: turn.playerIndex,
        time: toDate(turn.time),
      }),
    ]),
    ...markers
      .filter((marker) => marker.afterTurnIndex >= turns.length)
      .map(toMarker),
  ];
};

export const transform = (data: LegacyData): Rows => {
  const rows: Rows = {
    players: [],
    teams: [],
    teamMembers: [],
    competitions: [],
    competitionTeams: [],
    stages: [],
    stageTeams: [],
    matchups: [],
    locations: [],
    games: [],
    gameSides: [],
    gamePlayers: [],
    gameEvents: [],
    shots: [],
    mileRuns: [],
  };
  const tournaments = data.tournaments.filter(
    (tournament) => !SKIPPED_TOURNAMENTS.includes(tournament.name),
  );

  // ─── Spieler: Namen, die sich nur in Gross-/Kleinschreibung oder Leerzeichen unterscheiden, sind dieselbe Person ───
  const spellings = new Map<string, Map<string, number>>();
  const countName = (name: string) => {
    const key = getPlayerKey(name);
    if (!key) return;
    const counts = spellings.get(key) ?? new Map<string, number>();
    const spelling = getPlayerName(name);
    counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
    spellings.set(key, counts);
  };
  data.openGames.forEach((game) =>
    [game.team1, game.team2].forEach((side) =>
      side.players.forEach((player) => countName(player.name)),
    ),
  );
  tournaments.forEach((tournament) =>
    tournament.teams.forEach((team) => team.players.forEach(countName)),
  );
  seasons.forEach((season) =>
    season.divisions.forEach((division) =>
      division.teams.forEach((team) => countName(team.playerName)),
    ),
  );
  // Shots aus Ligaspielen stehen teils unter dem Teamnamen
  const leaguePlayers = new Map(
    seasons.flatMap(({ divisions }) =>
      divisions.flatMap(({ teams }) =>
        teams.map(
          (team) => [normalize(team.teamName), team.playerName] as const,
        ),
      ),
    ),
  );
  const getShotName = (name: string) =>
    leaguePlayers.get(normalize(name)) ?? name;
  data.shots.forEach((shot) => countName(getShotName(shot.name)));

  const playerIds = new Map<string, string>();
  const slugs = new Set<string>();
  for (const [key, counts] of spellings) {
    const id = stableId("player", key);
    playerIds.set(key, id);
    // Haeufigste Schreibweise gewinnt
    const [name] = [...counts].sort((a, b) => b[1] - a[1])[0]!;
    // Aehnliche Namen (z.B. "Rene" und "René") koennen verschiedene Personen sein: nicht zusammenlegen, nur die Adresse unterscheiden
    let slug = toSlug(name);
    for (let number = 2; slugs.has(slug); number++)
      slug = `${toSlug(name)}-${number}`;
    slugs.add(slug);
    rows.players.push({ id, name, slug });
  }
  const findPlayer = (name: string) =>
    playerIds.get(getPlayerKey(name)) ?? null;
  const getPlayer = (name: string) => {
    const id = findPlayer(name);
    if (!id) throw new Error(`Spieler fehlt: "${name}"`);
    return id;
  };

  // ─── Teams ───
  const teamIds = new Set<string>();
  const getTeam = (name: string, players: string[], shortName?: string) => {
    const id = getTeamId(name, players);
    if (!teamIds.has(id)) {
      teamIds.add(id);
      rows.teams.push({ id, name: name.trim(), shortName });
      players.forEach((player, position) =>
        rows.teamMembers.push({
          teamId: id,
          position,
          playerId: getPlayer(player),
        }),
      );
    }
    return id;
  };

  // ─── Orte ───
  const fixedPlaces: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    radius?: number;
  }[] = fixedPlacesJson;
  fixedPlaces.forEach((place) =>
    rows.locations.push({
      id: stableId("location", place.name),
      name: place.name,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      isFixed: true,
      radius: place.radius ?? DEFAULT_PLACE_RADIUS,
    }),
  );
  const locationIds = new Set<string>();
  const getLocation = (location: LegacyLocation | null | undefined) => {
    if (!location) return null;
    const fixed = location.approx
      ? undefined
      : findPlace(location, fixedPlaces);
    if (fixed) return stableId("location", fixed.name);
    const id = stableId(
      "location",
      location.name,
      location.address ?? "",
      ...(location.approx ? [] : [location.lat, location.lng]),
      String(!!location.approx),
    );
    if (!locationIds.has(id)) {
      locationIds.add(id);
      rows.locations.push({
        id,
        name: location.name,
        address: location.address,
        lat: location.lat,
        lng: location.lng,
        approx: !!location.approx,
      });
    }
    return id;
  };

  // ─── Gemeinsame Bausteine ───
  const addStage = (
    competitionId: string,
    type: StageType,
    name: string,
    position: number,
    bestOf = 1,
  ) => {
    const id = stableId("stage", competitionId, position);
    rows.stages.push({ id, competitionId, type, name, position, bestOf });
    return id;
  };
  const addMatchup = (
    stageId: string,
    position: number,
    team1Id: string | null,
    team2Id: string | null,
    isBye = false,
  ) => {
    const id = stableId("matchup", stageId, position);
    rows.matchups.push({ id, stageId, position, team1Id, team2Id, isBye });
    return id;
  };

  // Offene, Liga- und Pokalspiele. teams: gesetzt, wenn statt eines Spielers der Teamname gespeichert ist
  const addGame = (
    game: LegacyGame,
    extra: {
      stageId?: string;
      matchupId?: string;
      teams?: [LeagueTeam, LeagueTeam];
    } = {},
  ) => {
    const id = stableId("game", game._id);
    const refereeId = game.referee ? findPlayer(game.referee) : null;
    rows.games.push({
      id,
      stageId: extra.stageId,
      matchupId: extra.matchupId,
      playedAt: toDate(game.time),
      endedAt: toDate(game.endTime),
      locationId: getLocation(game.location),
      refereeId,
      refereeName: refereeId ? null : game.referee,
      cupColors: game.cupColors ?? [],
      createdAt: toDate(game.time) ?? undefined,
    });
    [game.team1, game.team2].forEach((legacySide, side) => {
      const team = extra.teams?.[side];
      rows.gameSides.push({
        gameId: id,
        side,
        teamId: team?.id,
        score: getSideScore(legacySide),
      });
      legacySide.players.forEach((player, position) =>
        rows.gamePlayers.push({
          gameId: id,
          side,
          position,
          playerId: team ? team.playerId : findPlayer(player.name),
          score: player.score,
        }),
      );
    });
    getEvents(game).forEach(
      ({ type, data: eventData, side, position, time }, seq) =>
        rows.gameEvents.push({
          gameId: id,
          seq,
          type,
          side,
          position,
          time,
          data: eventData as Prisma.InputJsonValue,
        }),
    );
  };

  // ─── Turniere ───
  const addTournament = (tournament: LegacyTournament) => {
    const competitionId = stableId("competition", tournament._id);
    const start = TOURNAMENT_STARTS[tournament.name];
    rows.competitions.push({
      id: competitionId,
      type: "tournament",
      name: tournament.name,
      slug: toSlug(tournament.name),
      startsAt: start ? new Date(start) : null,
      isRanked: RANKED_TOURNAMENTS.includes(tournament.name),
      locationId: BIPO_OPEN.test(tournament.name)
        ? stableId("location", BIPO_OPEN_PLACE)
        : getLocation(TOURNAMENT_PLACES[tournament.name]),
      settings: tournamentSettingsSchema.parse({
        groupCount: Number(tournament.settings.fixedGroupAmmount),
        advancingTeamsPerGroup: Number(
          tournament.settings.advancingTeamsPerGroup,
        ),
        trackPlayerShots: tournament.settings.trackPlayerShots,
        hasScores: !WINNER_ONLY_TOURNAMENTS.includes(tournament.name),
      }),
    });

    const teams = new Map(
      tournament.teams.map((team) => [
        team._id,
        { id: getTeam(team.name, team.players), players: team.players },
      ]),
    );
    for (const { id } of teams.values())
      rows.competitionTeams.push({ competitionId, teamId: id });

    const addMatch = (
      stageId: string,
      match: LegacyTournamentMatch,
      position: number,
    ) => {
      const sides = [
        teams.get(match.team1ID ?? ""),
        teams.get(match.team2ID ?? ""),
      ];
      const matchupId = addMatchup(
        stageId,
        position,
        sides[0]?.id ?? null,
        sides[1]?.id ?? null,
      );
      const { result } = match;
      if (!result) return;
      const gameId = stableId("game", match._id);
      rows.games.push({
        id: gameId,
        stageId,
        matchupId,
        playedAt: toDate(match.time),
        cupColors: [],
      });
      const scores = [
        {
          total: result.team1Score,
          players: [result.team1Player1Score, result.team1Player2Score],
        },
        {
          total: result.team2Score,
          players: [result.team2Player1Score, result.team2Player2Score],
        },
      ];
      sides.forEach((team, side) => {
        if (!team)
          throw new Error(
            `${tournament.name}: Ergebnis ohne Team (${match._id})`,
          );
        rows.gameSides.push({
          gameId,
          side,
          teamId: team.id,
          score: scores[side]!.total,
        });
        team.players.forEach((player, index) =>
          rows.gamePlayers.push({
            gameId,
            side,
            position: index,
            playerId: getPlayer(player),
            score: scores[side]!.players[index] ?? null,
          }),
        );
      });
    };

    let position = 0;
    tournament.groupPhase.groups.forEach((group, index) => {
      const stageId = addStage(
        competitionId,
        "group",
        `Gruppe ${String.fromCharCode(65 + index)}`,
        position++,
      );
      group.teams.forEach(({ teamID }, teamPosition) =>
        rows.stageTeams.push({
          stageId,
          teamId: teams.get(teamID)!.id,
          position: teamPosition,
        }),
      );
      (tournament.groupPhase.matches[index] ?? []).forEach(
        (match, matchPosition) => addMatch(stageId, match, matchPosition),
      );
    });
    tournament.koPhase.matches.forEach((round, index) => {
      if (index < tournament.koPhase.matches.length - 1) {
        const stageId = addStage(
          competitionId,
          "ko",
          getKoRoundName(round.length),
          position++,
        );
        round.forEach((match, matchPosition) =>
          addMatch(stageId, match, matchPosition),
        );
        return;
      }
      // Letzte Runde: erst das Finale, dann das Spiel um Platz 3
      const [final, thirdPlace] = round;
      if (thirdPlace)
        addMatch(
          addStage(competitionId, "ko", THIRD_PLACE_STAGE_NAME, position++),
          thirdPlace,
          0,
        );
      if (final)
        addMatch(
          addStage(competitionId, "ko", FINAL_STAGE_NAME, position++),
          final,
          0,
        );
    });
  };
  tournaments.forEach(addTournament);
  // Stand auf der alten Seite nur als Countdown im Code
  rows.competitions.push({
    id: stableId("competition", NEXT_TOURNAMENT.name),
    type: "tournament",
    name: NEXT_TOURNAMENT.name,
    slug: toSlug(NEXT_TOURNAMENT.name),
    startsAt: new Date(NEXT_TOURNAMENT.startsAt),
    isNext: true,
    locationId: stableId("location", BIPO_OPEN_PLACE),
    settings: tournamentSettingsSchema.parse({
      groupCount: 8,
      advancingTeamsPerGroup: 2,
      trackPlayerShots: true,
      hasScores: true,
    }),
  });

  // ─── Liga ───
  type LeagueTeam = { id: string; playerId: string };
  const seasonTeams = new Map<string, Map<string, LeagueTeam>>();
  const getLeagueTeams = (game: LegacyGame, season: string) =>
    [game.team1, game.team2].map((side) => {
      const name = side.players[0]!.name;
      const team = seasonTeams.get(season)?.get(normalize(name));
      if (!team) throw new Error(`Saison ${season}: Team "${name}" fehlt`);
      return team;
    }) as [LeagueTeam, LeagueTeam];

  for (const season of seasons) {
    const teamsByName = new Map<string, LeagueTeam>();
    seasonTeams.set(season.slug, teamsByName);
    for (const division of season.divisions) {
      const competitionId = stableId(
        "competition",
        "league",
        season.slug,
        division.league,
      );
      rows.competitions.push({
        id: competitionId,
        type: "league",
        name: `BiPo League ${season.label}, ${division.label}`,
        slug: `league-${season.slug}-${division.league}`,
        season: season.slug,
        division: division.league,
        settings: leagueSettingsSchema.parse({
          finalFourSeeds: division.hasFinalFour ? division.finalFourSeeds : 0,
          highlightTopSlots: division.highlightTopSlots,
          promotionSlots: division.promotionSlots,
          relegationSlots: division.relegationSlots,
        }),
      });
      const teams = division.teams as {
        teamName: string;
        shortName?: string;
        playerName: string;
        withdrawn?: boolean;
      }[];
      for (const team of teams) {
        const id = getTeam(team.teamName, [team.playerName], team.shortName);
        teamsByName.set(normalize(team.teamName), {
          id,
          playerId: getPlayer(team.playerName),
        });
        rows.competitionTeams.push({
          competitionId,
          teamId: id,
          withdrawn: !!team.withdrawn,
        });
      }

      const seasonStageId = addStage(competitionId, "season", "Hauptrunde", 0);
      const games = data.leagueGames
        .filter(
          (game) =>
            !game.cupId &&
            (game.season ?? LEGACY_SEASON) === season.slug &&
            (game.league ?? LEGACY_LEAGUE) === division.league,
        )
        .sort(byTime);
      const activeCount = teams.filter((team) => !team.withdrawn).length;
      const regularCount = activeCount * (activeCount - 1);
      games.slice(0, regularCount).forEach((game) =>
        addGame(game, {
          stageId: seasonStageId,
          teams: getLeagueTeams(game, season.slug),
        }),
      );

      // Alles nach der Hauptrunde ist Final Four: Die ersten beiden Paarungen sind die Halbfinals.
      // Danach spielen die Sieger das Finale und die Verlierer um Platz 3.
      const seriesByTeams = new Map<string, LegacyGame[]>();
      for (const game of games.slice(regularCount)) {
        const key = getLeagueTeams(game, season.slug)
          .map((team) => team.id)
          .sort()
          .join();
        seriesByTeams.set(key, [...(seriesByTeams.get(key) ?? []), game]);
      }
      const series = [...seriesByTeams.values()];
      if (!division.hasFinalFour) continue;
      if (series.length > 4)
        throw new Error(
          `Saison ${season.slug}: ${series.length} Paarungen im Final Four`,
        );

      const addSeries = (
        stageId: string,
        position: number,
        seriesGames: LegacyGame[],
      ) => {
        const [team1, team2] = getLeagueTeams(seriesGames[0]!, season.slug);
        const matchupId = addMatchup(stageId, position, team1.id, team2.id);
        seriesGames.forEach((game) =>
          addGame(game, {
            stageId,
            matchupId,
            teams: getLeagueTeams(game, season.slug),
          }),
        );
      };
      const getWinner = (seriesGames: LegacyGame[]) => {
        const wins = new Map<string, number>();
        for (const game of seriesGames) {
          const winner = getLeagueTeams(game, season.slug)[
            getSideScore(game.team1) > getSideScore(game.team2) ? 0 : 1
          ];
          wins.set(winner.id, (wins.get(winner.id) ?? 0) + 1);
        }
        return [...wins].find(([, count]) => count >= 2)?.[0];
      };

      // Die Runden gibt es auch schon, bevor sie gespielt werden. Ihre Teams traegt die API nach der Hauptrunde ein
      const [semiFinalId, thirdPlaceId, finalId] = getKoRounds(4).map(
        (round, index) =>
          addStage(
            competitionId,
            "final_four",
            round.name,
            index + 1,
            FINAL_FOUR_BEST_OF,
          ),
      );
      const addSeriesOrEmpty = (
        stageId: string,
        position: number,
        seriesGames: LegacyGame[] | undefined,
      ) =>
        seriesGames
          ? addSeries(stageId, position, seriesGames)
          : void addMatchup(stageId, position, null, null);
      const semiFinals = [series[0], series[1]];
      semiFinals.forEach((seriesGames, index) =>
        addSeriesOrEmpty(semiFinalId!, index, seriesGames),
      );
      const finalists = semiFinals.map(
        (seriesGames) => seriesGames && getWinner(seriesGames),
      );
      const isFinal = (seriesGames: LegacyGame[]) =>
        getLeagueTeams(seriesGames[0]!, season.slug).every((team) =>
          finalists.includes(team.id),
        );
      addSeriesOrEmpty(
        thirdPlaceId!,
        0,
        series.slice(2).find((seriesGames) => !isFinal(seriesGames)),
      );
      addSeriesOrEmpty(finalId!, 0, series.slice(2).find(isFinal));
    }
  }

  // ─── Pokal ───
  for (const cup of data.leagueCups) {
    const competitionId = stableId("competition", cup._id);
    const teams = seasonTeams.get(cup.season);
    const getCupTeam = (name: string) => {
      const team = teams?.get(normalize(name));
      if (!team) throw new Error(`Pokal ${cup.season}: Team "${name}" fehlt`);
      return team;
    };
    rows.competitions.push({
      id: competitionId,
      type: "cup",
      name: `${cup.name} ${cup.season.replace("-", "/")}`,
      slug: `cup-${cup.season}`,
      season: cup.season,
      settings: cupSettingsSchema.parse({}),
    });
    cup.participants.forEach(({ teamName }) =>
      rows.competitionTeams.push({
        competitionId,
        teamId: getCupTeam(teamName).id,
      }),
    );

    const matchups = cup.rounds.map((round, roundIndex) => {
      const stageId = addStage(
        competitionId,
        "cup_round",
        round.name,
        roundIndex,
        round.bestOf,
      );
      const byTeams = new Map(
        round.pairings.map((pairing, index) => {
          const ids = [
            getCupTeam(pairing.team1).id,
            getCupTeam(pairing.team2).id,
          ] as const;
          return [[...ids].sort().join(), addMatchup(stageId, index, ...ids)];
        }),
      );
      round.byes.forEach((team, index) =>
        addMatchup(
          stageId,
          round.pairings.length + index,
          getCupTeam(team).id,
          null,
          true,
        ),
      );
      return { stageId, byTeams };
    });
    data.leagueGames
      .filter((game) => game.cupId === cup._id)
      .sort(byTime)
      .forEach((game) => {
        const gameTeams = getLeagueTeams(game, cup.season);
        const round = matchups[game.cupRound ?? -1];
        const matchupId = round?.byTeams.get(
          gameTeams
            .map((team) => team.id)
            .sort()
            .join(),
        );
        if (!round || !matchupId)
          throw new Error(
            `Pokal ${cup.season}: Spiel ${game._id} passt zu keiner Paarung`,
          );
        addGame(game, { stageId: round.stageId, matchupId, teams: gameTeams });
      });
  }

  data.openGames.forEach((game) => addGame(game));

  // ─── Shots: Das Spiel steht nur ueber seinen Beginn fest ───
  const gamesByTime = new Map(
    [...data.openGames, ...data.leagueGames].map((game) => [
      game.time,
      stableId("game", game._id),
    ]),
  );
  data.shots.forEach((shot) =>
    rows.shots.push({
      id: stableId("shot", shot._id),
      playerId: getPlayer(getShotName(shot.name)),
      gameId: shot.gameTime ? gamesByTime.get(shot.gameTime) : null,
      teamName: shot.teamName,
      opponentName: shot.opponentName,
      reason: shot.reason ?? "airball",
      createdAt: new Date(shot.createdAt),
      drunkAt: toDate(shot.drunkAt),
    }),
  );

  // ─── Gelaufene nackte Meilen: standen im Code der alten Seite ───
  for (const { gameId: legacyId, completedAt } of mileRunsJson.games) {
    const gameId = stableId("game", legacyId);
    for (const { playerId, score } of rows.gamePlayers.filter(
      (player) => player.gameId === gameId,
    ))
      if (playerId && !score)
        rows.mileRuns.push({
          id: stableId("mile", gameId, playerId),
          playerId,
          gameId,
          completedAt: new Date(completedAt),
        });
  }
  for (const { name, completedAt } of mileRunsJson.withoutGame)
    rows.mileRuns.push({
      id: stableId("mile", name, completedAt),
      playerId: getPlayer(name),
      completedAt: new Date(completedAt),
    });

  return rows;
};
