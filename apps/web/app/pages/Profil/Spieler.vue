<script setup lang="ts">
import type { PlayerChoice } from "@bipo/shared";

// Fuer Konten ohne bestaetigten Spieler: nochmal umentscheiden, oder ein Super-Admin hat die Verknuepfung geloest
definePageMeta({ isGray: true });
usePageMeta("Wer bist du?", "Dein Konto mit deinem Spieler verknüpfen", {
  icon: "profile",
});
const api = useApi();
const { user } = useSignedIn();
const { can, updateViewer } = useViewer();
const { isBusy, run } = useAction();
const leave = () => navigateTo("/Profil", { replace: true });
// Gebunden: Aendern kann das nur noch ein Super-Admin
watch(
  user,
  (value) => {
    if (value?.player && !value.isPending && !isBusy.value) void leave();
  },
  { immediate: import.meta.client },
);
const save = (choice: PlayerChoice) =>
  run(
    async () => {
      await updateViewer(unwrap(api.auth.player.put(choice)));
      await leave();
    },
    can("account.manage") ? "Dein Konto ist verknüpft" : "Gespeichert",
  );
</script>

<template>
  <div class="choose">
    <PageHeader title="Wer bist du?" />
    <div v-if="!user" class="bp-skeleton" style="height: 320px" />
    <AccountPlayerPicker v-else :is-busy="isBusy" @submit="save" />
  </div>
</template>

<style scoped>
.choose {
  max-width: 480px;
  margin: 0 auto;
}
</style>
