import { describe, expect, it } from 'vitest';
import { getHitCups } from './stickerData';
import { getBrightness, getCoverCrop, getThemeForBrightness } from './stickerRender';

describe('getCoverCrop', () => {
    it('schneidet Querformat links und rechts ab', () => {
        expect(getCoverCrop(4000, 1920)).toEqual({ x: 1460, y: 0, w: 1080, h: 1920 });
    });
    it('schneidet hohe Fotos oben und unten ab', () => {
        expect(getCoverCrop(540, 1960)).toEqual({ x: 0, y: 500, w: 540, h: 960 });
    });
    it('laesst das Story-Format ganz', () => {
        expect(getCoverCrop(2160, 3840)).toEqual({ x: 0, y: 0, w: 2160, h: 3840 });
    });
});

describe('Schriftfarbe passend zum Foto', () => {
    it('dunkle Schrift nur auf hellen Fotos', () => {
        expect(getThemeForBrightness(getBrightness([255, 255, 255, 255, 230, 230, 230, 255]))).toBe('dark');
        expect(getThemeForBrightness(getBrightness([20, 30, 40, 255]))).toBe('light');
        expect(getBrightness([100, 100, 100, 255])).toBeCloseTo(100);
    });
});

describe('Trefferbild', () => {
    it('zaehlt nur den Becher, in den der Ball fiel', () => {
        const turn = (type: Turn['type'], playerIndex: number, data: Record<string, number>) => ({ type, teamIndex: 0, playerIndex, time: 1, data }) as unknown as Turn;
        const players = [{ name: 'A' }, { name: 'B' }];
        const match = { team1: { players }, team2: { players }, turns: [
            turn('hit', 0, { cupIndex1: 4 }), turn('bomb', 1, { cupIndex1: 4, cupIndex2: 7, cupIndex3: 8 }), turn('bouncer', 0, { cupIndex1: 0, cupIndex2: 9 }),
        ] } as unknown as Match;
        expect(getHitCups(match, 0, 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
        expect(getHitCups(match, 0, 1)).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
        expect(getHitCups(match, 1, 0).every(count => count === 0)).toBe(true);
    });
});
