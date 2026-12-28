import { RECORDING_FOLDER, type RecordingJob } from "../workers/recordingJobs";

// Gespeicherte Aufnahmen auf diesem Handy: je Aufnahme ein Video und eine JSON-Datei mit gleichem Namen.
// Kann der Browser nicht direkt in Dateien schreiben, bleibt das Video bis zum Speichern im Arbeitsspeicher.

export type SavedRecording = {
  name: string;
  video: File | null;
  data: File | null;
};

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<
  number,
  { resolve: () => void; reject: (error: Error) => void }
>();

const rejectAll = () => {
  waiting.forEach((entry) =>
    entry.reject(new Error("Speichern nicht möglich")),
  );
  waiting.clear();
  worker?.terminate();
  worker = null;
};

const send = (job: RecordingJob) =>
  new Promise<void>((resolve, reject) => {
    if (!worker) {
      worker = new Worker(
        new URL("../workers/recordingWorker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = ({
        data,
      }: MessageEvent<{ id: number; error: string | null }>) => {
        const entry = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.error) entry?.reject(new Error(data.error));
        else entry?.resolve();
      };
      worker.onerror = rejectAll;
    }
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, job });
  });

const getFolder = async (): Promise<FileSystemDirectoryHandle> =>
  (await navigator.storage.getDirectory()).getDirectoryHandle(
    RECORDING_FOLDER,
    { create: true },
  );

export type RecordingWriter = {
  inMemory: boolean;
  append: (data: Blob) => Promise<void>;
  writeData: (text: string) => Promise<void>;
  finish: () => Promise<SavedRecording>;
};

export const createRecordingWriter = async (
  name: string,
  videoFile: string,
  mimeType: string,
): Promise<RecordingWriter> => {
  const dataFile = `${name}.json`;
  let text = "";
  const toDataFile = () =>
    new File([text], dataFile, { type: "application/json" });
  try {
    await send({ type: "open", file: videoFile });
    return {
      inMemory: false,
      append: (data) => send({ type: "append", file: videoFile, data }),
      writeData: async (value) => {
        text = value;
        await send({ type: "write", file: dataFile, text: value });
      },
      finish: async () => {
        await send({ type: "close", file: videoFile });
        const file = await (
          await (await getFolder()).getFileHandle(videoFile)
        ).getFile();
        return {
          name,
          video: new File([file], videoFile, { type: mimeType }),
          data: toDataFile(),
        };
      },
    };
  } catch {
    const chunks: Blob[] = [];
    return {
      inMemory: true,
      append: async (data) => {
        chunks.push(data);
      },
      writeData: async (value) => {
        text = value;
      },
      finish: async () => ({
        name,
        video: new File(chunks, videoFile, { type: mimeType }),
        data: toDataFile(),
      }),
    };
  }
};

const VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
};

// Neueste zuerst
export const listRecordings = async (): Promise<SavedRecording[]> => {
  const recordings = new Map<string, SavedRecording>();
  try {
    const folder = (await getFolder()) as FileSystemDirectoryHandle & {
      values: () => AsyncIterable<FileSystemHandle>;
    };
    for await (const entry of folder.values()) {
      if (entry.kind !== "file") continue;
      const [, name, extension] = /^(.*)\.(\w+)$/.exec(entry.name) ?? [];
      if (!name) continue;
      const file = await (entry as FileSystemFileHandle).getFile();
      const recording = recordings.get(name) ?? {
        name,
        video: null,
        data: null,
      };
      if (extension === "json") recording.data = file;
      else
        recording.video = new File([file], entry.name, {
          type: VIDEO_TYPES[extension!] ?? "",
        });
      recordings.set(name, recording);
    }
  } catch {
    /* kein Dateispeicher: nichts gespeichert */
  }
  return [...recordings.values()].sort((a, b) => b.name.localeCompare(a.name));
};

export const deleteRecording = async (recording: SavedRecording) => {
  const folder = await getFolder();
  for (const file of [recording.video, recording.data])
    if (file)
      await folder.removeEntry(file.name).catch((error: DOMException) => {
        if (error.name !== "NotFoundError") throw error;
      });
};

// Freier Speicher in Bytes, null = unbekannt
export const getFreeSpace = async () => {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota === undefined ? null : quota - (usage ?? 0);
  } catch {
    return null;
  }
};

// Beide Dateien nacheinander: gleichzeitig verschluckt mancher Browser eine davon. Die kleine zuerst.
export const downloadRecording = async (recording: SavedRecording) => {
  if (recording.data) downloadFile(recording.data);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  if (recording.video) downloadFile(recording.video);
};

export const downloadFile = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  // Grosse Videos: der Browser liest beim Speichern noch aus der Adresse
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
};

// Filmen ist noch in Arbeit: Den Einstieg auf der Live-Seite sehen nur Handys, die /Aufnahme schon einmal offen hatten
const FILMING_KEY = "bipo_filming";
export const enableFilming = () => {
  try {
    localStorage.setItem(FILMING_KEY, "1");
  } catch {
    // ohne Speicher bleibt nur der direkte Link
  }
};
export const isFilmingEnabled = () => {
  try {
    return localStorage.getItem(FILMING_KEY) === "1";
  } catch {
    return false;
  }
};
export const getFilmingPath = (liveId: string) =>
  `/Aufnahme?spiel=${encodeURIComponent(liveId)}`;
