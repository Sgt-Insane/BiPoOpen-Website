import {
  CUP_FINAL_BEST_OF,
  FINAL_FOUR_BEST_OF,
  FINAL_STAGE_NAME,
  getByeCount,
  getCupRoundName,
  getGroupSchedule,
  getKoRounds,
  getPlayerKey,
  getRemainingCupTeams,
  isPowerOfTwo,
  normalize,
  toSlug,
  tournamentSettingsSchema,
  leagueSettingsSchema,
  type CompetitionCreate,
  type CompetitionDetail,
  type CompetitionUpdate,
  type CupRoundInput,
  type GroupsInput,
  type MatchupInput,
  type TeamInput,
} from "@bipo/shared";
import type { Db, Prisma, StageType } from "@bipo/db";
import { ApiError } from "../errors";
import { findOrCreatePlayer } from "../players/service";
import { requireCompetition, withProgress } from "./progress";

type Tx = Prisma.TransactionClient;

type TournamentInput = Pick<
  CompetitionUpdate,
  "startsAt" | "locationId" | "isNext" | "isRegistrationOpen" | "info"
>;
// Prueft die Angaben, die es nur bei Turnieren gibt, und gibt sie fuer die Datenbank zurueck
const toTournamentData = async (
  tx: Tx,
  { startsAt, locationId, isNext, isRegistrationOpen, info }: TournamentInput,
  current?: { startsAt: Date | null; hasStages: boolean },
) => {
  if (
    locationId &&
    !(await tx.location.findUnique({ where: { id: locationId } }))
  )
    throw new ApiError(400, "Diesen Ort gibt es nicht");
  if (isNext && !(startsAt === undefined ? current?.startsAt : startsAt))
    throw new ApiError(400, "Das nächste Turnier braucht Datum und Uhrzeit");
  if (isRegistrationOpen && current?.hasStages)
    throw new ApiError(
      409,
      "Die Gruppen stehen schon fest, die Anmeldung lässt sich nicht mehr öffnen",
    );
  // Es gibt immer nur ein naechstes Turnier
  if (isNext)
    await tx.competition.updateMany({
      where: { isNext: true },
      data: { isNext: false },
    });
  return {
    startsAt,
    locationId,
    isNext,
    isRegistrationOpen,
    info: info === undefined ? undefined : info || null,
  };
};

// Auch ausgeblendete Spiele zaehlen, sie lassen sich wiederherstellen
const requireNoGames = async (
  tx: Tx,
  where: Prisma.GameWhereInput,
  message: string,
) => {
  const games = await tx.game.findMany({ where, select: { deletedAt: true } });
  const hidden = games.filter((game) => game.deletedAt).length;
  if (games.length)
    throw new ApiError(
      409,
      hidden === games.length ? `${message} (${hidden} ausgeblendet)` : message,
    );
};

const addStage = (
  tx: Tx,
  competitionId: string,
  position: number,
  stage: {
    type: StageType;
    name: string;
    bestOf?: number;
    teamIds?: string[];
    matchups?: { team1Id?: string; team2Id?: string; isBye?: boolean }[];
  },
) =>
  tx.stage.create({
    data: {
      competitionId,
      position,
      type: stage.type,
      name: stage.name,
      bestOf: stage.bestOf ?? 1,
      teams: {
        create: stage.teamIds?.map((teamId, index) => ({
          teamId,
          position: index,
        })),
      },
      matchups: {
        create: stage.matchups?.map((matchup, index) => ({
          ...matchup,
          position: index,
        })),
      },
    },
  });

// ─── Wettbewerb ───

