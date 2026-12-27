// Eindeutige Spiel-ID (UUID): verbindet Live-Spiel, gespeichertes Spiel, Livestream und Videoaufnahme.
// Sie steht als gameId im Match und wandert mit ihm ueberall hin (Handyspeicher, Abgleich, Datenbank, Aufnahme).
// Neu bei jedem Spielstart, auch bei einer Revanche. Rueckgaengig, Neuladen und Beitreten aendern sie nicht.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isGameId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

export const newGameId = (): string => {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    // randomUUID gibt es nur ueber https (z.B. nicht beim Testen ueber http im WLAN)
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
};
