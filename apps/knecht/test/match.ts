import type {
  KnechtMatch,
  KnechtSide,
} from "../../../packages/ui/app/utils/knechtMatch";

const toSide = (names: string[]): KnechtSide => ({
  team: null,
  players: names.map((name) => ({ name, imageId: null })),
});
export const createMatch = (
  first: string[],
  second: string[],
  rules?: number,
): KnechtMatch => ({
  id: "0b0e4a5e-6e0f-4b57-9d43-0d6a4c1f7a11",
  stageId: null,
  matchupId: null,
  location: null,
  cupColors: [],
  startedAt: 1_000_000,
  sides: [toSide(first), toSide(second)],
  rules,
});
