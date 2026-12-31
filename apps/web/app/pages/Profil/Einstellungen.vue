<script setup lang="ts">
definePageMeta({ isGray: true });
usePageMeta("Konto & Einstellungen", "E-Mail, Passwort und Profilbild", {
  icon: "profile",
});
const api = useApi();
const ask = useAsk();
const { user } = useSignedIn();
const { loadViewer, updateViewer } = useViewer();
const { run } = useAction();
const { refresh: refreshPlayers } = usePlayers();
const isEmailOpen = ref(false);
const isPasswordOpen = ref(false);
const isImageOpen = ref(false);

const reloadImage = () => Promise.all([loadViewer(), refreshPlayers()]);
const remove = async () => {
  if (
    !(await ask(
      "Konto löschen?",
      "E-Mail, Passwort und Rollen sind dann weg. Dein Spieler und seine Spiele bleiben auf der Seite. Das lässt sich nicht rückgängig machen.",
      "Endgültig löschen",
    ))
  )
    return;
  if (
    await run(
      () => updateViewer(unwrap(api.auth.account.delete())),
      "Dein Konto ist gelöscht",
    )
  )
    await navigateTo("/Profil", { replace: true });
};
</script>

<template>
  <div class="settings">
    <PageHeader title="Konto & Einstellungen" />
    <div v-if="!user" class="bp-skeleton" style="height: 420px" />
    <template v-else>
      <section>
        <h2 class="bp-section-title">Konto</h2>
        <div class="bp-card">
          <AccountRow
            v-if="user.player && !user.isPending"
            title="Verknüpfter Spieler"
            text="Ändern kann das nur ein Super-Admin"
            :value="user.player.name"
          />
          <AccountRow
            v-else
            to="/Profil/Spieler"
            title="Verknüpfter Spieler"
            :text="user.isPending ? 'Wartet auf Bestätigung' : undefined"
            :value="user.isPending ? user.name! : 'auswählen'"
          />
          <AccountRow
            is-button
            title="E-Mail"
            :value="user.email ?? 'hinzufügen'"
            @click="isEmailOpen = true"
          />
          <AccountRow
            is-button
            title="Passwort"
            value="ändern"
            @click="isPasswordOpen = true"
          />
        </div>
      </section>
      <section v-if="user.player">
        <h2 class="bp-section-title">Profil</h2>
        <div class="bp-card">
          <AccountRow
            is-button
            title="Profilbild"
            class="image"
            @click="isImageOpen = true"
          >
            <PlayerAvatar
              :name="user.player.name"
              :image-id="user.player.imageId"
            />
          </AccountRow>
        </div>
        <PlayerImageSheet
          v-model:visible="isImageOpen"
          :player="user.player"
          @changed="reloadImage"
        />
      </section>
      <button type="button" class="delete" @click="remove">
        Konto löschen
      </button>
      <AccountEmailSheet v-model:visible="isEmailOpen" />
      <AccountPasswordSheet v-model:visible="isPasswordOpen" />
    </template>
  </div>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 480px;
  margin: 0 auto;
}
.settings > .PageHeader {
  margin-bottom: 0;
}
.delete {
  padding: 10px;
  border: 0;
  background: none;
  color: var(--bp-danger-strong);
  font-size: 14px;
  font-weight: 700;
}
</style>
