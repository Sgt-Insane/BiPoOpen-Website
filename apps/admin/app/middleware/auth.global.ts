import { PROFILE_PATH } from "@bipo/shared";

// Alles braucht das Recht zum Verwalten. Angemeldet wird sich auf der Webseite, von dort geht es hierher zurueck
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, can, ensureViewer } = useViewer();
  await ensureViewer();
  if (can("competition.manage")) {
    if (to.path.startsWith("/konten") && !can("account.manage"))
      return navigateTo("/", { replace: true });
    return;
  }
  const target = encodeURIComponent(`/admin${to.fullPath}`);
  return navigateTo(
    user.value ? PROFILE_PATH : `${PROFILE_PATH}?ziel=${target}`,
    { external: true },
  );
});
