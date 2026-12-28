export type GameFilter = "all" | "league" | "cup" | "open";
export const GAME_FILTERS: { value: GameFilter; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "league", label: "Liga" },
  { value: "cup", label: "Cup" },
  { value: "open", label: "Offen" },
];
