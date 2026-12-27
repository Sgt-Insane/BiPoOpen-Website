import { describe, it, expect } from 'vitest';
import {
    applySidesToMatch, canToggleHalf, formatScore, getScoreChances, isHalfMissing, isImpossibleScore, sidesToNewMatch, toggleHalf, withHits,
    type GameEntrySide,
} from './gameEntry';

const sides = (name1?: string): GameEntrySide[] => [
    { name: name1, players: [{ name: 'Matthias', score: 6 }, { name: 'Simon', score: 4 }] },
    { players: [{ name: 'Lena', score: 3 }, { name: 'Jonas', score: 2 }] },
];

describe('gameEntry Teamname', () => {
    it('uebernimmt einen optionalen Teamnamen ins Spiel', () => {
        const match = sidesToNewMatch(sides('  Die Knechte  '));
        expect(match.team1.name).toBe('Die Knechte');
        expect(match.team2.name).toBeUndefined();
    });

    it('entfernt den Teamnamen, wenn er beim Bearbeiten geleert wird', () => {
        const match = sidesToNewMatch(sides('Die Knechte'));
        expect(applySidesToMatch(match, sides('')).team1.name).toBeUndefined();
        expect(applySidesToMatch(match, sides('Becherbande')).team1.name).toBe('Becherbande');
    });
});

describe('gameEntry unmoeglicher Spielstand', () => {
    it('laesst normale Spiele und Sonderfaelle unter 10 durch', () => {
        expect(isImpossibleScore(10, 7)).toBe(false);
        expect(isImpossibleScore(0, 10)).toBe(false);
        expect(isImpossibleScore(6, 4)).toBe(false);
    });
    it('laesst Verlaengerungen durch', () => {
        expect(isImpossibleScore(13, 10)).toBe(false);
        expect(isImpossibleScore(12, 13)).toBe(false);
        expect(isImpossibleScore(16, 14)).toBe(false);
    });
    it('blockiert Staende, die es nicht geben kann', () => {
        expect(isImpossibleScore(20, 16)).toBe(true);   // 2 gegen 2 mit je 10 Treffern
        expect(isImpossibleScore(12, 5)).toBe(true);    // ueber 10 ohne Verlaengerung
        expect(isImpossibleScore(11, 9)).toBe(true);
        expect(isImpossibleScore(13, 13)).toBe(true);
    });
});

describe('gameEntry halbe Treffer', () => {
    const side = (...scores: (number | null)[]): GameEntrySide => ({ players: scores.map((score, index) => ({ name: `P${index}`, score })) });

    it('schaltet den halben Treffer um und behaelt ihn bei einer anderen Zahl', () => {
        expect(toggleHalf(4)).toBe(4.5);
        expect(toggleHalf(4.5)).toBe(4);
        expect(withHits(4.5, 5)).toBe(5.5);
        expect(withHits(4, 5)).toBe(5);
        expect(withHits(null, 5)).toBe(5);
        expect(withHits(3.333, 3)).toBe(3);
        expect(formatScore(6.5)).toBe('6,5');
    });

    it('bietet den Schalter nur in Teams an, ein halber Wert bleibt abschaltbar', () => {
        expect(canToggleHalf(side(4), 4)).toBe(false);
        expect(canToggleHalf(side(4.5), 4.5)).toBe(true);
        expect(canToggleHalf(side(4, null), 4)).toBe(true);
    });

    it('erkennt, dass der zweite halbe Treffer fehlt', () => {
        expect(isHalfMissing(side(4.5, 2))).toBe(true);
        expect(isHalfMissing(side(4.5, 2.5))).toBe(false);
        expect(isHalfMissing(side(4, 2))).toBe(false);
        expect(isHalfMissing(side(4.5))).toBe(false);
    });

    it('schlaegt zum halben Mitspieler die passende ganze Zahl vor (4,5 -> 5 plus halber)', () => {
        const chances = getScoreChances([side(4.5, null), side(7)], 0, 1, 21);
        expect(chances.indexOf(Math.max(...chances))).toBe(5);
    });
});
