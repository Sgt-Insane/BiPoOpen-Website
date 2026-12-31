import type { Release } from "@bipo/shared";
import releases from "../../../../releases.json";

// Neueste zuerst
export const RELEASES = (releases as Release[])
  .filter(({ draft }) => !draft)
  .reverse();
