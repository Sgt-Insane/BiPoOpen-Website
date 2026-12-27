import { describe, expect, it } from 'vitest';
import type { KnechtAction } from '../biPoKnecht/knechtEngine';
import type { LiveGame } from '../biPoKnecht/knechtLive';
import { createRecordingLog, type RecordingInfo } from './recordingLog';

const match = { _id: 'm', team1: { _id: 't1', players: [{ _id: 'a', name: 'Anna', score: 0 }] }, team2: { _id: 't2', players: [{ _id: 'b', name: 'Ben', score: 0 }] } } as Match;
const device = (id: string) => ({ id, name: id, team: null, player: null, joinedAt: 1 });
const hit = (cup: number, time: number): KnechtAction => ({ type: 'throw', player: 0, outcome: 'hit', cup, time });
const miss = (time: number): KnechtAction => ({ type: 'throw', player: 0, outcome: 'miss', time });
const gameWith = (actions: KnechtAction[], extra: Partial<LiveGame> = {}): LiveGame => ({
    id: 'g', match, startTeamIndex: 0, startedAt: 1, actions, version: actions.length, status: 'live',
    devices: [device('x')], savingBy: null, endedBy: null, updatedAt: 1, ...extra,
});
const info: RecordingInfo = {
    startedAt: 100_000, startEventAt: 100_500, endedAt: 200_000, video: { file: 'v.mp4', mimeType: 'video/mp4', width: 1920, height: 1080, frameRate: 60 },
    camera: { label: 'Rückkamera', zoom: 1, exposureTime: null, iso: null, focusLocked: false }, leftTeam: 0, interruptions: [],
    clock: { offsetMs: null, errorMs: null, synced: false },
};

