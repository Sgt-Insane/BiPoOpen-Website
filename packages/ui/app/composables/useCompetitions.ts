export const useCompetitions = () => {
  const api = useApi();
  return useAsyncData("competitions", () => unwrap(api.competitions.get()), {
    default: () => [],
  });
};
