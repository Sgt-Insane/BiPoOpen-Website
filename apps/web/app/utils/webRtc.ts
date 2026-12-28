// Verbindungsaufbau fuer das Live-Video. Ueber unseren Server laufen nur Angebot und Antwort, Bild und Ton gehen direkt
// vom Kamera-Handy zu den Zuschauern.

// STUN sagt einem Handy nur seine oeffentliche Adresse. In manchen Mobilfunknetzen reicht das nicht, dafuer braeuchte es
// einen Vermittlungsserver (TURN), der hier eingetragen wird
export const RTC_CONFIG: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };

// Alle Verbindungswege sammeln und in einem Stueck verschicken, statt sie einzeln nachzureichen
const GATHER_MS = 2500;
export const getCompleteDescription = async (connection: RTCPeerConnection) => {
    if (connection.iceGatheringState !== 'complete') await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, GATHER_MS);
        connection.addEventListener('icegatheringstatechange', () => {
            if (connection.iceGatheringState !== 'complete') return;
            clearTimeout(timer);
            resolve();
        });
    });
    return connection.localDescription!.sdp;
};
