<script setup lang="ts">
definePageMeta({ layout: false });
useColorScheme();
const { can, login } = useViewer();
const name = ref("");
const password = ref("");
const message = ref("");
const isBusy = ref(false);
const route = useRoute();

const submit = async () => {
  isBusy.value = true;
  message.value = "";
  try {
    await login(name.value, password.value);
    if (!can("competition.manage"))
      message.value = "Dieses Konto darf nichts verwalten";
    else {
      // Nur Adressen innerhalb des Admins
      const target = String(route.query.ziel ?? "/");
      await navigateTo(/^\/(?!\/)/.test(target) ? target : "/");
    }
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
  <main class="login">
    <AppLogo class="logo" />
    <form class="bp-card form" @submit.prevent="submit">
      <h1 class="bp-title">Verwaltung</h1>
      <label class="bp-field">
        <span class="bp-label">Name</span>
        <input
          v-model="name"
          class="bp-input"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          required
          autofocus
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
      <p v-if="message" class="message" role="alert">{{ message }}</p>
      <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
        Anmelden
      </button>
    </form>
    <a href="/" class="back">Zur Webseite</a>
  </main>
</template>

<style scoped>
.login {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 14vh 16px 40px;
}
.logo {
  height: 44px;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: min(100%, 380px);
  padding: 22px;
}
.message {
  color: var(--bp-danger-strong);
  font-size: 14px;
  font-weight: 600;
}
.back {
  color: var(--bp-text-muted);
  font-size: 14px;
}
</style>
