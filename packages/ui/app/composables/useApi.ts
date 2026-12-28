import type { App } from "@bipo/api";
import { treaty } from "@elysiajs/eden";

// Typisierter Client: Pfade, Eingaben und Antworten kommen aus apps/api
export const useApi = () =>
  treaty<App>(
    import.meta.server ? useRuntimeConfig().apiUrl : window.location.origin,
  ).api;

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Response<T> = {
  data: T;
  error: { status: unknown; value: unknown } | null;
};

// Packt die Antwort aus. Fehler der API tragen ihren Text schon auf Deutsch in "message"
export const unwrap = async <T>(request: Promise<Response<T>>) => {
  const { data, error } = await request;
  if (!error) return data as NonNullable<T>;
  const message = (error.value as { message?: unknown } | null)?.message;
  throw new ApiRequestError(
    Number(error.status),
    typeof message === "string" && message
      ? message
      : "Keine Verbindung zum Server",
  );
};
