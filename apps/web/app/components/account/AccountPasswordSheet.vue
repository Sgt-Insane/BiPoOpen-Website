<script setup lang="ts">
const visible = defineModel<boolean>("visible", { required: true });
const api = useApi();
const { updateViewer } = useViewer();
const { isBusy, run } = useAction();
const current = ref("");
const password = ref("");
watch(visible, () => {
  current.value = password.value = "";
});
const save = () =>
  run(async () => {
    await updateViewer(
      unwrap(
        api.auth.password.put({
          password: password.value,
          currentPassword: current.value,
        }),
      ),
    );
    visible.value = false;
  }, "Passwort gespeichert, andere Geräte sind abgemeldet");
</script>

<template>
  <BottomSheet v-model:visible="visible" fit>
    <template #header><h2 class="sheet-title">Passwort ändern</h2></template>
    <form @submit.prevent="save">
      <label class="bp-field">
        <span class="bp-label">Bisheriges Passwort</span>
        <input
          v-model="current"
          class="bp-input"
          type="password"
          autocomplete="current-password"
          required
        />
      </label>
      <AccountPasswordField v-model="password" label="Neues Passwort" />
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
