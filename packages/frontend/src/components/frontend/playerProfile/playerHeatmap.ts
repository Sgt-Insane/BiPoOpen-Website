import { CUP_COUNT } from '@/components/frontend/biPoKnecht/knechtEngine';
import { createMissDistribution, getMissQuadrants, type MissDistribution } from '@/components/frontend/biPoKnecht/knechtQuadrants';
import { buildCupHistory, getTurnCupPositions } from '@/components/shared/MatchElement/cupHistory';

// Heatmap fuer das Spielerprofil: auf welche Becherposition (1-10, aus Sicht des Werfers) trifft jemand,
// und an welchem Becher landet der Ball auf der Kante (Knecht Pro).
// Aeltere Knecht-Spiele haben keine Re-Rack-Eintraege, ihr Becherverlauf passt dann nicht zusammen. Die Treffer zaehlen
// trotzdem: dort direkt die getroffene Position (gleiche Nummerierung, der letzte Becher zaehlt an der Spitze).

export type CupHeatmap = { hits: number[]; edges: number[]; games: number; misses: MissDistribution };

export const getPlayerCupHeatmap = (matches: Match[], playerName: string): CupHeatmap | null => {
    const nameLower = playerName.toLowerCase();
    const heatmap: CupHeatmap = { hits: Array(CUP_COUNT).fill(0), edges: Array(CUP_COUNT).fill(0), games: 0, misses: createMissDistribution() };

    matches.forEach(match => {
        if (!match.turns?.length) return;
        const teams = [match.team1, match.team2];
        const teamIndex = teams.findIndex(team => team.players.some(player => player.name.toLowerCase() === nameLower));
        if (teamIndex < 0) return;
        const playerIndex = teams[teamIndex].players.findIndex(player => player.name.toLowerCase() === nameLower);

        let history: ReturnType<typeof buildCupHistory> = null;
        try { history = buildCupHistory(match); } catch { /* wie ohne Verlauf */ }
        heatmap.games++;

        // Treffer auf das gegnerische Rack (eigene Becher und Strafbecher zaehlen nicht)
        if (history) {
            history[1 - teamIndex].phases.forEach(phase => Object.entries(phase.falls).forEach(([cup, fall]) => {
                if (fall.teamIndex === teamIndex && fall.playerIndex === playerIndex && fall.kind !== 'owncup' && fall.kind !== 'penalty')
                    heatmap.hits[Number(cup)]++;
            }));
        } else {
            match.turns.forEach(turn => {
                if (turn.teamIndex !== teamIndex || turn.playerIndex !== playerIndex || turn.type === 'owncup' || turn.type === 'penalty') return;
                getTurnCupPositions(turn).forEach(cup => { if (cup >= 0 && cup < CUP_COUNT) heatmap.hits[cup]++; });
            });
        }
        // Kanten: Nullwuerfe, die knapp neben einem Becher landeten
        match.turns.forEach(turn => {
            const edge = (turn.data as { edge?: { cup: number } } | undefined)?.edge;
            if (turn.type === 'miss' && edge && turn.teamIndex === teamIndex && turn.playerIndex === playerIndex && edge.cup >= 0 && edge.cup < CUP_COUNT)
                heatmap.edges[edge.cup]++;
        });
        // Fehlwuerfe: Feld um die Becher, die gerade standen. Ein kaputter Verlauf laesst nur dieses Spiel aus
        let quadrants: ReturnType<typeof getMissQuadrants> = new Map();
        try { quadrants = getMissQuadrants(match); } catch { /* ohne Felder */ }
        match.turns.forEach((turn, index) => {
            if (turn.teamIndex !== teamIndex || turn.playerIndex !== playerIndex) return;
            const quadrant = quadrants.get(index);
            if (quadrant) { heatmap.misses.quadrants[quadrant]++; heatmap.misses.total++; }
            const side = turn.type === 'airball' ? (turn.data as { side?: string } | null)?.side : undefined;
            if (side === 'links' || side === 'rechts') heatmap.misses.airballs[side]++;
        });
    });

    const { total, airballs } = heatmap.misses;
    return heatmap.hits.some(Boolean) || total || airballs.links || airballs.rechts ? heatmap : null;
};
