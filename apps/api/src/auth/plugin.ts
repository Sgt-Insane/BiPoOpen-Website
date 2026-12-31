import type { Permission } from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { ApiError } from "../errors";
import { checkPermission, getViewer } from "./sessions";

export const SESSION_COOKIE = "bipo_session";

type Cookies = Record<string, { value?: unknown } | undefined>;
export const getSessionToken = (cookie: Cookies) => {
  const token = cookie[SESSION_COOKIE]?.value;
  return typeof token === "string" && token ? token : undefined;
};

export const authPlugin = (db: Db) =>
  new Elysia({ name: "auth" }).macro({
    // Stellt den Routen "viewer" bereit. { permission: '...' } laesst nur Zugriffe mit diesem Recht durch, null alle.
    permission: (permission: Permission | null) => ({
      resolve: async ({ cookie }) => {
        const viewer = await getViewer(db, getSessionToken(cookie));
        if (permission) checkPermission(viewer, permission);
        return { viewer };
      },
    }),
    // Fuer alles am eigenen Konto: "user" ist immer da
    // Mit einem Einmal-Passwort geht nur "newPassword": ein eigenes festlegen
    signedIn: (allowed: true | "newPassword") => ({
      resolve: async ({ cookie }) => {
        const viewer = await getViewer(db, getSessionToken(cookie));
        if (!viewer.user) throw new ApiError(401, "Bitte melde dich an");
        if (viewer.user.hasOneTimePassword && allowed !== "newPassword")
          throw new ApiError(403, "Lege zuerst ein eigenes Passwort fest");
        return { viewer, user: viewer.user };
      },
    }),
  });
