import { useToast } from 'primevue/usetoast';

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };

let installEvent: BeforeInstallPromptEvent | null = null;
let isListening = false;

export const usePwaInstall = () => {
    const canInstall = useState('can-install', () => false);
    const toast = useToast();
    const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

    onMounted(() => {
        if (isListening) return;
        isListening = true;
        const isInstalled = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
        if (isInstalled) return;
        // iPhones melden sich nicht von selbst, dort hilft nur eine Anleitung
        canInstall.value = isIos();
        window.addEventListener('beforeinstallprompt', (event) => {
            event.preventDefault();
            installEvent = event as BeforeInstallPromptEvent;
            canInstall.value = true;
        });
        window.addEventListener('appinstalled', () => { canInstall.value = false; });
    });

    const install = async () => {
        if (!installEvent) {
            toast.add({ severity: 'info', summary: 'App installieren', detail: 'Tippe unten auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“.', life: 10_000 });
            return;
        }
        await installEvent.prompt();
        await installEvent.userChoice;
        installEvent = null;        // laesst sich nur einmal verwenden
        canInstall.value = false;
    };
    return { canInstall, install };
};
