<script setup lang="ts">
const props = defineProps<{ target?: string }>();
const api = useApi();
const { user, updateViewer } = useViewer();
const email = ref("");
const password = ref("");
const message = ref("");
const isBusy = ref(false);

const query = computed(() =>
  props.target ? { ziel: props.target } : undefined,
);

const submit = async () => {
  isBusy.value = true;
  message.value = "";
  try {
    await updateViewer(
      unwrap(
        api.auth.login.post({ email: email.value, password: password.value }),
      ),
    );
    if (props.target && !user.value?.hasOneTimePassword)
      await openPath(props.target);
  } catch (error) {
    message.value =
      error instanceof ApiRequestError
        ? error.message
        : "Keine Verbindung zum Server";
  } finally {
    isBusy.value = false;
  }
};
</script>

<template>
  <div class="AccountLogin">
    <h1 class="bp-title">Anmelden</h1>

    <form class="bp-card" @submit.prevent="submit">
      <p v-if="message" class="message" role="alert">{{ message }}</p>
      <label class="bp-field">
        <span class="bp-label">E-Mail</span>
        <input
          v-model="email"
          class="bp-input"
          type="email"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          required
        />
      </label>
      <label class="bp-field">
        <span class="bp-label">Passwort</span>
        <input
          v-model="password"
          class="bp-input"
          type="password"
          name="password"
          autocomplete="current-password"
          required
        />
      </label>
      <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
        Anmelden
      </button>
      <p class="new">
        Neu hier?
        <NuxtLink :to="{ path: '/Profil/Registrieren', query }" class="link"
          >Konto erstellen</NuxtLink
        >
      </p>
    </form>
  </div>
</template>

<style scoped>
.AccountLogin {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-top: 12px;
}
form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px 16px;
}
.message {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-danger-weak);
  color: var(--bp-danger-strong);
  font-size: 14px;
  font-weight: 600;
}
.link {
  color: var(--main-color);
  font-weight: 700;
  text-decoration: none;
}
.new {
  font-size: 14px;
  text-align: center;
}
</style>
