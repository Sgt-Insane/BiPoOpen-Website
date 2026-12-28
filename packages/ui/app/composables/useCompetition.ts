import type { Game } from "@bipo/shared";

const loadCompetition = async (
  api: ReturnType<typeof useApi>,
  slug: string,
) => {
  const [detail, standings] = await Promise.all([
    unwrap(api.competitions({ slug }).get()),
    unwrap(api.competitions({ slug }).standings.get()),
  ]);
  const games: Game[] = [];
  for (let total = 1; games.length < total;) {
    const page = await unwrap(
      api.games.get({
        query: {
          competitionId: detail.competition.id,
          limit: 200,
          offset: games.length,
        },
      }),
    );
    if (!page.games.length) break;
    games.push(...page.games);
    total = page.total;
  }
  return { detail, standings, games };
};
export type CompetitionData = Awaited<ReturnType<typeof loadCompetition>>;

// Ein Wettbewerb mit Spielen (neueste zuerst) und Tabellen. Nach jeder Aenderung wird alles zusammen neu geladen
export const useCompetition = (slug: MaybeRefOrGetter<string | undefined>) => {
  const api = useApi();
  return useAsyncData(
    () => `competition-${toValue(slug)}`,
    async () => {
      const currentSlug = toValue(slug);
      return currentSlug ? loadCompetition(api, currentSlug) : null;
    },
  );
};
