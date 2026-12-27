// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import OpenGame from '../../../backend/src/models/OpenGame';
import LeagueGame from '../../../backend/src/models/LeagueGame';
import Tournament from '../../../backend/src/models/Tournament';
import openGames from '../../../backend/src/controllers/OpenGame';
import leagueGames from '../../../backend/src/controllers/LeagueGame';
import tournaments from '../../../backend/src/controllers/Tournament';

// Das Backend hat keinen eigenen Testlauf. Ohne Datenbank: findById liefert ein Dokument, save macht nichts.
const team = (_id: string, ...scores: unknown[]) => ({ _id, players: scores.map((score, index) => ({ _id: `${_id}${index}`, name: `${_id}${index}`, score })) });

const call = async (controller: Function, model: any, document: any, body: unknown) => {
    document.save = async () => document;
    vi.spyOn(model, 'findById').mockResolvedValue(document);
    return new Promise<number>(resolve => {
        let code = 0;
        const res = { status: (value: number) => { code = value; return res; }, json: () => resolve(code) };
        controller({ body, params: {}, query: {} }, res, () => {});
    });
};

afterEach(() => vi.restoreAllMocks());

describe.each([
    ['Offenes Spiel', openGames.updateOpenGame, OpenGame],
    ['Ligaspiel', leagueGames.updateLeagueGame, LeagueGame],
] as [string, Function, any][])('Backend prueft Treffer beim Bearbeiten: %s', (_, controller, model) => {
    const update = (body: unknown) => call(controller, model, new model({ _id: '64b000000000000000000001', team1: team('a', 2, 1.25), team2: team('b', 10) }), body);

    it('nimmt ganze, halbe und schon gespeicherte Werte', async () => {
        expect(await update({ team1: team('a', 1.5, 1.5) })).toBe(201);
        expect(await update({ team1: team('a', 1.25, 2) })).toBe(201);
        expect(await update({ referee: 'x' })).toBe(201);
    });

    it('lehnt andere Bruchteile ab, auch als Pfad oder Objekt statt Liste', async () => {
        expect(await update({ team1: team('a', 0.3, 2) })).toBe(400);
        expect(await update({ 'team1.players.0.score': 0.3 })).toBe(400);
        expect(await update({ 'team1.players': team('a', -4).players })).toBe(400);
        expect(await update({ team1: { _id: 'a', players: team('a', 0.3).players[0] } })).toBe(400);
    });
});

describe('Backend prueft Turnier-Ergebnisse beim Bearbeiten des ganzen Turniers', () => {
    const update = (phase: string, score: number) => call(tournaments.updateTournament, Tournament, new Tournament({ name: 'T' }),
        { [phase]: { groups: [], matches: [[{ result: { team1Score: 10, team1Player1Score: score, team2Score: 3 } }]] } });

    it.each(['groupPhase', 'koPhase'])('%s', async phase => {
        expect(await update(phase, 8.5)).toBe(201);
        expect(await update(phase, 0.3)).toBe(400);
    });
});
