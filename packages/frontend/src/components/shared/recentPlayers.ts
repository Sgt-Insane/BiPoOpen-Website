import { getDeviceStorage } from '@/util/deviceStorage';
import { normalizePlayerSearch } from './playerNameSearch';

// Auf diesem Handy zuletzt eingetragene Spieler, neueste zuerst: stehen bei den Vorschlaegen ganz oben,
// damit man die Leute vom aktuellen Abend sofort findet (Spiel eintragen, Knecht starten, Lobby).

const STORAGE_KEY = 'bipo_recent_players';
const MAX_RECENT = 24;

export const getRecentPlayers = (): string[] => {
    try {
        const stored: unknown = JSON.parse(getDeviceStorage().getItem(STORAGE_KEY) ?? '[]');
        return Array.isArray(stored) ? stored.filter((name): name is string => typeof name === 'string') : [];
    } catch {
        return [];
    }
};

// names in der Reihenfolge des Eintragens: der letzte steht danach ganz oben
export const rememberPlayers = (names: string[]) => {
    const seen = new Set<string>();
    const recent = [...names.map(name => name.trim()).reverse(), ...getRecentPlayers()].filter(name => {
        const key = normalizePlayerSearch(name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    }).slice(0, MAX_RECENT);
    try { getDeviceStorage().setItem(STORAGE_KEY, JSON.stringify(recent)); } catch { /* Speicher voll oder gesperrt */ }
};
