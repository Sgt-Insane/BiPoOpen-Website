import type { Permission } from "@bipo/shared";

// Seiten, die es nur mit Konto (und Recht) gibt. user ist leer, solange die Anmeldung noch geladen wird
export const useSignedIn = (permission?: Permission) => {
  const route = useRoute();
  const { user, can, ensureViewer } = useViewer();
  const isAllowed = computed(
    () =>
      !!user.value &&
      !user.value.hasOneTimePassword &&
      (!permission || can(permission)),
  );
  onMounted(async () => {
    await ensureViewer().catch(() => {});
    if (isAllowed.value) return;
    await navigateTo(
      user.value
        ? "/Profil"
        : { path: "/Profil", query: { ziel: route.fullPath } },
      { replace: true },
    );
  });
  return { user: computed(() => (isAllowed.value ? user.value : null)) };
};