describe('Aufnahme: Wuerfe im Video finden', () => {
    it('gleicht verschieden gehende Uhren ueber die schnellste Uebertragung aus', () => {
        const log = createRecordingLog();
        // Das eintragende Handy geht 50 s nach
        const actions = [miss(60_000), miss(65_000), hit(4, 70_000)];
        log.observe(gameWith([]), 100_000);
        log.observe(gameWith(actions.slice(0, 1)), 110_900);
        log.observe(gameWith(actions.slice(0, 2)), 115_100);
        log.observe(gameWith(actions), 124_000);
        const [game] = log.build(info).games;
        expect(game.clockOffsetMs).toBe(50_100);
        expect(game.actions.map(action => action.videoSeconds)).toEqual([10.1, 15.1, 20.1]);
    });

    it('nennt Team, Spieler und die Becher vor dem Wurf', () => {
        const log = createRecordingLog();
        log.observe(gameWith([]), 100_000);
        log.observe(gameWith([hit(4, 1), miss(2), hit(0, 3)]), 101_000);
        const { actions } = log.build(info).games[0];
        expect(actions.map(action => [action.team, action.playerName])).toEqual([[0, 'Anna'], [0, 'Anna'], [1, 'Ben']]);
        expect(actions[1].pendingCups).toEqual([4]);
        expect(actions[1].standingCups).not.toContain(4);
        expect(actions[2].standingCups).toHaveLength(10);
    });

    it('laesst Wuerfe vor dem Start und zurueckgenommene Wuerfe weg', () => {
        const log = createRecordingLog();
        log.observe(gameWith([miss(90_000)]), 100_000);
        log.observe(gameWith([miss(90_000), hit(1, 110_000)]), 110_100);
        log.observe(gameWith([miss(90_000)]), 112_000);
        log.observe(gameWith([miss(90_000), hit(2, 113_000)]), 113_100);
        const { actions, undone } = log.build(info).games[0];
        expect(actions.map(action => action.videoSeconds)).toEqual([null, 13.1]);
        // Der zurueckgenommene bleibt als Zeitpunkt erhalten: dort ist keine Szene ohne Wurf
        expect(undone).toEqual([{ type: 'throw', time: 110_000, videoSeconds: 10.1 }]);
        expect(actions[1]).toMatchObject({ cup: 2 });
    });

    it('nimmt mit mehreren Handys die Ankunftszeit', () => {
        const log = createRecordingLog();
        const devices = [device('x'), device('y')];
        log.observe(gameWith([], { devices }), 100_000);
        log.observe(gameWith([miss(500_000)], { devices }), 110_000);
        log.observe(gameWith([miss(500_000), miss(20_000)], { devices }), 120_000);
        const [game] = log.build(info).games;
        expect(game.clockOffsetMs).toBeNull();
        expect(game.actions.map(action => action.videoSeconds)).toEqual([10, 20]);
    });

    // Kamera-Handy: seine Uhr geht 5 s nach (Serverzeit = Uhrzeit + 5000)
    const synced = { offsetMs: 5000, errorMs: 20, synced: true };
    const onServer = (action: KnechtAction): KnechtAction => ({ ...action, clock: 'server' });

    it('findet mit abgeglichenen Uhren auch bei mehreren Handys die genaue Videozeit', () => {
        const log = createRecordingLog();
        const devices = [device('x'), device('y')];
        const actions = [onServer(miss(104_000)), onServer(miss(115_000)), onServer(miss(125_250))];
        // Erster Wurf war vor der Aufnahme. Die anderen kommen verschieden spaet an.
        log.observe(gameWith(actions.slice(0, 1), { devices }), 100_000);
        log.observe(gameWith(actions.slice(0, 2), { devices }), 112_000);
        log.observe(gameWith(actions, { devices }), 121_000);
        const data = log.build({ ...info, clock: synced });
        expect(data).toMatchObject({ format: 2, clock: synced });
        expect(data.games[0].actions.map(action => [action.timeSource, action.videoSeconds])).toEqual([['server', null], ['server', 10], ['server', 20.25]]);
    });

    it('schaetzt ohne Abgleich des Kamera-Handys eine gemeinsame Uhr fuer alle abgeglichenen Handys', () => {
        const log = createRecordingLog();
        const devices = [device('x'), device('y')];
        const actions = [onServer(miss(115_000)), onServer(miss(125_000))];
        log.observe(gameWith([], { devices }), 100_000);
        log.observe(gameWith(actions.slice(0, 1), { devices }), 110_100);
        log.observe(gameWith(actions, { devices }), 123_000);
        const [game] = log.build(info).games;
        expect(game.actions.map(action => [action.timeSource, action.videoSeconds])).toEqual([['estimated', 10.1], ['estimated', 20.1]]);
    });

    it('nimmt nur fuer das Handy ohne Abgleich die Ankunftszeit', () => {
        const log = createRecordingLog();
        const devices = [device('x'), device('y')];
        log.observe(gameWith([], { devices }), 100_000);
        log.observe(gameWith([onServer(miss(115_000))], { devices }), 111_000);
        log.observe(gameWith([onServer(miss(115_000)), { ...miss(999_000), clock: 'local' }], { devices }), 120_000);
        const [game] = log.build({ ...info, clock: synced }).games;
        expect(game.actions.map(action => [action.timeSource, action.videoSeconds])).toEqual([['server', 10], ['arrival', 20]]);
    });

    it('trennt Spiele nach der Spiel-ID, auch wenn der leere Anfang der Revanche fehlt', () => {
        const log = createRecordingLog();
        const [first, second] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
        log.observe(gameWith([], { gameId: first }), 100_000);
        log.observe(gameWith([miss(110_000)], { gameId: first }), 110_000);
        // Anwurf wiederholt: dasselbe Spiel
        log.observe(gameWith([miss(110_000), miss(111_000)], { gameId: first, startedAt: 5 }), 111_000);
        // Aelteres Backend: die ID steht nur im match
        log.observe(gameWith([miss(130_000)], { match: { ...match, gameId: second }, startedAt: 9 }), 130_000);
        const { games } = log.build(info);
        expect(games.map(game => [game.gameId, game.liveId, game.actions.length])).toEqual([[first, 'g', 2], [second, 'g', 1]]);
    });

    it('behaelt bei einer Revanche das fertige Spiel, aber kein zurueckgesetztes', () => {
        const log = createRecordingLog();
        const finished: KnechtAction[] = [{ type: 'deathcup', player: 0, time: 110_000 }];
        log.observe(gameWith([]), 100_000);
        log.observe(gameWith(finished), 110_000);
        log.observe(gameWith([], { startTeamIndex: null }), 115_000);
        log.observe(gameWith([], { startedAt: 2 }), 116_000);
        log.observe(gameWith([miss(120_000)], { startedAt: 2 }), 120_000);
        expect(log.build(info).games.map(game => game.actions.length)).toEqual([1, 1]);

        // Zurueck bis vor den Anwurf: kein eigenes Spiel
        const reset = createRecordingLog();
        reset.observe(gameWith([]), 100_000);
        reset.observe(gameWith([miss(110_000)]), 110_000);
        reset.observe(gameWith([], { startTeamIndex: null }), 111_000);
        reset.observe(gameWith([miss(120_000)], { startedAt: 2 }), 120_000);
        expect(reset.build(info).games.map(game => game.actions[0].time)).toEqual([120_000]);
    });
});
