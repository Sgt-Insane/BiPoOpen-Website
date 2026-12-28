import type { Game } from "@bipo/shared";

const MAX_COUNT = 200;

// Spiele zu einer Liste von Nummern. Ausgeblendete fehlen
export const useGamesByIds = (key: string, getIds: () => (string | null)[]) => {
  const api = useApi();
  const ids = computed(() =>
    [...new Set(getIds().filter((id) => id !== null))].slice(0, MAX_COUNT),
  );
  const request = useAsyncData<Game[]>(
    key,
    async () =>
      ids.value.length
        ? (
            await unwrap(
              api.games.get({ query: { ids: ids.value, limit: MAX_COUNT } }),
            )
          ).games
        : [],
    {
      default: () => [],
      watch: [() => ids.value.join()],
    },
  );
  const games = computed(
    () => new Map(request.data.value.map((game) => [game.id, game])),
  );
  return { request, games };
};
