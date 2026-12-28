// Screen Wake Lock: der Browser gibt die Sperre frei, wenn der Tab im Hintergrund ist,
// deshalb wird sie beim Zurueckkehren erneut angefordert.
let wakeLock: WakeLockSentinel | null = null;
let wantWakeLock = false;

const acquireWakeLock = async () => {
    if (!('wakeLock' in navigator) || wakeLock) return;
    try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch {
        wakeLock = null;
    }
};

const onVisibilityChange = () => {
    if (wantWakeLock && document.visibilityState === 'visible') acquireWakeLock();
};

export const requestWakeLock = () => {
    wantWakeLock = true;
    document.addEventListener('visibilitychange', onVisibilityChange);
    acquireWakeLock();
};

export const releaseWakeLock = () => {
    wantWakeLock = false;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    wakeLock?.release();
    wakeLock = null;
};
