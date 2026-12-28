// Alle Orte mit Zahl der Spiele, meistgespielte zuerst. Bekannte Orte auch ohne Spiel
export const usePlaces = () => {
  const api = useApi();
  return useAsyncData("places", () => unwrap(api.places.get()), {
    default: () => [],
  });
};
