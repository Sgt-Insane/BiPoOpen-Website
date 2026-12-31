import releases from "../../../../releases.json";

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