export const createCompetition = (db: Db, input: CompetitionCreate) =>
  db.$transaction(async (tx) => {
    const season = input.type === "tournament" ? null : input.season;
    const division = input.type === "league" ? input.division : null;
    const slug =
      input.type === "league"
        ? `league-${season}-${division}`
        : input.type === "cup"
          ? `cup-${season}`
          : toSlug(input.name);
    if (!slug)
      throw new ApiError(
        400,
        "Der Name braucht mindestens einen Buchstaben oder eine Ziffer",
      );
    if (await tx.competition.findUnique({ where: { slug } }))
      throw new ApiError(409, "Diesen Wettbewerb gibt es schon");
    const teamIds = [...new Set(input.teamIds)];
    if (
      (await tx.team.count({ where: { id: { in: teamIds } } })) !==
      teamIds.length
    )
      throw new ApiError(400, "Ein Team gibt es nicht");

    const { id } = await tx.competition.create({
      data: {
        type: input.type,
        name: input.name,
        slug,
        season,
        division,
        isRanked: input.isRanked ?? true,
        ...(input.type === "tournament"
          ? await toTournamentData(tx, input)
          : {}),
        settings: input.type === "cup" ? {} : input.settings,
        teams: { create: teamIds.map((teamId) => ({ teamId })) },
      },
    });
    if (input.type === "league") {
      await addStage(tx, id, 0, { type: "season", name: "Hauptrunde" });
      // Die Teams rutschen nach der Hauptrunde von selbst nach
      const rounds = input.settings.finalFourSeeds
        ? getKoRounds(input.settings.finalFourSeeds)
        : [];
      for (const [index, { name, matchCount }] of rounds.entries())
        await addStage(tx, id, index + 1, {
          type: "final_four",
          name,
          bestOf: FINAL_FOUR_BEST_OF,
          matchups: Array.from({ length: matchCount }, () => ({})),
        });
    }
    return slug;
  });

export const updateCompetition = (
  db: Db,
  id: string,
  input: CompetitionUpdate,
) =>
  db.$transaction(async (tx) => {
    const {
      detail: { competition, stages },
    } = await requireCompetition(tx, id);
    let settings: Prisma.InputJsonValue | undefined;
    if (input.settings) {
      if (competition.type === "cup")
        throw new ApiError(400, "Der Pokal hat keine Einstellungen");
      const parsed = (
        competition.type === "tournament"
          ? tournamentSettingsSchema
          : leagueSettingsSchema
      ).safeParse(input.settings);
      if (!parsed.success)
        throw new ApiError(
          400,
          "Die Einstellungen passen nicht zur Art des Wettbewerbs",
        );
      // Diese Werte stecken im angelegten Spielplan
      const fixedKeys =
        competition.type === "tournament"
          ? ["groupCount", "advancingTeamsPerGroup"]
          : ["finalFourSeeds"];
      const [oldSettings, newSettings] = [
        competition.settings,
        parsed.data,
      ] as Record<string, unknown>[];
      if (
        stages.length &&
        fixedKeys.some((key) => oldSettings![key] !== newSettings![key])
      )
        throw new ApiError(409, "Gruppen und K.o.-Runde stehen schon fest");
      settings = parsed.data;
    }
    const tournamentData =
      competition.type === "tournament"
        ? await toTournamentData(tx, input, {
            startsAt: competition.startsAt,
            hasStages: stages.length > 0,
          })
        : {};
    await tx.competition.update({
      where: { id },
      data: {
        name: input.name,
        isRanked: input.isRanked,
        settings,
        ...tournamentData,
      },
    });
    return competition.slug;
  });

export const deleteCompetition = (db: Db, id: string) =>
  db.$transaction(async (tx) => {
    const { detail } = await requireCompetition(tx, id);
    await requireNoGames(
      tx,
      { stage: { competitionId: id } },
      "Zu diesem Wettbewerb gibt es schon Spiele",
    );
    await tx.competition.delete({ where: { id } });
    await deleteUnusedTeams(
      tx,
      detail.teams.map((team) => team.id),
    );
  });

// ─── Teams ───

