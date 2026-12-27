import type { Permission, Viewer } from '@bipo/shared';

// Wer gerade angemeldet ist und was erlaubt ist. Die API prueft jedes Recht selbst nochmal
export const useViewer = () => {
    const viewer = useState<Viewer | null>('viewer', () => null);
    const api = useApi();
    return {
        viewer,
        can: (permission: Permission) => !!viewer.value?.permissions.includes(permission),
        loadViewer: async () => {
            viewer.value = await unwrap(api.auth.me.get());
        },
        login: async (name: string, password: string) => {
            viewer.value = await unwrap(api.auth.login.post({ name, password }));
        },
        logout: async () => {
            viewer.value = await unwrap(api.auth.logout.post());
        },
    };
};
