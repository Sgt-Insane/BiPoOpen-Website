import {
  getKoSeeding,
  THIRD_PLACE_STAGE_NAME,
  type CompetitionDetail,
  type Game,
  type Player,
  type TableRow,
  type TournamentSettings,
} from "@bipo/shared";

export const getGroupLetter = (index: number) =>
  String.fromCharCode(65 + index);

// Vorschautext beim Teilen
export const getTournamentSummary = ({
  detail,
  standings,
}: Pick<CompetitionData, "detail" | "standings">) => {
  const [first, second, third] = standings.ranking.map(
    (id) => detail.teams.find((team) => team.id === id)?.name,
  );
  return [
    `${detail.teams.length} Teams`,
    ...(first
      ? [`Sieger: ${first}`, `2. ${second}`, ...(third ? [`3. ${third}`] : [])]
      : ["Gruppen, Spielplan und Ergebnisse"]),
  ].join(" · ");
};

// Vorschaubild: das Treppchen, vor dem Finale ein Pokal
export const getTournamentPreview = ({
  detail,
  standings,
}: Pick<CompetitionData, "detail" | "standings">): Partial<Preview> => {
  const podium = standings.ranking
    .slice(0, 3)
    .flatMap((id) => detail.teams.find((team) => team.id === id) ?? []);
  return {
    title: detail.competition.name,
    icon: "trophy",
    text: podium.length
      ? `${detail.teams.length} Teams, gewonnen hat ${podium[0]!.name}`
      : getTournamentSummary({ detail, standings }),
    ranking: podium.map(({ name, logoId, players }) => {
      const note = players
        .map((player) => player.name.split(" ")[0])
        .join(" & ");
      // Viele Teams heissen wie ihre Spieler, dann nicht doppelt
      return {
        name,
        imageId: logoId,
        isTeam: true,
        ...(note !== name && { note }),
      };
    }),
  };
};

// Gruppen mit ihrer Tabelle
export const getGroups = ({
  detail,
  standings,
}: Pick<CompetitionData, "detail" | "standings">): {
  stage: Stage;
  rows: TableRow[];
}[] =>
  detail.stages
    .filter(({ type }) => type === "group")
    .map((stage) => ({
      stage,
      rows:
        standings.tables.find(({ stageId }) => stageId === stage.id)?.rows ??
        [],
    }));

export type KoMatch = { matchup: Matchup; placeholders: [string, string] };
export type KoRound = { stage: Stage; matches: KoMatch[] };
// K.o.-Runden von links nach rechts, das Spiel um Platz 3 steht fuer sich.
// Solange die erste Runde offen ist, steht dort der Gruppenplatz, spaeter die Runde davor
export const getKoRounds = ({
  competition,
  stages,
}: Pick<CompetitionDetail, "competition" | "stages">): {
  rounds: KoRound[];
  thirdPlace?: KoRound;
} => {
  const { advancingTeamsPerGroup } = competition.settings as TournamentSettings;
  const groupCount = stages.filter(({ type }) => type === "group").length;
  const koStages = stages.filter(({ type }) => type === "ko");
  const main = koStages.filter(({ name }) => name !== THIRD_PLACE_STAGE_NAME);
  const seeding =
    groupCount &&
    main[0]?.matchups.length === (groupCount * advancingTeamsPerGroup) / 2
      ? getKoSeeding(groupCount, advancingTeamsPerGroup)
      : [];
  const toRound = (
    stage: Stage,
    previous: Stage | undefined,
    noun: string,
  ): KoRound => ({
    stage,
    matches: stage.matchups.map((matchup, index) => ({
      matchup,
      placeholders: [0, 1].map((side) => {
        const slot = seeding[index]?.[side];
        if (!previous)
          return slot
            ? `${slot.place + 1}. Gruppe ${getGroupLetter(slot.group)}`
            : "Noch offen";
        return `${noun} ${previous.name}${previous.matchups.length > 1 ? ` ${index * 2 + side + 1}` : ""}`;
      }) as [string, string],
    })),
  });
  const thirdPlace = koStages.find(
    ({ name }) => name === THIRD_PLACE_STAGE_NAME,
  );
  return {
    rounds: main.map((stage, index) =>
      toRound(stage, main[index - 1], "Sieger"),
    ),
    thirdPlace: thirdPlace && toRound(thirdPlace, main.at(-2), "Verlierer"),
  };
};

export const formatAverage = (average: number) =>
  average.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
// Durchschnittliche Treffer je Spiel. Bei gleichem Wert liegt vorn, wer mehr Becher getrunken hat:
// die Treffer des Gegners und nach einer Niederlage auch dessen stehengebliebene Becher, geteilt durch zwei
export type MvpEntry = {
  player: Player;
  place: number;
  average: number;
  hits: number;
  games: number;
  drunkCups: number;
};
export const getMvpList = (games: Game[]): MvpEntry[] => {
  const entries = new Map<
    string,
    { player: Player; hits: number; games: number; cups: number }
  >();
  for (const { sides } of games)
    for (const [index, side] of sides.entries())
      for (const { player, score } of side.players) {
        if (!player || score === null) continue;
        const entry = entries.get(player.id) ?? {
          player,
          hits: 0,
          games: 0,
          cups: 0,
        };
        const enemyScore = sides[1 - index]!.score;
        entry.cups += enemyScore + Math.max(0, enemyScore - side.score);
        entry.hits += score;
        entry.games++;
        entries.set(player.id, entry);
      }
  const list = [...entries.values()]
    .map(({ cups, ...entry }) => ({
      ...entry,
      average: entry.hits / entry.games,
      drunkCups: Math.ceil(cups / 2),
    }))
    .sort(
      (a, b) =>
        b.average - a.average ||
        b.drunkCups - a.drunkCups ||
        a.player.name.localeCompare(b.player.name, "de"),
    );
  return list.map((entry) => ({
    ...entry,
    place:
      1 +
      list.findIndex(
        ({ average, drunkCups }) =>
          average === entry.average && drunkCups === entry.drunkCups,
      ),
  }));
};