// Gleicher Name und gleiche Spieler = dasselbe Team, auch ueber mehrere Jahre
const findOrCreateTeam = async (
  tx: Tx,
  { name, shortName, players }: TeamInput,
) => {
  if (new Set(players.map(getPlayerKey)).size < players.length)
    throw new ApiError(400, "Ein Spieler ist doppelt eingetragen");
  const playerIds: string[] = [];
  for (const player of players)
    playerIds.push((await findOrCreatePlayer(tx, player)).id);
  const candidates = await tx.team.findMany({
    where: { members: { some: { playerId: playerIds[0] } } },
    include: { members: { orderBy: { position: "asc" } } },
  });
  const existing = candidates.find(
    (team) =>
      normalize(team.name) === normalize(name) &&
      team.members.length === playerIds.length &&
      team.members.every((member) => playerIds.includes(member.playerId)),
  );
  if (existing) {
    // Schreibweise und Kuerzel duerfen sich ueberall aendern, es bleibt dasselbe Team
    await tx.team.update({
      where: { id: existing.id },
      data: {
        name,
        shortName: shortName === undefined ? undefined : shortName || null,
      },
    });
    return {
      id: existing.id,
      playerIds: existing.members.map((member) => member.playerId),
    };
  }
  const team = await tx.team.create({
    data: {
      name,
      shortName: shortName || null,
      members: {
        create: playerIds.map((playerId, position) => ({ playerId, position })),
      },
    },
  });
  return { id: team.id, playerIds };
};

const requireFreePlayers = (
  detail: CompetitionDetail,
  playerIds: string[],
  ownTeamId?: string,
) => {
  const taken = detail.teams
    .filter((team) => team.id !== ownTeamId)
    .find((team) =>
      team.players.some((player) => playerIds.includes(player.id)),
    );
  if (taken)
    throw new ApiError(409, `Ein Spieler ist schon im Team ${taken.name}`);
};

export const addTeamTo = async (
  tx: Tx,
  competitionId: string,
  input: TeamInput,
) => {
  const { detail } = await requireCompetition(tx, competitionId);
  const team = await findOrCreateTeam(tx, input);
  requireFreePlayers(detail, team.playerIds);
  await tx.competitionTeam.create({
    data: { competitionId, teamId: team.id, withdrawn: input.withdrawn },
  });
  return { slug: detail.competition.slug, teamId: team.id };
};
export const addTeam = async (
  db: Db,
  competitionId: string,
  input: TeamInput,
) => (await db.$transaction((tx) => addTeamTo(tx, competitionId, input))).slug;

// Ein Team kann in mehreren Wettbewerben spielen. Neuer Name oder neue Spieler gelten nur fuer diesen: Er bekommt dann ein anderes Team
export const updateTeam = (
  db: Db,
  competitionId: string,
  teamId: string,
  input: TeamInput,
) =>
  db.$transaction(
    async (tx) => {
      const { detail } = await requireCompetition(tx, competitionId);
      if (!detail.teams.some((team) => team.id === teamId))
        throw new ApiError(404, "Dieses Team nimmt nicht teil");
      const team = await findOrCreateTeam(tx, input);
      requireFreePlayers(detail, team.playerIds, teamId);

      if (team.id !== teamId) {
        const gameFilter = { teamId, game: { stage: { competitionId } } };
        const players = await tx.gamePlayer.findMany({
          where: { gameSide: gameFilter },
        });
        if (
          players.some((player) => player.position >= team.playerIds.length) ||
          (players.length &&
            detail.teams.find(({ id }) => id === teamId)!.players.length !==
              team.playerIds.length)
        )
          throw new ApiError(
            409,
            "Das Team hat schon gespielt, die Zahl der Spieler lässt sich nicht mehr ändern",
          );
        const { logoId } = await tx.team.findUniqueOrThrow({
          where: { id: teamId },
        });
        await tx.team.updateMany({
          where: { id: team.id, logoId: null },
          data: { logoId },
        });
        await tx.competitionTeam.update({
          where: { competitionId_teamId: { competitionId, teamId } },
          data: { teamId: team.id },
        });
        await tx.stageTeam.updateMany({
          where: { teamId, stage: { competitionId } },
          data: { teamId: team.id },
        });
        await tx.matchup.updateMany({
          where: { team1Id: teamId, stage: { competitionId } },
          data: { team1Id: team.id },
        });
        await tx.matchup.updateMany({
          where: { team2Id: teamId, stage: { competitionId } },
          data: { team2Id: team.id },
        });
        for (const [position, playerId] of team.playerIds.entries())
          await tx.gamePlayer.updateMany({
            where: { position, gameSide: gameFilter },
            data: { playerId },
          });
        await tx.gameSide.updateMany({
          where: gameFilter,
          data: { teamId: team.id },
        });
        await deleteUnusedTeams(tx, [teamId]);
      }
      const isWithdrawing =
        input.withdrawn &&
        !detail.teams.find(({ id }) => id === teamId)!.withdrawn;
      if (isWithdrawing)
        await requireNoGames(
          tx,
          {
            deletedAt: null,
            stage: { competitionId },
            sides: { some: { teamId: team.id } },
          },
          "Blende zuerst die Spiele des Teams aus",
        );
      if (input.withdrawn !== undefined)
        await withProgress(tx, [competitionId], () =>
          tx.competitionTeam.update({
            where: { competitionId_teamId: { competitionId, teamId: team.id } },
            data: { withdrawn: input.withdrawn },
          }),
        );
      return detail.competition.slug;
    },
    { timeout: 15_000 },
  );

