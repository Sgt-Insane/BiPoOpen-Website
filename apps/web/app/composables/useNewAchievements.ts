import type { NewAchievement } from "@bipo/shared";

// Neue Titel, Rekorde und Abzeichen nach dem Eintragen. Gezeigt werden sie im Layout (NewAchievementsSheet)
const shown = shallowRef<NewAchievement[]>([]);

export const useNewAchievements = () => {
  const api = useApi();
  // Fehlt die Antwort, gibt es keinen Hinweis. Das Spiel ist trotzdem eingetragen
  const showFor = async (gameIds: string[]) => {
    const lists = await Promise.all(
      gameIds.map((id) =>
        unwrap(api.games({ id }).achievements.get()).catch(() => []),
      ),
    );
    if (lists.some(({ length }) => length)) shown.value = lists.flat();
  };
  return { shown, showFor };
};
