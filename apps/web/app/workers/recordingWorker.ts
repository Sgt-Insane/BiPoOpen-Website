import { RECORDING_FOLDER, type RecordingJob } from './recordingJobs';

// Schreibt Aufnahmen Stueck fuer Stueck in den privaten Speicher des Browsers (OPFS). So liegt das Video nie ganz im
// Arbeitsspeicher, und nach einem Absturz ist alles bis zum letzten Stueck noch da. Nur im Worker gibt es den
// direkten Dateizugriff (createSyncAccessHandle), der ohne Zwischenkopie schreibt.

// Fehlt in den DOM-Typen (nur in der Worker-Bibliothek)
type SyncHandle = { write: (data: Uint8Array, options?: { at: number }) => number; truncate: (size: number) => void; flush: () => void; close: () => void };

const handles = new Map<string, { handle: SyncHandle; size: number }>();

const openFile = async (file: string): Promise<SyncHandle> => {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle(RECORDING_FOLDER, { create: true });
    const entry = await folder.getFileHandle(file, { create: true });
    return (entry as unknown as { createSyncAccessHandle: () => Promise<SyncHandle> }).createSyncAccessHandle();
};

const writeAll = (handle: SyncHandle, data: Uint8Array, at: number) => {
    if (handle.write(data, { at }) !== data.byteLength) throw new Error('Speicher voll');
    handle.flush();
};

const run = async (job: RecordingJob) => {
    if (job.type === 'open') {
        handles.set(job.file, { handle: await openFile(job.file), size: 0 });
    } else if (job.type === 'append') {
        const entry = handles.get(job.file);
        if (!entry) throw new Error('Datei ist nicht offen');
        const data = new Uint8Array(await job.data.arrayBuffer());
        writeAll(entry.handle, data, entry.size);
        entry.size += data.byteLength;
    } else if (job.type === 'write') {
        const handle = await openFile(job.file);
        try {
            const data = new TextEncoder().encode(job.text);
            writeAll(handle, data, 0);
            handle.truncate(data.byteLength);
        } finally {
            handle.close();
        }
    } else {
        handles.get(job.file)?.handle.close();
        handles.delete(job.file);
    }
};

// Nacheinander: die Reihenfolge der Videostuecke muss stimmen
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<{ id: number; job: RecordingJob }>) => {
    queue = queue.then(async () => {
        let error: string | null = null;
        try { await run(data.job); } catch (reason) { error = reason instanceof Error ? reason.message : String(reason); }
        (self as unknown as Worker).postMessage({ id: data.id, error });
    });
};
