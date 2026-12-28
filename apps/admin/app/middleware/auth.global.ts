// Alles ausser der Anmeldung braucht das Recht zum Verwalten
export default defineNuxtRouteMiddleware(async (to) => {
  const { viewer, can, loadViewer } = useViewer();
  if (!viewer.value) await loadViewer();
  if (to.path === "/login")
    return can("competition.manage") ? navigateTo("/") : undefined;
  if (!can("competition.manage"))
    return navigateTo({ path: "/login", query: { ziel: to.fullPath } });
});
