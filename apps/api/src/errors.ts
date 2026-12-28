type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 503;

// Fehler, dessen Text fuer Nutzer bestimmt ist
export class ApiError extends Error {
  constructor(
    readonly status: ErrorStatus,
    message: string,
  ) {
    super(message);
  }
}
