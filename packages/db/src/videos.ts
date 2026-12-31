import { join } from "node:path";

// Highlight-Videos im Ordner fuer Medien. Die API nimmt die Stuecke an und zeigt das Video, der Worker schneidet es
export const getVideoPath = (folder: string, gameId: string) =>
  join(folder, "videos", `${gameId}.mp4`);
export const getPosterPath = (folder: string, gameId: string) =>
  join(folder, "videos", `${gameId}.jpg`);
// Eigener Ordner: Die Sicherung laesst ihn aus
export const getPieceFolder = (folder: string) => join(folder, "pieces");
export const getPiecePath = (folder: string, id: string) =>
  join(getPieceFolder(folder), id);
