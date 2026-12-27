import { fetchPlayerProfileImage } from '@/components/frontend/playerProfile/PlayerProfileImageMapping';

// Profilbilder fuer das Story-Overlay. Als Datei geladen statt direkt per Adresse: sonst sperrt der Browser das fertige Bild
// (fremde Quelle) und es liesse sich weder teilen noch speichern. Ohne Bild oder ohne Netz bleibt das Overlay ohne Portraet.

const TIMEOUT = 4000;
const cache = new Map<string, Promise<HTMLImageElement | null>>();

const load = async (name: string): Promise<HTMLImageElement | null> => {
    const url = await fetchPlayerProfileImage(name);
    if (!url) return null;
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) return null;
    const objectUrl = URL.createObjectURL(await response.blob());
    try {
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
        return image;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
};

const giveUp = () => new Promise<null>(resolve => setTimeout(() => resolve(null), TIMEOUT));

export const loadPortraits = async (names: string[]): Promise<Map<string, HTMLImageElement>> => {
    const entries = await Promise.all(names.map(async name => {
        if (!cache.has(name)) cache.set(name, load(name).catch(() => null));
        return [name, await Promise.race([cache.get(name)!, giveUp()])] as const;
    }));
    return new Map(entries.filter((entry): entry is readonly [string, HTMLImageElement] => !!entry[1]));
};
