import type { Game } from '@bipo/shared';

// Ein Wettbewerb mit Spielen und Tabellen. Nach jeder Aenderung wird alles zusammen neu geladen
export const useCompetition = (slug: string) => {
    const api = useApi();
    return useAsyncData(`competition-${slug}`, async () => {
        const [detail, standings] = await Promise.all([unwrap(api.competitions({ slug }).get()), unwrap(api.competitions({ slug }).standings.get())]);
        const games: Game[] = [];
        for (let total = 1; games.length < total;) {
            const page = await unwrap(api.games.get({ query: { competitionId: detail.competition.id, limit: 200, offset: games.length } }));
            if (!page.games.length) break;
            games.push(...page.games);
            total = page.total;
        }
        return { detail, standings, games };
    });
};
export type CompetitionData = NonNullable<Awaited<ReturnType<typeof useCompetition>>['data']['value']>;
