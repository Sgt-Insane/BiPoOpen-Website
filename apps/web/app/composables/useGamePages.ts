import type { Game, GameQuery } from "@bipo/shared";

// Erste Spiele einer Liste, weitere kommen auf Knopfdruck. key: eindeutig je Auswahl
export const useGamePages = (
  key: string,
  query: Pick<GameQuery, "playerId" | "locationId" | "onlyRanked">,
  { previewCount, pageSize = 20 }: { previewCount: number; pageSize?: number },
) => {
  const api = useApi();
  const load = (limit: number, offset = 0) =>
    unwrap(api.games.get({ query: { ...query, limit, offset } }));
  const request = useAsyncData(key, () => load(previewCount));
  const { data, refresh } = request;
  const more = shallowRef<Game[]>([]);
  const games = computed(() => [...(data.value?.games ?? []), ...more.value]);
  const { isBusy, run } = useAction();
  return {
    request,
    games,
    isBusy,
    total: computed(() => data.value?.total ?? 0),
    remaining: computed(() => (data.value?.total ?? 0) - games.value.length),
    hasMore: computed(() => more.value.length > 0),
    loadMore: () =>
      run(async () => {
        const page = await load(pageSize, games.value.length);
        // Kommt gerade ein Spiel dazu, verschiebt sich die Liste: nichts doppelt zeigen
        more.value = [
          ...more.value,
          ...page.games.filter(
            ({ id }) => !games.value.some((game) => game.id === id),
          ),
        ];
      }),
    reload: async () => {
      more.value = [];
      await refresh();
    },
  };
};
