import { applyAction, createInitialState, getStandingCups, getTargetRack, type KnechtAction, type KnechtState } from '../biPoKnecht/knechtEngine';
import { getGameId, type LiveGame } from '../biPoKnecht/knechtLive';
import type { ServerClock } from '../biPoKnecht/serverClock';
import type { ControlValues } from './cameraControls';
import { getPlayerName, getTeamName } from '../biPoKnecht/KnechtUtilFunctions';

// Daten zu einer Videoaufnahme: welcher Wurf aus dem Knecht wann im Video zu sehen ist (Trainingsdaten fuer die
// automatische Wurferkennung). Ohne Vue und DOM.
//
// Drei Wege von der Zeit einer Aktion zur Videozeit, der beste moegliche zaehlt (timeSource je Aktion):
// - server: Aktion und Kamera-Handy sind mit der Serveruhr abgeglichen (serverClock.ts). Genau, auch mit mehreren Handys.
// - estimated: eine gemeinsame Uhr, deren Abstand zum Kamera-Handy unbekannt ist (Kamera nicht abgeglichen, oder ein
//   einzelnes Handy ohne Abgleich). Das Protokoll merkt sich, wann jede Aktion hier ankam. Der kleinste Abstand
//   (Ankunft - Zeit der Aktion) ist der Uhrenunterschied plus die kuerzeste Uebertragungszeit.
// - arrival: mehrere Handys ohne Abgleich, jedes hat eine eigene Uhr: dann zaehlt die Ankunftszeit.
//
// Achtung: videoSeconds ist der Zeitpunkt des EINTRAGENS. Der Wurf selbst liegt etwas davor.

// 2: gameId je Spiel, gemeinsame Uhr (clock, timeSource)
export const RECORDING_FORMAT = 2;

export type Interruption = { from: number; to: number | null };      // Uhrzeit des Kamera-Handys

export type RecordingInfo = {
    startedAt: number;                  // Uhrzeit des Kamera-Handys bei Videozeit 0 (Aufruf von MediaRecorder.start)
    startEventAt: number | null;        // Ereignis "start" des Browsers, kommt in Chrome Sekunden spaeter (zum Nachpruefen)
    clock: ServerClock;                 // Uhr des Kamera-Handys beim Start: Serverzeit = Uhrzeit + offsetMs
    endedAt: number | null;             // null: laeuft noch oder abgebrochen (z.B. Akku leer)
    video: { file: string; mimeType: string; width: number; height: number; frameRate: number };
    camera: { label: string } & ControlValues;      // Einstellungen beim Filmen, die Kamera steht immer seitlich am Tisch
    leftTeam: number | null;            // Team links im Bild
    interruptions: Interruption[];      // App im Hintergrund oder Kamera unterbrochen: Zeiten danach koennen verschoben sein
};

export type TimeSource = 'server' | 'estimated' | 'arrival';

type ObservedGame = {
    snapshot: LiveGame;
    seenAt: Map<number, number>;        // Uhrzeit der Aktion -> Ankunft hier (Bearbeiten im Knecht behaelt die Uhrzeit)
    seenActions: Map<number, KnechtAction>;     // alle hier angekommenen, auch spaeter zurueckgenommene
    multipleDevices: boolean;
};

const createStateOf = (game: LiveGame): KnechtState => createInitialState({
    playerCounts: [game.match.team1.players.length, game.match.team2.players.length],
    startTeamIndex: game.startTeamIndex ?? 0,
});

const isOver = (game: LiveGame) => {
    let state = createStateOf(game);
    try { for (const action of game.actions) state = applyAction(state, action); } catch { return false; }
    return state.status === 'over';
};

// Jede Aktion mit Team, Spielername und den Bechern, die davor standen
const describeActions = (game: LiveGame) => {
    let state: KnechtState | null = createStateOf(game);
    return game.actions.map((action: KnechtAction) => {
        const before = state;
        if (state) {
            // Passt nicht zu den Regeln: ab hier ist unbekannt, wer dran ist
            try { state = applyAction(state, action); } catch { state = null; }
        }
        const team = 'team' in action ? action.team : state ? before!.activeTeamIndex : null;
        const known = before && state;
        return {
            ...action,
            team,
            playerName: team !== null && 'player' in action ? getPlayerName(game.match, team, action.player) : null,
            // Becher, auf die geworfen wird: stehend, und in dieser Runde getroffen (stehen evtl. noch auf dem Tisch)
            standingCups: known ? getStandingCups(getTargetRack(before)) : null,
            pendingCups: known ? [...getTargetRack(before).pending] : null,
        };
    });
};