export const deleteUnusedTeams = (tx: Tx, ids: string[]) =>
  tx.team.deleteMany({
    where: {
      id: { in: ids },
      competitions: { none: {} },
      groups: { none: {} },
      matchups1: { none: {} },
      matchups2: { none: {} },
      gameSides: { none: {} },
    },
  });

export const removeTeam = (db: Db, competitionId: string, teamId: string) =>
  db.$transaction(async (tx) => {
    const { detail } = await requireCompetition(tx, competitionId);
    if (!detail.teams.some((team) => team.id === teamId))
      throw new ApiError(404, "Dieses Team nimmt nicht teil");
    await requireNoGames(
      tx,
      { stage: { competitionId }, sides: { some: { teamId } } },
      "Das Team hat schon gespielt",
    );
    if (
      detail.stages.some(
        ({ teamIds, matchups }) =>
          teamIds.includes(teamId) ||
          matchups.some(
            ({ team1Id, team2Id }) => team1Id === teamId || team2Id === teamId,
          ),
      )
    )
      throw new ApiError(
        409,
        "Das Team ist schon eingeteilt, lose zuerst neu aus",
      );
    await tx.competitionTeam.delete({
      where: { competitionId_teamId: { competitionId, teamId } },
    });
    await deleteUnusedTeams(tx, [teamId]);
    return detail.competition.slug;
  });

// ─── Spielplan ───

export const setGroups = (
  db: Db,
  competitionId: string,
  { groups, advancingTeamsPerGroup }: GroupsInput,
) =>
  db.$transaction(
    async (tx) => {
      const {
        detail: { competition, teams },
      } = await requireCompetition(tx, competitionId);
      if (competition.type !== "tournament")
        throw new ApiError(400, "Gruppen gibt es nur bei Turnieren");
      await requireNoGames(
        tx,
        { stage: { competitionId } },
        "Es gibt schon Ergebnisse, die Gruppen lassen sich nicht mehr ändern",
      );

      const active = teams
        .filter((team) => !team.withdrawn)
        .map((team) => team.id);
      const assigned = groups.flat();
      if (
        assigned.length !== active.length ||
        new Set(assigned).size !== assigned.length ||
        !assigned.every((id) => active.includes(id))
      )
        throw new ApiError(400, "Jedes Team muss in genau einer Gruppe sein");
      if (groups.some((group) => group.length < advancingTeamsPerGroup))
        throw new ApiError(
          400,
          "Eine Gruppe hat weniger Teams, als weiterkommen",
        );
      const koTeams = groups.length * advancingTeamsPerGroup;
      if (koTeams < 2 || !isPowerOfTwo(koTeams))
        throw new ApiError(
          400,
          `Für die K.o.-Runde braucht es 2, 4, 8, 16 ... Teams, das wären ${koTeams}`,
        );

      await tx.stage.deleteMany({ where: { competitionId } });
      let position = 0;
      for (const [index, teamIds] of groups.entries())
        await addStage(tx, competitionId, position++, {
          type: "group",
          name: `Gruppe ${String.fromCharCode(65 + index)}`,
          teamIds,
          matchups: getGroupSchedule(teamIds).map(([team1Id, team2Id]) => ({
            team1Id,
            team2Id,
          })),
        });
      for (const { name, matchCount } of getKoRounds(koTeams))
        await addStage(tx, competitionId, position++, {
          type: "ko",
          name,
          matchups: Array.from({ length: matchCount }, () => ({})),
        });
      await tx.competition.update({
        where: { id: competitionId },
        data: {
          isRegistrationOpen: false,
          settings: {
            ...competition.settings,
            groupCount: groups.length,
            advancingTeamsPerGroup,
          },
        },
      });
      return competition.slug;
    },
    { timeout: 15_000 },
  );

