import { z } from 'zod';

// Das Zuschneiden und Verkleinern macht der Browser vor dem Hochladen
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const imageInputSchema = z.object({ image: z.file().max(MAX_IMAGE_BYTES).mime(IMAGE_TYPES as [z.core.util.MimeTypes]) });
export const imageSchema = z.object({ imageId: z.uuid() });

export const getMediaUrl = (id: string) => `/api/media/${id}`;
