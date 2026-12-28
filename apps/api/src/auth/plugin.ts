import type { Permission } from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { ApiError } from "../errors";
import { getViewer } from "./sessions";

export const SESSION_COOKIE = "bipo_session";

// Stellt den Routen "viewer" bereit. { permission: '...' } laesst nur Zugriffe mit diesem Recht durch, null alle.
export const authPlugin = (db: Db) =>
  new Elysia({ name: "auth" }).macro({
    permission: (permission: Permission | null) => ({
      resolve: async ({ cookie }) => {
        const token = cookie[SESSION_COOKIE]?.value;
        const viewer = await getViewer(
          db,
          typeof token === "string" ? token : undefined,
        );
        if (permission && !viewer.permissions.includes(permission))
          throw viewer.user
            ? new ApiError(403, "Dafür fehlt dir das Recht")
            : new ApiError(401, "Bitte melde dich an");
        return { viewer };
      },
    }),
  });
