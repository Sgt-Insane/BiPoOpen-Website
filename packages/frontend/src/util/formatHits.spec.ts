import { describe, it, expect } from 'vitest';
import { formatAverage, formatHits } from './formatHits';

describe('formatHits', () => {
    it('zeigt halbe Treffer mit Komma und keine Rechenreste', () => {
        expect(formatHits(10)).toBe('10');
        expect(formatHits(1.5)).toBe('1,5');
        expect(formatHits(0.1 + 0.2)).toBe('0,3');
        expect(formatHits(2.9999999)).toBe('3');
        expect(formatHits(1 / 3)).toBe('0,33');
        expect(formatAverage(3.5)).toBe('3,50');
    });
});
