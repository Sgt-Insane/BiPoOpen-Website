import { describe, expect, it } from 'vitest';
import { KNECHT_FORMATIONS } from '@/components/frontend/biPoKnecht/knechtFormations';
import { LEAGUE_PLAYER_DATA } from '@/components/frontend/league/LeaguePlayersData';
import { getPlayerFormations } from './playerFormations';

const player = (name: string) => ({ name, score: 0 });
const turn = (teamIndex: number, playerIndex: number, type: Turn['type'], data: object) => ({ teamIndex, playerIndex, type, data, time: 0 }) as unknown as Turn;
const game = (turns: Turn[], team1 = ['Anna', 'Cleo'], team2 = ['Ben', 'Dora']) =>
    ({ _id: 'x', team1: { players: team1.map(player) }, team2: { players: team2.map(player) }, turns }) as unknown as Match;

const thrown = (matches: Match[], name: string) => Object.fromEntries(
    getPlayerFormations(matches, name).filter(entry => entry.count).map(entry => [entry.formation.name, entry.count]));

describe('getPlayerFormations', () => {
    it('listet ohne Knecht-Spiele alle Formationen als noch nie geworfen', () => {
        const formations = getPlayerFormations([], 'Anna');
        expect(formations.map(entry => entry.formation.name)).toEqual(KNECHT_FORMATIONS.map(formation => formation.name));
        expect(formations.every(entry => entry.count === 0)).toBe(true);
    });

    it('zaehlt die Formation fuer beide Partner, egal wer sie wirft, aber nicht fuer die Gegner', () => {
        // Becher 5 fehlt: Arschlochbecher. Danach 2 und 3: Friedrich
        const match = game([turn(0, 0, 'hit', { cupIndex: 4 }), turn(0, 1, 'hit', { cupIndex: 1 }), turn(0, 1, 'hit', { cupIndex: 2 })]);
        expect(thrown([match, match], 'anna')).toEqual({ 'Arschlochbecher': 2, 'Friedrich': 2 });
        expect(thrown([match], 'Cleo')).toEqual({ 'Arschlochbecher': 1, 'Friedrich': 1 });
        expect(thrown([match], 'Ben')).toEqual({});
    });

    it('zaehlt eigene Becher und Strafbecher nicht', () => {
        expect(thrown([game([turn(0, 0, 'owncup', { cups: [4] })])], 'Anna')).toEqual({});
        expect(thrown([game([turn(0, 0, 'penalty', { cups: [4], card: 'red' })])], 'Anna')).toEqual({});
    });

    it('zaehlt Liga-Spiele unter dem Teamnamen', () => {
        const { playerName, teamName } = LEAGUE_PLAYER_DATA[0];
        expect(thrown([game([turn(0, 0, 'hit', { cupIndex: 4 })], [teamName], ['Gegner'])], playerName)).toEqual({ 'Arschlochbecher': 1 });
    });
});
