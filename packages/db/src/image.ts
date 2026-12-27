import { imageSize } from 'image-size';

const MIME_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const MAX_PIXELS = 4096;

// Den Typ bestimmt der Inhalt, nicht die Endung. null = kein Bild, das wir annehmen
export const readImageInfo = (bytes: Uint8Array) => {
    try {
        const { width, height, type } = imageSize(bytes);
        const mime = MIME_TYPES[type ?? ''];
        return mime && width <= MAX_PIXELS && height <= MAX_PIXELS ? { mime, width, height } : null;
    } catch {
        return null;
    }
};
