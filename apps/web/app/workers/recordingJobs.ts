// Auftraege an recordingWorker.ts (eigene Datei: der Worker selbst darf nicht auf der Seite geladen werden)
export const RECORDING_FOLDER = 'recordings';
export type RecordingJob =
    | { type: 'open' | 'close'; file: string }
    | { type: 'append'; file: string; data: Blob }
    | { type: 'write'; file: string; text: string };
