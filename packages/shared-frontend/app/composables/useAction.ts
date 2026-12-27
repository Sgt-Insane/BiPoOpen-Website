import { useToast } from 'primevue/usetoast';

// Fuehrt eine Aenderung aus: sperrt solange die Knoepfe, meldet Erfolg oder den Fehlertext der API
export const useAction = () => {
    const toast = useToast();
    const { loadViewer } = useViewer();
    const isBusy = ref(false);
    const run = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
        if (isBusy.value) return false;
        isBusy.value = true;
        try {
            await action();
            if (success) toast.add({ severity: 'success', summary: success, life: 3000 });
            return true;
        } catch (error) {
            if (error instanceof ApiRequestError && error.status === 401) await loadViewer().catch(() => {});
            toast.add({ severity: 'error', summary: 'Hat nicht geklappt', detail: error instanceof Error ? error.message : undefined, life: 8000 });
            return false;
        } finally {
            isBusy.value = false;
        }
    };
    return { isBusy, run };
};
