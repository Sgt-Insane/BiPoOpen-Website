import {
  getLivePath,
  getPlayerPath,
  getStagePath,
  type Game,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import type { GameMessage } from "./service";

// Aelter eingetragene Spiele sind keine Neuigkeit
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Side = Game["sides"][number];
const formatScore = (score: number) => String(score).replace(".", ",");
export const getSideNames = ({ players }: Side) =>
  players.map(({ player }) => player?.name ?? "Unbekannt").join(" & ");
// In Liga, Cup und Turnier spielen Teams, in offenen Spielen nur Personen
export const getSideTitle = (side: Side) =>
  side.team?.name ?? getSideNames(side);
export const getPlayerIds = ({ sides }: Pick<Game, "sides">) =>
  sides.flatMap(({ players }) =>
    players.flatMap(({ player }) => player?.id ?? []),
  );

// Spielart und Ort: "BiPo League Cup · Halbfinale" und "Stammhaus"
export const describeGame = async (
  db: Db,
  {
    competition,
    stage,
    location,
  }: Pick<Game, "competition" | "stage" | "location">,
) => {
  const details =
    competition &&
    (await db.competition.findUniqueOrThrow({
      where: { id: competition.id },
      select: { type: true, slug: true, season: true, division: true },
    }));
  const kind =
    !competition || !stage
      ? "Offenes Spiel"
      : competition.type === "tournament"
        ? `${competition.name} · ${stage.name}`
        : competition.type === "cup"
          ? `BiPo League Cup · ${stage.name}`
          : `${details!.division}. Liga · BiPo League`;
  return { details, kind, place: location?.name };
};

// Der Gewinner steht immer vorne: "Max & Tim gewinnen 10 : 7" oder mit Teamnamen "Don Promillo 10 : 3 BPC Likör"
export const createGameMessage = async (
  db: Db,
  game: Game,
): Promise<GameMessage | null> => {
  const { id, competition, stage, sides, playedAt } = game;
  if (playedAt && Date.now() - playedAt.getTime() > MAX_AGE_MS) return null;
  const [winner, loser] =
    sides[0].score >= sides[1].score ? sides : [sides[1], sides[0]];
  const isDraw = winner.score === loser.score;
  const score = `${formatScore(winner.score)} : ${formatScore(loser.score)}`;
  const common = {
    playerIds: getPlayerIds(game),
    message: {
      tag: `game-${id}`,
      image: `/vorschau/spiel/${id}.png`,
      url: getLivePath(id),
    },
  };

  const { details, kind, place } = await describeGame(db, game);
  const text = [kind, place].filter(Boolean).join(" · ");

  if (!competition || !stage || !details) {
    const first = winner.players.find(({ player }) => player)?.player;
    const title = isDraw
      ? `${getSideNames(winner)} ${score} ${getSideNames(loser)}`
      : `${getSideNames(winner)} ${winner.players.length > 1 ? "gewinnen" : "gewinnt"} ${score}`;
    return {
      ...common,
      category: "openGames",
      message: {
        ...common.message,
        title: `🍺 ${title}`,
        body: isDraw
          ? `Unentschieden · ${text}`
          : `gegen ${getSideNames(loser)} · ${text}`,
        actions: [
          { action: "game", title: "Spiel ansehen", url: getLivePath(id) },
          ...(first
            ? [
                {
                  action: "profile",
                  title: `Profil von ${first.name.split(" ")[0]}`,
                  url: getPlayerPath(first),
                },
              ]
            : []),
        ],
      },
    };
  }

  const stagePath = getStagePath({ ...details, type: competition.type }, stage);
  const isTournament = competition.type === "tournament";
  return {
    ...common,
    category: isTournament ? "tournamentResults" : "leagueGames",
    message: {
      ...common.message,
      title: `${isTournament ? "🔥" : "🏆"} ${getSideTitle(winner)} ${score} ${getSideTitle(loser)}`,
      body: text,
      actions: [
        {
          action: "stage",
          title: isTournament
            ? `${stage.name} ansehen`
            : competition.type === "cup"
              ? "Pokal ansehen"
              : "Zur Liga",
          url: stagePath,
        },
      ],
    },
  };
};
