import type { KnechtAction, LiveDeviceBinding, TeamIndex } from "@bipo/shared";
import type { KnechtModeSetting } from "./knechtAnimations";
import { getTeamName, type KnechtMatch } from "./knechtMatch";
import type { TurnClock } from "./knechtTurnClock";
import { readSetting, writeSetting } from "./settings";

// Laufendes Spiel des BiPo Knecht. Liegt auf dem Geraet, damit es Neuladen, Funkloecher und einen leeren Akku ueberlebt.
// Die Webseite liest es mit und bietet an, weiterzuspielen

const GAME_KEY = "bipo_knecht_spiel";
const OLD_GAME_KEY = "bipo_knecht_game"; // Format der alten Webseite
const LAUNCH_KEY = "bipo_knecht_launch";

// Schreibrecht dieses Handys fuer ein Live-Spiel. version: zuletzt bekannter Stand des Servers
export type LiveBinding = LiveDeviceBinding & {
  id: string;
  code: string;
  token: string;
  deviceId: string;
  version: number;
};
export type StoredKnechtGame = {
  match: KnechtMatch;
  startSide: TeamIndex | null; // null: vor dem Anwurf
  actions: KnechtAction[];
  hasReferee: boolean; // Schiri-Modus benutzt: am Ende nach dem Namen fragen
  isPaused: boolean;
  mode?: KnechtModeSetting; // nur dieses Handy, jedes Spiel startet mit Auto
  isSwapped?: boolean; // Seiten auf diesem Handy getauscht
  live: LiveBinding | null;
  lobby: string | null; // PIN der Lobby, aus der es gestartet wurde
  clock?: TurnClock; // laufende Uhren der Werfer (nur dieses Handy)
};

const parse = <T>(text: string | null) => {
  try {
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
};
export const loadKnechtGame = () =>
  parse<StoredKnechtGame>(readSetting(GAME_KEY));
export const storeKnechtGame = (game: StoredKnechtGame | null) => {
  writeSetting(GAME_KEY, game && JSON.stringify(game));
  writeSetting(OLD_GAME_KEY, null);
};
export const getKnechtTitle = ({ match }: StoredKnechtGame) =>
  `${getTeamName(match, 0)} gegen ${getTeamName(match, 1)}`;

// Uebergabe aus "Spiel eintragen": Webseite und Knecht sind getrennte Apps im selben Tab
export const setKnechtLaunch = (match: KnechtMatch) =>
  sessionStorage.setItem(LAUNCH_KEY, JSON.stringify(match));
export const takeKnechtLaunch = () => {
  const match = parse<KnechtMatch>(sessionStorage.getItem(LAUNCH_KEY));
  sessionStorage.removeItem(LAUNCH_KEY);
  return match;
};
