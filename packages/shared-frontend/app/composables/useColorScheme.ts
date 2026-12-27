export type ColorScheme = 'light' | 'dark';

// Muss zum Vorab-Skript in nuxt.config.ts passen
const STORAGE_KEY = 'colorScheme';
// Statusleiste des Handys in der Farbe der Kopfzeile (--bp-surface in assets/base.css)
const THEME_COLOR = { light: '#ffffff', dark: '#1B1E22' };

const readStoredScheme = (): ColorScheme | null => {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return value === 'light' || value === 'dark' ? value : null;
    } catch {
        return null;
    }
};

export const useColorScheme = () => {
    const isDark = useState('isDark', () => false);

    const apply = () => {
        const system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        const scheme = readStoredScheme() ?? system;
        isDark.value = scheme === 'dark';
        document.documentElement.classList.toggle('bp-dark', isDark.value);
        document.documentElement.style.colorScheme = scheme;
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[scheme]);
    };
    onMounted(() => {
        apply();
        // Ohne gespeicherte Wahl folgt die Seite dem System
        const query = window.matchMedia('(prefers-color-scheme: dark)');
        query.addEventListener('change', apply);
        onScopeDispose(() => query.removeEventListener('change', apply));
    });

    const toggleColorScheme = () => {
        try {
            localStorage.setItem(STORAGE_KEY, isDark.value ? 'light' : 'dark');
        } catch { /* z.B. privater Modus */ }
        apply();
    };
    return { isDark, toggleColorScheme };
};
