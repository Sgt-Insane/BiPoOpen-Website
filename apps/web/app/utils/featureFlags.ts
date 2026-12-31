// Unfertige Funktionen, die nur Entwickler im Profil einschalten koennen. Neue hier eintragen und an der passenden Stelle
// mit isFeatureOn("key") aus useFeatureFlags abfragen. Ist etwas fertig, fliegt es hier und dort wieder raus.
export type FeatureFlag = { key: string; title: string; text: string };
export const FEATURE_FLAGS: FeatureFlag[] = [];
