export type Position = { lat: number; lng: number; accuracy: number };

// Standort des Geraets. Der Browser fragt beim ersten Mal nach der Erlaubnis. Fehler tragen eine Meldung fuer den Nutzer
export const getCurrentPosition = () =>
  new Promise<Position>((resolve, reject) => {
    if (!("geolocation" in navigator))
      return reject(new Error("Standort nicht gefunden"));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
        }),
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? "Standort ist im Browser nicht erlaubt"
              : "Standort nicht gefunden",
          ),
        ),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  });
