import type { Permission, Viewer } from "@bipo/shared";

// Eine laufende Anfrage wird geteilt, nur im Browser
let loading: Promise<void> | null = null;

// Wer gerade angemeldet ist und was erlaubt ist. Die API prueft jedes Recht selbst nochmal.
// viewer ist leer, solange das noch nicht geladen ist
export const useViewer = () => {
  const viewer = useState<Viewer | null>("viewer", () => null);
  const api = useApi();
  const loadViewer = async () => {
    viewer.value = await unwrap(api.auth.me.get());
  };
  return {
    viewer,
    user: computed(() => viewer.value?.user ?? null),
    can: (permission: Permission) =>
      !!viewer.value?.permissions.includes(permission),
    loadViewer,
    ensureViewer: async () => {
      if (viewer.value) return;
      loading ??= loadViewer().finally(() => {
        loading = null;
      });
      await loading;
    },
    // Fuer Anfragen, die den neuen Stand gleich mitschicken
    updateViewer: async (request: Promise<Viewer>) => {
      viewer.value = await request;
    },
  };
};
