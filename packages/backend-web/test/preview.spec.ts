import { describe, expect, it } from 'vitest';
import { addPreview, getPreviewImage } from '../server/utils/previewStore';

describe('Vorschaubilder', () => {
    it('gibt gleichem Inhalt dieselbe Adresse und neuem eine neue', () => {
        const path = addPreview({ title: 'Regeln', text: 'So geht es' });
        expect(path).toMatch(/^\/vorschau\/[0-9a-f]{20}\.png$/);
        expect(addPreview({ title: 'Regeln', text: 'So geht es' })).toBe(path);
        expect(addPreview({ title: 'Regeln', text: 'Anders' })).not.toBe(path);
    });
    it('zeichnet nur angemeldete Bilder', () => { expect(getPreviewImage('0123456789abcdef0123')).toBeNull(); });
});
