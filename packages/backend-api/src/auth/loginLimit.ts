import { ApiError } from '../errors';

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

// Bremst das Durchprobieren von Passwoertern. Im Arbeitsspeicher, weil es nur einen API-Container gibt.
export const createLoginLimit = () => {
    const attempts = new Map<string, { count: number; resetAt: number }>();
    return {
        // Zaehlt schon vor der Pruefung, damit gleichzeitige Anfragen das Limit nicht umgehen
        start(address: string) {
            const now = Date.now();
            for (const [key, { resetAt }] of attempts) if (resetAt <= now) attempts.delete(key);
            const entry = attempts.get(address) ?? { count: 0, resetAt: now + WINDOW_MS };
            if (entry.count >= MAX_ATTEMPTS) throw new ApiError(429, 'Zu viele Versuche, bitte in 15 Minuten nochmal probieren');
            entry.count++;
            attempts.set(address, entry);
        },
        succeed: (address: string) => { attempts.delete(address); },
    };
};
