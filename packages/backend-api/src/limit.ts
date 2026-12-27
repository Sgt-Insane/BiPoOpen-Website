import type { Viewer } from '@bipo/shared';
import { ApiError } from './errors';

const SECOND = 1000;
export const MINUTE = 60 * SECOND;

const formatWait = (ms: number) => {
    const seconds = Math.ceil(ms / SECOND);
    if (seconds < 60) return seconds === 1 ? 'einer Sekunde' : `${seconds} Sekunden`;
    const minutes = Math.ceil(seconds / 60);
    return minutes === 1 ? 'einer Minute' : `${minutes} Minuten`;
};

// Von aussen nicht zu faelschen, nginx setzt die Adresse. Ein Anschluss hat bei IPv6 beliebig viele, gleich ist nur die erste Haelfte
type Headers = Record<string, string | undefined>;
export const getAddress = (headers: Headers) => {
    const address = headers['x-real-ip'] ?? 'unbekannt';
    if (!address.includes(':') || address.includes('.')) return address;
    const [start = '', end] = address.split('::');
    const groups = start.split(':').filter(Boolean);
    const rest = end?.split(':').filter(Boolean) ?? [];
    const all = end === undefined ? groups : [...groups, ...Array<string>(Math.max(0, 8 - groups.length - rest.length)).fill('0'), ...rest];
    return all.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':');
};

// Bremst zu viele Anfragen von einer Adresse. Im Arbeitsspeicher, weil es nur einen API-Container gibt.
export const createLimit = (what: string, rules: { max: number; windowMs: number }[]) => {
    const hits = new Map<string, number[]>();
    const longest = Math.max(...rules.map(({ windowMs }) => windowMs));
    const limit = {
        // Zaehlt schon vor der Ausfuehrung, damit gleichzeitige Anfragen die Bremse nicht umgehen. Gibt zurueck, wie man das ruecksetzt
        take(address: string) {
            const now = Date.now();
            for (const [key, times] of hits) if (times.at(-1)! <= now - longest) hits.delete(key);
            const times = (hits.get(address) ?? []).filter(time => time > now - longest);
            const waits = rules.map(({ max, windowMs }) => {
                const recent = times.filter(time => time > now - windowMs);
                return recent.length < max ? 0 : recent.at(-max)! + windowMs - now;
            });
            const wait = Math.max(...waits);
            if (wait > 0) throw new ApiError(429, `${what}, bitte in ${formatWait(wait)} nochmal probieren`);
            hits.set(address, [...times, now]);
            return () => {
                const current = hits.get(address) ?? [];
                const index = current.indexOf(now);
                const left = index < 0 ? current : current.toSpliced(index, 1);
                if (left.length) hits.set(address, left);
                else hits.delete(address);
            };
        },
        reset: (address: string) => { hits.delete(address); },
        // Fuer alles, was ohne Konto geht: Der Admin wird nicht gebremst, abgelehnte Eingaben zaehlen nicht
        async run<T>({ viewer, headers }: { viewer: Viewer; headers: Headers }, action: () => Promise<T>) {
            const undo = viewer.permissions.includes('competition.manage') ? undefined : limit.take(getAddress(headers));
            try {
                return await action();
            } catch (error) {
                undo?.();
                throw error;
            }
        },
    };
    return limit;
};
