import { z } from 'zod';
import { permissionSchema } from './permissions';

export const loginSchema = z.object({
    name: z.string().trim().min(1).max(80),
    password: z.string().min(1).max(200),
});

// Wer gerade zugreift. user ist leer, solange niemand angemeldet ist
export const viewerSchema = z.object({
    user: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    permissions: z.array(permissionSchema),
});

export type Viewer = z.infer<typeof viewerSchema>;
