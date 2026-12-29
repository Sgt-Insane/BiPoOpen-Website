// Ohne Zod: Module, die auch im Browser laufen, sollen es nicht in die Webseite ziehen

// Das Zuschneiden und Verkleinern macht der Browser vor dem Hochladen
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

// Mit Endung: Nur dann merkt sich Cloudflare die Bilder, sonst holt jeder Besucher sie einzeln vom Server.
// Welches Format es wirklich ist, steht im Content-Type
export const getMediaUrl = (id: string) => `/api/media/${id}.webp`;
