// Winterzeit der Seite: 15.11. bis 6.1. (Heilige Drei Koenige), mit Deko und eigenen Winterlogos
export const isWinterSeason = (date: Date) => {
  const [month, day] = [date.getMonth(), date.getDate()];
  return (
    (month === 10 && day >= 15) || month === 11 || (month === 0 && day <= 6)
  );
};
// Ein Logo aus einem frueheren Jahr bleibt, wie es war
export const getTeamLogoId = (
  team: { logoId: string | null; winterLogoId: string | null },
  formerLogoId: string | null | undefined,
  date = new Date(),
) =>
  formerLogoId ??
  (isWinterSeason(date) && team.winterLogoId ? team.winterLogoId : team.logoId);
