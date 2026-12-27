import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from '../src/index';
import type { LegacyData, LegacyGame } from '../src/import/legacy';
import { load } from '../src/import/load';
import { report } from '../src/import/report';
import { getEvents, transform } from '../src/import/transform';
import { migrate } from '../src/migrate';

const game = (id: string, names: [string[], string[]], scores: [number[], number[]], extra: Partial<LegacyGame> = {}): LegacyGame => ({
    _id: id,
    team1: { players: names[0].map((name, index) => ({ name, score: scores[0][index]! })) },
    team2: { players: names[1].map((name, index) => ({ name, score: scores[1][index]! })) },
    time: 1_700_000_000_000 + Number(id.replace(/\D/g, '')),
    ...extra,
});

const league = { season: '2026-27', league: 1 };
const team = (id: string, players: [string, string]) => ({ _id: id, name: `Team ${id}`, players });

const data: LegacyData = {
    openGames: [
        game('o1', [['Anna Alt', 'Ben Bunt'], ['Cem Blau', '']], [[6, 4], [3.5, 4]]),
        // Gleiche Person in anderer Schreibweise
        game('o2', [['anna  alt '], ['Rene Rot']], [[10], [2]]),
        game('o3', [['René Rot'], ['Cem Blau']], [[1], [10]], {
            referee: 'Unbekannt',
            turns: [
                { type: 'miss', teamIndex: 0, playerIndex: 0, time: 10 },
                { type: 'hit', teamIndex: 1, playerIndex: 0, time: 20, data: { cupIndex: 3 } },
            ],
            events: [
                { kind: 'turnStart', teamIndex: 0, afterTurnIndex: 0, time: 5 },
                { kind: 'reRack', teamIndex: 1, afterTurnIndex: 2 },
            ],
        }),
    ],
    leagueGames: [
        game('l1', [['4Fisch'], ['Hopfenstreife']], [[10], [8]], league),
        game('l2', [['Wonne'], ['Ostgold']], [[7], [10]], { season: '2026-27', cupId: 'c1', cupRound: 0 }),
    ],
    leagueCups: [{
        _id: 'c1', season: '2026-27', name: 'BiPo League Cup',
        participants: ['Wonne', 'Ostgold', '4Fisch'].map(teamName => ({ teamName, league: 1 })),
        rounds: [{ name: '1. Runde', bestOf: 1, pairings: [{ team1: 'Ostgold', team2: 'Wonne' }], byes: ['4Fisch'] }],
    }],
    tournaments: [{
        _id: 't1', name: 'Weck BiPo Open 2020',
        teams: [team('a', ['Anna Alt', 'Ben Bunt']), team('b', ['Cem Blau', 'Rene Rot'])],
        groupPhase: {
            groups: [{ teams: [{ teamID: 'a' }, { teamID: 'b' }] }],
            matches: [[{ _id: 'm1', team1ID: 'a', team2ID: 'b', result: { team1Score: 10, team2Score: 7 } }]],
        },
        koPhase: { matches: [[{ _id: 'm2', team1ID: 'a', team2ID: 'b', result: { team1Score: 4, team2Score: 10, team1Player1Score: 1, team1Player2Score: 3, team2Player1Score: 5, team2Player2Score: 5 } }, { _id: 'm3' }]] },
        settings: { trackPlayerShots: true, fixedGroupAmmount: '1', advancingTeamsPerGroup: 2 },
    }],
    shots: [{ _id: 's1', name: 'Cem Blau', createdAt: 1_700_000_000_500, gameTime: 1_700_000_000_003 }],
};

describe('transform', () => {
    const rows = transform(data);

    it('legt Schreibweisen zusammen, aehnliche Namen aber nicht', () => {
        expect(rows.players.filter(player => player.name === 'Anna Alt')).toHaveLength(1);
        expect(rows.players.filter(player => player.slug.startsWith('rene-rot')).map(player => player.slug).sort()).toEqual(['rene-rot', 'rene-rot-2']);
    });

    it('korrigiert bekannte Schreibfehler', () => {
        const typo = transform({ ...data, openGames: [game('o9', [['Luisa Wieneke'], ['luisa wienecke']], [[10], [5]])] });
        expect(typo.players.filter(player => player.name.startsWith('Luisa')).map(player => player.name)).toEqual(['Luisa Wieneke']);
    });

    it('vergibt bei jedem Lauf dieselben ids', () => {
        expect(transform(data)).toEqual(rows);
    });

    it('ordnet Ereignisse vor dem richtigen Wurf ein', () => {
        expect(getEvents(data.openGames[2]!).map(event => event.type)).toEqual(['turnStart', 'miss', 'hit', 'reRack']);
    });

    it('lehnt unbekannte Wurfdaten ab', () => {
        const broken = { ...data.openGames[2]!, turns: [{ type: 'hit', teamIndex: 0, playerIndex: 0, time: 1, data: { cupIndex: 42 } }] };
        expect(() => getEvents(broken)).toThrow();
    });
});

describe('Datenbank', () => {
    let server: PGLiteSocketServer;
    let db: Db;

    beforeAll(async () => {
        const postgres = await PGlite.create();
        server = new PGLiteSocketServer({ db: postgres, port: 0, host: '127.0.0.1' });
        await server.start();
        const url = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
        const folder = fileURLToPath(new URL('../prisma/migrations', import.meta.url));
        expect(await migrate(url, folder)).not.toHaveLength(0);
        expect(await migrate(url, folder)).toHaveLength(0);
        db = createDb(url, 1);
        await load(db, transform(data));
    });
    afterAll(async () => {
        await db?.$disconnect();
        await server?.stop();
    });

    it('stimmt mit den alten Daten ueberein', async () => {
        expect(await report(db, data)).toEqual([]);
    });

    it('meldet Abweichungen im Pruefbericht', async () => {
        const changed = structuredClone(data);
        changed.openGames[0]!.team1.players[0]!.score = 5;
        expect((await report(db, changed)).join()).toContain('Spieler anna alt');
    });

    it('speichert ein Freilos als Paarung ohne Gegner', async () => {
        const byes = await db.matchup.findMany({ where: { isBye: true }, include: { team1: true } });
        expect(byes.map(bye => [bye.team1?.name, bye.team2Id])).toEqual([['4Fisch', null]]);
    });

    it('verhindert ein Spiel, dessen Paarung aus einer anderen Stage stammt', async () => {
        const cupGame = await db.game.findFirstOrThrow({ where: { stage: { type: 'cup_round' } } });
        const other = await db.stage.findFirstOrThrow({ where: { type: 'group' } });
        await expect(db.game.update({ where: { id: cupGame.id }, data: { stageId: other.id } })).rejects.toThrow();
    });
});
