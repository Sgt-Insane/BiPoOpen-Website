import { getWrappedStart, getWrappedYear } from '@bipo/shared';
import type { Push } from './service';

const CHECK_MS = 5 * 60 * 1000;
// Danach nicht mehr: Ein neuer Server im Januar soll nicht das alte Wrapped ankuendigen
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;

// Das Wrapped erscheint jedes Jahr von selbst, die Nachricht dazu auch
export const announceWrapped = async (push: Push, now: number) => {
    const year = getWrappedYear(now);
    if (now - getWrappedStart(year) > MAX_DELAY_MS) return;
    await push.announce(`wrapped-${year}`, {
        title: `🎁 Dein BiPo Wrapped ${year} ist da`,
        body: 'Dein Jahr am Tisch: Becher, Bomben und nackte Meilen. Jetzt ansehen!',
        url: '/Wrapped',
        tag: `wrapped-${year}`,
    });
};

export const startAnnouncements = (push: Push) => {
    const check = () => announceWrapped(push, Date.now()).catch(console.error);
    void check();
    setInterval(check, CHECK_MS);
};
