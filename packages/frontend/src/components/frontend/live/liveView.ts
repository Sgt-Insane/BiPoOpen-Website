import { getKnechtConfig, getStandingCups, getTeamPoints, replay, type KnechtState } from '@/components/frontend/biPoKnecht/knechtEngine';
import { getCupOwners } from '@/components/frontend/biPoKnecht/knechtCupOwners';
import { findFormation, findMatchFormation, type KnechtFormation, type MatchFormationKind } from '@/components/frontend/biPoKnecht/knechtFormations';
import { buildKnechtMatch, formatPoints, getPlayerName, getTeamName, getTurnLabel } from '@/components/frontend/biPoKnecht/KnechtUtilFunctions';
import { serverNow } from '@/components/frontend/biPoKnecht/serverClock';
import type { LiveGame } from '@/components/frontend/biPoKnecht/knechtLive';

// Anzeige eines Live-Spiels: Spielstand aus den Aktionen nachspielen (wie im Knecht) und fuer
// Ticker-Karte und Live-Seite aufbereiten.
export type LiveView = {
    match: Match;               // fertig aufbereitetes Spiel (Wuerfe, Ereignisse) fuer den Spielverlauf
    state: KnechtState;
    score: [string, string];
    teamNames: [string, string];
    standing: [number, number] | null;  // stehende Becher je Team, solange gespielt wird
    phase: string;              // z.B. "Die Knechte werfen", "Nachwurf", "Spiel vorbei"
    lastAction: string | null;  // letzter Wurf mit Name
    minute: number | null;
    isOver: boolean;
    paused: boolean;            // pausiert (oder alle Handys weg)
};

// Benannte Formation, die gerade auf einer Tischseite steht. Manche zaehlen nur geworfen (Merkel-Raute): direkt nach einem
// Re-Rack, der genau so aufstellt, steht kein Name da (wie bei der Animation im Knecht).
export const getRackFormation = (state: KnechtState, rackTeam: number): KnechtFormation | null => {
    if (state.status !== 'playing') return null;
    const formation = findFormation(getStandingCups(state.racks[rackTeam]));
    if (!formation?.onlyByThrows) return formation;
    const reRack = state.markers.filter(marker => marker.kind === 'reRack' && marker.teamIndex === 1 - rackTeam).at(-1);
    const thrown = !reRack || getCupOwners(state).removals.some(removal => removal.rackTeam === rackTeam && removal.turnIndex >= reRack.afterTurnIndex);
    return thrown ? formation : null;
};

// Mirror Match oder Symmetry Match, solange beide Tische so stehen. Erst wenn nach dem letzten Aufstellen (Re-Rack, Verlaengerung)
// wieder ein Becher gefallen ist.
export const getLiveMatchFormation = (state: KnechtState): MatchFormationKind | null => {
    if (state.status !== 'playing') return null;
    const kind = findMatchFormation(state.racks.map(getStandingCups));
    if (!kind) return null;
    const placed = state.markers.filter(marker => marker.kind === 'reRack' || marker.kind === 'overtime').at(-1);
    return !placed || getCupOwners(state).removals.some(removal => removal.turnIndex >= placed.afterTurnIndex) ? kind : null;
};

export const getLiveView = (live: LiveGame, now = serverNow()): LiveView => {
    const base: Match = { ...live.match, time: live.startedAt ?? live.match.time };
    const { state } = replay(getKnechtConfig(base, live.startTeamIndex ?? 0), live.actions);
    const match = buildKnechtMatch(base, state);
    const points = getTeamPoints(state);
    const teamNames: [string, string] = [getTeamName(base, 0), getTeamName(base, 1)];
    const started = live.startTeamIndex !== null;
    const isOver = state.status === 'over';

    const turns = state.turns;
    const last = turns.at(-1);
    const lastAction = last ? `${getPlayerName(base, last.teamIndex, last.playerIndex)} · ${getTurnLabel(last, base, turns.at(-2))}` : null;

    let phase = 'Gleich geht es los';
    if (isOver) phase = state.winnerTeamIndex !== null ? `${teamNames[state.winnerTeamIndex]} gewinnt` : 'Spiel vorbei';
    else if (state.nachwurfTeamIndex !== null) phase = `Nachwurf · ${teamNames[state.nachwurfTeamIndex]}`;
    else if (live.paused && started) phase = live.pausedBy ? `Pausiert · ${live.pausedBy}` : 'Pausiert';
    else if (started) phase = `${teamNames[state.activeTeamIndex]} ${base[state.activeTeamIndex === 0 ? 'team1' : 'team2'].players.length > 1 ? 'werfen' : 'wirft'}`;

    return {
        match,
        state,
        score: [formatPoints(points[0]), formatPoints(points[1])],
        teamNames,
        standing: started && !isOver ? [getStandingCups(state.racks[0]).length, getStandingCups(state.racks[1]).length] : null,
        phase,
        lastAction,
        minute: live.startedAt && started ? Math.max(0, Math.floor(((isOver ? last?.time ?? now : now) - live.startedAt) / 60000)) : null,
        isOver,
        paused: !!live.paused && !isOver,
    };
};
