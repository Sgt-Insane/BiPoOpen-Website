import type { Competition } from "@bipo/shared";

// Fenster, die von ueberall aufgehen (Kopfzeile, Navigation) und einmal im Layout stehen
export const useSheets = () => ({
  isSearchOpen: useState("sheet-search", () => false),
  isTournamentsOpen: useState("sheet-tournaments", () => false),
  isAddGameOpen: useState("sheet-add-game", () => false),
  // Liga oder Pokal der gerade offenen Seite, beim Eintragen vorausgewaehlt
  shownCompetition: useState<Pick<Competition, "id" | "type"> | null>(
    "shown-competition",
    () => null,
  ),
});
