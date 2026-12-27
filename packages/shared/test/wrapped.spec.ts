import { describe, expect, it } from 'vitest';
import { getWrappedYear, isWrappedSeason } from '../src';

describe('Wrapped', () => {
    const at = (...date: [number, number, number, number?]) => new Date(...date).getTime();

    it('erscheint am 4. Dezember um 18 Uhr', () => {
        expect(getWrappedYear(at(2026, 11, 4, 17))).toBe(2025);
        expect(getWrappedYear(at(2026, 11, 4, 18))).toBe(2026);
        expect(getWrappedYear(at(2027, 5, 1))).toBe(2026);
    });
    it('steht bis Ende Januar auf der Startseite', () => {
        expect(isWrappedSeason(at(2026, 11, 24))).toBe(true);
        expect(isWrappedSeason(at(2027, 0, 31, 23))).toBe(true);
        expect(isWrappedSeason(at(2027, 1, 1))).toBe(false);
        expect(isWrappedSeason(at(2026, 11, 4, 17))).toBe(false);
    });
});
