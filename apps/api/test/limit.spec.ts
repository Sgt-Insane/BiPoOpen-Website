import { expect, it, vi } from 'vitest';
import { createLimit, getAddress, MINUTE } from '../src/limit';

it('gibt nach Ablauf wieder frei und nennt die Wartezeit', () => {
    vi.useFakeTimers();
    try {
        const limit = createLimit('Zu viel', [{ max: 2, windowMs: MINUTE }, { max: 3, windowMs: 60 * MINUTE }]);
        limit.take('a');
        vi.advanceTimersByTime(20_000);
        limit.take('a');
        expect(() => limit.take('a')).toThrow('Zu viel, bitte in 40 Sekunden nochmal probieren');
        vi.advanceTimersByTime(40_000);
        const undo = limit.take('a');
        expect(() => limit.take('a')).toThrow('Zu viel, bitte in 59 Minuten nochmal probieren');
        vi.advanceTimersByTime(MINUTE);
        undo();
        limit.take('a');
    } finally {
        vi.useRealTimers();
    }
});

it('fasst IPv6-Adressen eines Anschlusses zusammen', () => {
    const get = (address: string) => getAddress({ 'x-real-ip': address });
    expect(get('2001:db8:1:2:aaaa::1')).toBe(get('2001:0db8:1:2:bbbb:1:2:3'));
    expect(get('2001:db8:1:2::1')).not.toBe(get('2001:db8:1:3::1'));
    expect(get('::ffff:1.2.3.4')).toBe('::ffff:1.2.3.4');
    expect(get('1.2.3.4')).toBe('1.2.3.4');
});