// Paarung von Hand festlegen, z.B. fuer eine abweichende K.o.-Runde
export const setMatchup = (
  db: Db,
  competitionId: string,
  matchupId: string,
  { team1Id, team2Id }: MatchupInput,
) =>
  db.$transaction(async (tx) => {
    const { detail } = await requireCompetition(tx, competitionId);
    const stage = detail.stages.find(({ matchups }) =>
      matchups.some(({ id, isBye }) => id === matchupId && !isBye),
    );
    if (!stage) throw new ApiError(404, "Diese Paarung gibt es nicht");
    if (detail.competition.type === "cup")
      throw new ApiError(
        400,
        "Pokalrunden bitte zurücknehmen und neu festlegen",
      );
    if (team1Id && team1Id === team2Id)
      throw new ApiError(400, "Ein Team kann nicht gegen sich selbst spielen");
    const allowed = stage.teamIds.length
      ? stage.teamIds
      : detail.teams.map((team) => team.id);
    if ([team1Id, team2Id].some((id) => id && !allowed.includes(id)))
      throw new ApiError(400, "Das Team gehört nicht in diese Runde");
    await requireNoGames(tx, { matchupId }, "Diese Paarung ist schon gespielt");
    await tx.matchup.update({
      where: { id: matchupId },
      data: { team1Id, team2Id },
    });
    return detail.competition.slug;
  });

export const addCupRound = (
  db: Db,
  competitionId: string,
  { pairings, byes }: CupRoundInput,
) =>
  db.$transaction(async (tx) => {
    const { detail, games } = await requireCompetition(tx, competitionId);
    if (detail.competition.type !== "cup")
      throw new ApiError(400, "Runden festlegen geht nur im Pokal");
    const { teamIds, isComplete } = getRemainingCupTeams(detail, games);
    if (!isComplete)
      throw new ApiError(409, "In der letzten Runde fehlen noch Ergebnisse");
    if (teamIds.length < 2)
      throw new ApiError(409, "Der Pokal ist entschieden");
    const byeCount = getByeCount(teamIds.length);
    if (byes.length !== byeCount)
      throw new ApiError(400, `Diese Runde braucht genau ${byeCount} Freilose`);
    const used = [...pairings.flat(), ...byes];
    if (
      used.length !== teamIds.length ||
      new Set(used).size !== used.length ||
      !used.every((id) => teamIds.includes(id))
    )
      throw new ApiError(
        400,
        "Jedes verbliebene Team muss genau einmal vorkommen",
      );

    const roundIndex = detail.stages.length;
    const name = getCupRoundName(teamIds.length, roundIndex);
    await addStage(tx, competitionId, roundIndex, {
      type: "cup_round",
      name,
      bestOf: name === FINAL_STAGE_NAME ? CUP_FINAL_BEST_OF : 1,
      matchups: [
        ...pairings.map(([team1Id, team2Id]) => ({ team1Id, team2Id })),
        ...byes.map((team1Id) => ({ team1Id, isBye: true })),
      ],
    });
    return detail.competition.slug;
  });

export const removeCupRound = (db: Db, competitionId: string) =>
  db.$transaction(async (tx) => {
    const { detail } = await requireCompetition(tx, competitionId);
    const lastRound =
      detail.competition.type === "cup" ? detail.stages.at(-1) : undefined;
    if (!lastRound)
      throw new ApiError(409, "Es gibt keine Runde zum Zurücknehmen");
    await requireNoGames(
      tx,
      { stageId: lastRound.id },
      "In dieser Runde wurde schon gespielt",
    );
    await tx.stage.delete({ where: { id: lastRound.id } });
    return detail.competition.slug;
  });
