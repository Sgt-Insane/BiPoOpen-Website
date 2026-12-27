import { isWinterSeason } from '@bipo/shared';

const STORAGE_KEY = 'winterTheme';

// Winterdeko (Lichterkette, Schnee, Muetzen), laeuft vom 15.11. bis zum 6.1. von selbst.
// Zum Testen: ?winter=1 schaltet sie an, ?winter=0 aus (bleibt im Browser gespeichert)
export const useWinter = () => {
    const isWinter = useState('winter', () => isWinterSeason(new Date()));
    onMounted(() => {
        try {
            const param = new URLSearchParams(location.search).get('winter');
            if (param === '1' || param === '0') localStorage.setItem(STORAGE_KEY, param);
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) isWinter.value = stored === '1';
        } catch { /* z.B. privater Modus */ }
    });
    return { isWinter };
};
