import { applyAction, createInitialState, getStandingCups, getTargetRack, type KnechtState, type LiveGame } from '@bipo/shared';
import { getSideName } from '../../../../packages/ui/app/utils/match';
import type { ControlValues } from './cameraControls';

// Daten zu einer Videoaufnahme: welcher Wurf aus dem Knecht wann im Video zu sehen ist (Trainingsdaten fuer die
// automatische Wurferkennung). Ohne Vue und DOM.
//
// Die Aktionen tragen die Uhrzeit des Handys, das eintraegt, das Video die des Kamera-Handys. Die Uhren gehen
// verschieden, deshalb merkt sich das Protokoll zu jeder Aktion, wann sie hier ankam. Der kleinste Abstand
// (Ankunft - Uhrzeit der Aktion) ist der Uhrenunterschied plus die kuerzeste Uebertragungszeit.
// Tragen mehrere Handys ein, hat jedes eine eigene Uhr: dann zaehlt die Ankunftszeit.
//
// Achtung: videoSeconds ist der Zeitpunkt des EINTRAGENS. Der Wurf selbst liegt etwas davor.

export const RECORDING_FORMAT = 1;

export type Interruption = { from: number; to: number | null };      // Uhrzeit des Kamera-Handys

export type RecordingInfo = {
    startedAt: number;                  // Uhrzeit des Kamera-Handys bei Videozeit 0 (Aufruf von MediaRecorder.start)
    startEventAt: number | null;        // Ereignis "start" des Browsers, kommt in Chrome Sekunden spaeter (zum Nachpruefen)
    endedAt: number | null;             // null: laeuft noch oder abgebrochen (z.B. Akku leer)
    video: { file: string; mimeType: string; width: number; height: number; frameRate: number };
    camera: { label: string } & ControlValues;      // Einstellungen beim Filmen, die Kamera steht immer seitlich am Tisch
    leftTeam: 0 | 1 | null;             // Team links im Bild
    interruptions: Interruption[];      // App im Hintergrund oder Kamera unterbrochen: Zeiten danach koennen verschoben sein
};

type ObservedGame = {
    snapshot: LiveGame;
    seenAt: Map<number, number>;        // Uhrzeit der Aktion -> Ankunft hier (Bearbeiten im Knecht behaelt die Uhrzeit)
    multipleDevices: boolean;
};

const createStateOf = ({ game, state }: LiveGame): KnechtState => createInitialState({
    playerCounts: [game.sides[0].players.length, game.sides[1].players.length],
    startTeamIndex: state.startSide ?? 0,
});

const isOver = (game: LiveGame) => {
    let state = createStateOf(game);
    try { for (const action of game.state.actions) state = applyAction(state, action); } catch { return false; }
    return state.status === 'over';
};

// Jede Aktion mit Team, Spielername und den Bechern, die davor standen
const describeActions = (game: LiveGame) => {
    let state: KnechtState | null = createStateOf(game);
    return game.state.actions.map((action) => {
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
            playerName: team !== null && 'player' in action ? game.game.sides[team].players[action.player]?.player?.name ?? null : null,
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
        const isNewRound = !!current && (current.snapshot.id !== game.id
            || game.state.startSide === null || game.state.startedAt?.getTime() !== current.snapshot.state.startedAt?.getTime());
        // Revanche oder zurueck bis vor den Anwurf: Nur ein fertiges Spiel bleibt erhalten
        if (!current || (isNewRound && isOver(current.snapshot))) {
            current = { snapshot: game, seenAt: new Map(), multipleDevices: false };
            games.push(current);
        }
        current.snapshot = game;
        if (game.devices.length > 1) current.multipleDevices = true;
        // Was beim ersten Stand schon da war, wurde irgendwann vorher eingetragen
        if (!isFirst) game.state.actions.forEach((action) => { if (!current!.seenAt.has(action.time)) current!.seenAt.set(action.time, seenAt); });
        isFirst = false;
    };

    const build = (info: RecordingInfo) => ({
        format: RECORDING_FORMAT,
        ...info,
        note: 'videoSeconds = Zeitpunkt des Eintragens im Knecht, der Wurf liegt etwas davor. null = nicht im Video.',
        games: games.filter(({ snapshot }) => snapshot.state.actions.length).map(({ snapshot, seenAt, multipleDevices }) => {
            const delays = snapshot.state.actions.filter(action => seenAt.has(action.time)).map(action => seenAt.get(action.time)! - action.time);
            const clockOffsetMs = delays.length && !multipleDevices ? Math.min(...delays) : null;
            const toVideoSeconds = (time: number) => {
                const at = clockOffsetMs !== null ? time + clockOffsetMs : seenAt.get(time);
                if (at === undefined || at < info.startedAt || (info.endedAt !== null && at > info.endedAt)) return null;
                return Math.round(at - info.startedAt) / 1000;
            };
            return {
                liveId: snapshot.id,
                status: snapshot.status,
                startedAt: snapshot.state.startedAt?.getTime() ?? null,
                startTeamIndex: snapshot.state.startSide,
                teams: snapshot.game.sides.map(side => ({
                    name: getSideName(side),
                    players: side.players.map(({ player }) => player?.name ?? ''),
                })),
                clockOffsetMs,
                multipleDevices,
                actions: describeActions(snapshot).map(action => ({
                    ...action,
                    seenAt: seenAt.get(action.time) ?? null,
                    videoSeconds: toVideoSeconds(action.time),
                })),
            };
        }),
    });

    return { observe, build };
};
