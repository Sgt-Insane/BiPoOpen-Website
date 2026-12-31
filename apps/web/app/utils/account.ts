import type { LocationQueryValue } from "vue-router";

// Wohin es nach der Anmeldung geht (?ziel=...), nur Adressen auf dieser Seite
export const getLoginTarget = (
  value: LocationQueryValue | LocationQueryValue[] | undefined,
) =>
  typeof value === "string" && /^\/(?![/\\])[^\\\s]*$/.test(value)
    ? value
    : undefined;

// Admin und Knecht sind eigene Apps, dorthin geht es nur mit neuem Laden
export const openPath = (path: string) =>
  navigateTo(path, {
    external: /^\/(admin|Knecht)(\/|$)/.test(path),
    replace: true,
  });

// 0 bis 4 Balken. Laenge zaehlt am meisten, gemischte Zeichen helfen etwas
export const getPasswordStrength = (password: string) => {
  if (password.length < 8) return password ? 1 : 0;
  const kinds = [/[a-zäöüß]/, /[A-ZÄÖÜ]/, /\d/, /[^\wäöüßÄÖÜ]/].filter((kind) =>
    kind.test(password),
  ).length;
  const hasVariety = new Set(password).size >= 5;
  if (!hasVariety) return 1;
  if (password.length >= 14 || (password.length >= 10 && kinds >= 3)) return 4;
  return password.length >= 10 || kinds >= 3 ? 3 : 2;
};
