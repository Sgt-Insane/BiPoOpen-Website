// Dieselbe Datei wie die alte Seite, damit bis zur Umstellung nichts doppelt gepflegt wird
import releases from "../../../../packages/frontend/src/releases.json";

// notes: das Wichtige, details: Kleinigkeiten zum Aufklappen, draft: noch nicht veroeffentlicht
export type Release = {
  version: string;
  date: string;
  title: string;
  notes: string[];
  details?: string[];
  draft?: boolean;
  push?: boolean;
};

// Neueste zuerst
export const RELEASES = (releases as Release[])
  .filter(({ draft }) => !draft)
  .reverse();
