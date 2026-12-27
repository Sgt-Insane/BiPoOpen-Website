import { randomUUID } from "crypto";

// Eindeutige Spiel-ID (UUID): verbindet Live-Spiel, gespeichertes Spiel, Livestream und Videoaufnahme.
// Sie entsteht auf dem Handy bei jedem Spielstart, auch bei einer Revanche im selben Live-Spiel.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Ungueltige Angaben fallen weg (aeltere Seite: ohne ID)
export const cleanGameId = (raw: unknown): string | undefined =>
    typeof raw === 'string' && UUID.test(raw) ? raw.toLowerCase() : undefined;

type Progress = { actions?: unknown[] | null; startTeamIndex?: number | null };

// ID eines Live-Spiels: die vom Handy, sonst die bisherige. Schickt eine aeltere Seite keine ID und setzt das Spiel
// auf leer zurueck (Revanche), ist es ein neues Spiel mit neuer ID.
export const resolveGameId = (raw: unknown, current?: (Progress & { gameId?: string | null }) | null, next?: Progress): string => {
    const isRematch = !!current?.actions?.length && !next?.actions?.length && next?.startTeamIndex === null;
    return cleanGameId(raw) ?? (isRematch ? undefined : cleanGameId(current?.gameId)) ?? randomUUID();
};

// Aenderung an einem gespeicherten Spiel: eine vorhandene ID bleibt, eine fehlende darf ergaenzt werden
export const keepGameId = (body: any, current: unknown) => {
    if (!body || !('gameId' in body)) return body;
    const { gameId, ...rest } = body;
    const next = cleanGameId(current) ?? cleanGameId(gameId);
    return next ? { ...rest, gameId: next } : rest;
};

// Unique-Index in MongoDB verletzt: dasselbe Spiel wurde gerade schon gespeichert
export const isDuplicateKey = (error: unknown) => (error as { code?: unknown } | null)?.code === 11000;
