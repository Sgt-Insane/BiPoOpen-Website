import { z } from "zod";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./mediaFile";

export const imageInputSchema = z.object({
  image: z
    .file()
    .max(MAX_IMAGE_BYTES)
    .mime(IMAGE_TYPES as [z.core.util.MimeTypes]),
});
export const imageSchema = z.object({ imageId: z.uuid() });
