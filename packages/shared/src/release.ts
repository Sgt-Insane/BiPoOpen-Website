// Eine Version aus releases.json im Hauptverzeichnis.
// notes: das Wichtige, details: Kleinigkeiten zum Aufklappen, draft: noch nicht veroeffentlicht.
// push: kurze Stichpunkte fuer die Benachrichtigung (je eine Zeile auf dem Handy, hoechstens vier mit bis zu 27 Zeichen), false = keine.
// Ein einzelner Eintrag darf laenger sein, er steht als Fliesstext da. Ohne Angabe stehen die ersten notes darin
export type Release = {
  version: string;
  date: string;
  title: string;
  notes: string[];
  details?: string[];
  draft?: boolean;
  push?: false | string[];
};
