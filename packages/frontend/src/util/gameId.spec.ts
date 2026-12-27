import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildKnechtMatch, toNewGame, toRematch } from '@/components/frontend/biPoKnecht/KnechtUtilFunctions';
import { useBiPoKnecht } from '@/components/frontend/biPoKnecht/useBiPoKnecht';
import { KNECHT_RULES } from '@/components/frontend/biPoKnecht/knechtEngine';
import { addDemoGame, clearDemoGames, getDemoGames } from './demoGames';
import { isGameId, newGameId } from './gameId';

const team = (name: string): Team => ({ _id: 'placeholder', players: [{ _id: 'placeholder', name, score: 0 }] });
const template = (): Match => ({ _id: 'placeholder', team1: team('Anna'), team2: team('Ben') });

describe('Spiel-ID', () => {
    beforeEach(clearDemoGames);
    afterEach(() => { vi.unstubAllGlobals(); });

    it('ist auch ohne randomUUID (http) eine gueltige, neue UUID', () => {
        const { getRandomValues } = crypto;
        vi.stubGlobal('crypto', { getRandomValues: getRandomValues.bind(crypto) });
        const ids = [newGameId(), newGameId()];
        expect(ids.every(isGameId)).toBe(true);
        expect(ids[0]).not.toBe(ids[1]);
    });

    it('entsteht bei jedem Spielstart neu, auch wenn die Vorlage schon eine hat', () => {
        const first = toNewGame(template());
        expect(isGameId(first.gameId)).toBe(true);
        expect(toNewGame(first).gameId).not.toBe(first.gameId);
        const rematch = toRematch(first);
        expect(isGameId(rematch.gameId)).toBe(true);
        expect(rematch.gameId).not.toBe(first.gameId);
    });

    it('Spielstart und Revanche bekommen die aktuelle Regelversion, sie steht im gespeicherten Spiel', () => {
        const { knechtRules: _knechtRules, ...old } = toNewGame(template());
        expect(toNewGame(template()).knechtRules).toBe(KNECHT_RULES);
        expect(toRematch(old).knechtRules).toBe(KNECHT_RULES);
        const save = (match: Match) => {
            const game = useBiPoKnecht(match);
            game.start(0);
            game.deathcup();
            return buildKnechtMatch(match, game.state.value).knechtRules;
        };
        expect(save(toNewGame(template()))).toBe(KNECHT_RULES);
        // Laufendes Spiel von frueher: bleibt ohne Version
        expect(save(old)).toBeUndefined();
    });

    it('bleibt beim Werfen und Zuruecknehmen und steht im gespeicherten Spiel', () => {
        const match = toNewGame(template());
        const id = match.gameId;
        const game = useBiPoKnecht(match);
        game.start(0);
        game.throwMiss('miss');
        game.undo();
        game.deathcup();
        expect(buildKnechtMatch(match, game.state.value).gameId).toBe(id);
    });

    it('speichert dasselbe Spiel nur einmal, der letzte Stand gilt', () => {
        const match = toNewGame(template());
        addDemoGame('open', match);
        addDemoGame('open', { ...match, referee: 'Rita' });
        addDemoGame('open', template());
        addDemoGame('open', template());
        expect(getDemoGames('open').map(game => game.referee)).toEqual(['Rita', undefined, undefined]);
    });
});
