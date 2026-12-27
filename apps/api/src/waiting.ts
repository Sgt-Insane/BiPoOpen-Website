const MAX_WAIT_MS = 25_000;

// Laesst Anfragen warten, bis sich etwas aendert (Long-Polling). Im Arbeitsspeicher, weil es nur einen API-Container gibt
export const createWaiting = () => {
    const waiting = new Map<string, Set<() => void>>();
    return {
        notify: (key: string) => waiting.get(key)?.forEach(wake => wake()),
        // read gibt undefined zurueck, solange es nichts Neues gibt. null = auch nach der Wartezeit nicht
        waitFor: async <T>(key: string, read: () => Promise<T | undefined>): Promise<T | null> => {
            const wakers = waiting.get(key) ?? new Set();
            let wake = () => {};
            const change = new Promise<void>((resolve) => { wake = resolve; });
            // Schon vor dem Lesen anmelden, sonst geht eine Aenderung dazwischen verloren
            waiting.set(key, wakers.add(wake));
            const timer = setTimeout(wake, MAX_WAIT_MS);
            try {
                const current = await read();
                if (current !== undefined) return current;
                await change;
                return await read() ?? null;
            } finally {
                clearTimeout(timer);
                wakers.delete(wake);
                if (!wakers.size) waiting.delete(key);
            }
        },
    };
};
