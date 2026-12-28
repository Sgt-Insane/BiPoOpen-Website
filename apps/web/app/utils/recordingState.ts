// Laeuft gerade eine Aufnahme oder ein Live-Video? Dann laedt die Seite nicht neu (plugins/appUpdate.client.ts)
let recording = false;
export const setRecording = (value: boolean) => {
  recording = value;
};
export const isRecording = () => recording;
