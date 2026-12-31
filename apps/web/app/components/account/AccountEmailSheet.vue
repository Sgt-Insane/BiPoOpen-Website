<script setup lang="ts">
const visible = defineModel<boolean>("visible", { required: true });
const api = useApi();
const { updateViewer } = useViewer();
const { isBusy, run } = useAction();
const email = ref("");
const password = ref("");
watch(visible, () => {
  email.value = password.value = "";
});
const save = () =>
  run(async () => {
    await updateViewer(
      unwrap(
        api.auth.email.put({
          email: email.value,
          currentPassword: password.value,
        }),
      ),
    );
    visible.value = false;
  }, "Neue Adresse gespeichert");
</script>

<template>
  <BottomSheet v-model:visible="visible" fit>
    <template #header><h2 class="sheet-title">E-Mail ändern</h2></template>
    <form @submit.prevent="save">
      <label class="bp-field">
        <span class="bp-label">Neue E-Mail-Adresse</span>
        <input
          v-model="email"
          class="bp-input"
          type="email"
          autocomplete="email"
          maxlength="200"
          required
        />
        <span class="bp-help">Damit meldest du dich ab jetzt an.</span>
      </label>
      <label class="bp-field">
        <span class="bp-label">Dein Passwort</span>
        <input
          v-model="password"
          class="bp-input"
          type="password"
          autocomplete="current-password"
          required
        />
      </label>
      <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
        Speichern
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
