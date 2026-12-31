<script setup lang="ts">
// Ziel des Knopfs oben rechts: ohne Konto die Anmeldung, mit Konto der eigene Bereich
definePageMeta({ isGray: true });
usePageMeta("Mein Bereich", "Anmelden und das eigene Spielerprofil verwalten", {
  icon: "profile",
});
const route = useRoute();
const { viewer, user, ensureViewer, loadViewer } = useViewer();
const hasFailed = ref(false);
const target = computed(() => getLoginTarget(route.query.ziel));
const load = async () => {
  hasFailed.value = false;
  try {
    // Inzwischen vielleicht bestaetigt oder abgelehnt
    if (user.value) void loadViewer().catch(() => {});
    else await ensureViewer();
    // Schon angemeldet, z.B. in einem anderen Fenster
    if (user.value && !user.value.hasOneTimePassword && target.value)
      await openPath(target.value);
  } catch {
    hasFailed.value = true;
  }
};
onMounted(load);
</script>

<template>
  <div class="profile">
    <AccountNewPassword v-if="user?.hasOneTimePassword" :target="target" />
    <AccountOverview v-else-if="user" :user="user" />
    <AccountLogin v-else-if="viewer" :target="target" />
    <div v-else-if="hasFailed" class="bp-empty">
      <p>Keine Verbindung zum Server</p>
      <button type="button" class="bp-btn" @click="load">
        Nochmal versuchen
      </button>
    </div>
    <div v-else class="bp-skeleton" style="height: 420px" aria-busy="true" />
  </div>
</template>

<style scoped>
.profile {
  max-width: 480px;
  margin: 0 auto;
}
.bp-empty .bp-btn {
  margin-top: 12px;
}
</style>
