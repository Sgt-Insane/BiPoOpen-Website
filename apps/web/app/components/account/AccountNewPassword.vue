<script setup lang="ts">
// Nach der Anmeldung mit einem Einmal-Passwort. Vorher geht nichts anderes
const props = defineProps<{ target?: string }>();
const api = useApi();
const { updateViewer } = useViewer();
const { isBusy, run } = useAction();
const password = ref("");
const save = () =>
  run(async () => {
    await updateViewer(
      unwrap(api.auth.password.put({ password: password.value })),
    );
    if (props.target) await openPath(props.target);
  }, "Dein neues Passwort gilt");
const leave = () => run(() => updateViewer(unwrap(api.auth.logout.post())));
</script>

<template>
  <form class="AccountNewPassword" @submit.prevent="save">
    <header>
      <h1 class="bp-title">Neues Passwort</h1>
      <p>
        Du hast dich mit einem Einmal-Passwort angemeldet. Leg jetzt dein
        eigenes fest, damit nur du es kennst.
      </p>
    </header>
    <AccountPasswordField v-model="password" label="Neues Passwort" />
    <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
      Passwort speichern
    </button>
    <button type="button" class="bp-btn bp-btn--wide" @click="leave">
      Abmelden
    </button>
  </form>
</template>

<style scoped>
.AccountNewPassword {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 12px;
}
header p {
  margin-top: 6px;
  color: var(--bp-text);
}
</style>
