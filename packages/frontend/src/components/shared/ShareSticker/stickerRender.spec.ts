import { describe, expect, it } from 'vitest';
import { getCoverCrop } from './stickerRender';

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