export const createRecordingLog = () => {
    const games: ObservedGame[] = [];
    let isFirst = true;

    // Neuer Stand des Live-Spiels, seenAt = Uhrzeit dieses Handys
    const observe = (game: LiveGame, seenAt: number) => {
        let current = games.at(-1);
        // Neue Spiel-ID: neues Spiel (Revanche). Ohne ID (aeltere Version) wie bisher am Anwurf erkennen.
        const [currentId, nextId] = [current && getGameId(current.snapshot), getGameId(game)];
        const isOtherGame = !!currentId && !!nextId && currentId !== nextId;
        const isSameGame = !!currentId && currentId === nextId;
        const isNewRound = !!current && !isSameGame && (current.snapshot.id !== game.id
            || game.startTeamIndex === null || game.startedAt !== current.snapshot.startedAt);
        // Revanche: gleiches Live-Spiel, aber wieder leer. Das fertige Spiel davor bleibt erhalten.
        if (!current || isOtherGame || (isNewRound && isOver(current.snapshot))) {
            current = { snapshot: game, seenAt: new Map(), seenActions: new Map(), multipleDevices: false };
            games.push(current);
        }
        current.snapshot = game;
        if (game.devices.length > 1) current.multipleDevices = true;
        // Was beim ersten Stand schon da war, wurde irgendwann vorher eingetragen
        if (!isFirst) game.actions.forEach((action) => {
            if (!current!.seenAt.has(action.time)) current!.seenAt.set(action.time, seenAt);
            current!.seenActions.set(action.time, action);
        });
        isFirst = false;
    };

    const build = (info: RecordingInfo) => ({
        format: RECORDING_FORMAT,
        ...info,
        note: 'videoSeconds = Zeitpunkt des Eintragens im Knecht, der Wurf liegt etwas davor. null = nicht im Video.',
        games: games.filter(({ snapshot }) => snapshot.actions.length).map(({ snapshot, seenAt, seenActions, multipleDevices }) => {
            // Kleinster Abstand (Ankunft - Zeit der Aktion) aller Aktionen mit derselben Uhr
            const estimateOffset = (isServer: boolean) => {
                const delays = snapshot.actions.filter(action => (action.clock === 'server') === isServer && seenAt.has(action.time)).map(action => seenAt.get(action.time)! - action.time);
                return delays.length ? Math.min(...delays) : null;
            };
            const clockOffsetMs = multipleDevices ? null : estimateOffset(false);
            const serverOffsetMs = info.clock.synced && info.clock.offsetMs !== null ? -info.clock.offsetMs : estimateOffset(true);
            const toTiming = ({ time, clock }: KnechtAction): { timeSource: TimeSource | null; at?: number } => {
                const offset = clock === 'server' ? serverOffsetMs : clockOffsetMs;
                if (offset !== null) return { timeSource: clock === 'server' && info.clock.synced ? 'server' : 'estimated', at: time + offset };
                return seenAt.has(time) ? { timeSource: 'arrival', at: seenAt.get(time) } : { timeSource: null };
            };
            const toVideoSeconds = (at?: number) => {
                if (at === undefined || at < info.startedAt || (info.endedAt !== null && at > info.endedAt)) return null;
                return Math.round(at - info.startedAt) / 1000;
            };
            const kept = new Set(snapshot.actions.map(action => action.time));
            // Zurueckgenommene Eintraege: dort hat vermutlich trotzdem jemand geworfen, also keine Szene ohne Wurf
            const undone = [...seenActions.values()].filter(action => !kept.has(action.time))
                .map(action => ({ type: action.type, time: action.time, videoSeconds: toVideoSeconds(toTiming(action).at) }));
            return {
                gameId: getGameId(snapshot),        // gleich im gespeicherten Spiel
                liveId: snapshot.id,
                status: snapshot.status,
                startedAt: snapshot.startedAt,
                startTeamIndex: snapshot.startTeamIndex,
                teams: [0, 1].map(team => ({
                    name: getTeamName(snapshot.match, team),
                    players: (team === 0 ? snapshot.match.team1 : snapshot.match.team2).players.map(player => player.name),
                })),
                clockOffsetMs,
                multipleDevices,
                actions: describeActions(snapshot).map((action, index) => {
                    const { timeSource, at } = toTiming(snapshot.actions[index]);
                    return { ...action, seenAt: seenAt.get(action.time) ?? null, timeSource, videoSeconds: toVideoSeconds(at) };
                }),
                undone,
            };
        }),
    });

    return { observe, build };
};
