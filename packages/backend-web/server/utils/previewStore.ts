import { createHash } from 'node:crypto';

// Bilder, die eine Seite beim Rendern angemeldet hat. Die Adresse ist eine Pruefsumme des Inhalts:
// Neuer Inhalt = neue Adresse, und niemand kann sich ein Bild mit eigenem Text zusammenbauen.
// Nach einem Neustart ist die Liste leer, bis die Seite das naechste Mal geladen wird. So lange kommt das Logo
const MAX_PREVIEWS = 2000;
const MAX_IMAGES = 40;

const previews = new Map<string, Preview>();
const images = new Map<string, Promise<Buffer>>();

const put = <T>(map: Map<string, T>, key: string, value: T, max: number) => {
    map.delete(key);
    map.set(key, value);
    if (map.size > max) map.delete(map.keys().next().value!);
};

export const addPreview = (preview: Preview) => {
    const id = createHash('sha256').update(JSON.stringify(preview)).digest('hex').slice(0, 20);
    put(previews, id, preview, MAX_PREVIEWS);
    return `/vorschau/${id}.png`;
};

export const getPreviewImage = (id: string): Promise<Buffer> | null => {
    const preview = previews.get(id);
    if (!preview) return null;
    const image = images.get(id) ?? drawPreview(preview);
    put(images, id, image, MAX_IMAGES);
    image.catch(() => images.delete(id));
    return image;
};
