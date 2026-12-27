import { useConfirm } from 'primevue/useconfirm';

// Rueckfrage vor Aenderungen, die sich schlecht zuruecknehmen lassen. Braucht <AppConfirm /> im Layout
export const useAsk = () => {
    const confirm = useConfirm();
    return (header: string, message: string, label: string) => new Promise<boolean>((resolve) => {
        confirm.require({
            header, message,
            acceptLabel: label,
            rejectLabel: 'Abbrechen',
            acceptProps: { severity: 'danger' },
            rejectProps: { severity: 'secondary', text: true },
            accept: () => resolve(true),
            reject: () => resolve(false),
            onHide: () => resolve(false),
        });
    });
};
