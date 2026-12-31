<script setup lang="ts">
import type { PlayerChoice } from "@bipo/shared";

definePageMeta({ isGray: true });
usePageMeta("Konto erstellen", "Ein Konto für dein Spielerprofil", {
  icon: "profile",
});
const api = useApi();
const route = useRoute();
const { updateViewer } = useViewer();
const { isBusy, run } = useAction();

const email = ref("");
const password = ref("");
const hasAcceptedPrivacy = ref(false);
const isChoosing = ref(false);

const next = () =>
  run(async () => {
    await unwrap(api.auth.register.check.post({ email: email.value }));
    isChoosing.value = true;
    window.scrollTo(0, 0);
  });
const register = (player: PlayerChoice) =>
  run(async () => {
    await updateViewer(
      unwrap(
        api.auth.register.post({
          email: email.value,
          password: password.value,
          hasAcceptedPrivacy: true,
          player,
        }),
      ),
    );
    await openPath(getLoginTarget(route.query.ziel) ?? "/Profil");
  }, "Willkommen! Du bist angemeldet");
</script>

<template>
  <div class="register">
    <template v-if="!isChoosing">
      <AccountSteps title="Konto erstellen" :step="1" />
      <form @submit.prevent="next">
        <label class="bp-field">
          <span class="bp-label">E-Mail</span>
          <input
            v-model="email"
            class="bp-input"
            type="email"
            name="email"
            autocomplete="username"
            maxlength="200"
            required
          />
          <span class="bp-help"
            >Nur zum Anmelden. Wir schicken dir keine Mails.</span
          >
        </label>
        <AccountPasswordField v-model="password" label="Passwort" />
        <label class="check">
          <input v-model="hasAcceptedPrivacy" type="checkbox" required />
          <span
            >Ich akzeptiere die
            <NuxtLink to="/Datenschutz" target="_blank"
              >Datenschutzerklärung</NuxtLink
            >.</span
          >
        </label>
        <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">
          Weiter
        </button>
      </form>
      <p class="login">
        Schon ein Konto?
        <NuxtLink :to="{ path: '/Profil', query: route.query }"
          >Anmelden</NuxtLink
        >
      </p>
    </template>
    <template v-else>
      <AccountSteps title="Wer bist du?" :step="2" />
      <AccountPlayerPicker :is-busy="isBusy" @submit="register" />
      <button type="button" class="back" @click="isChoosing = false">
        Zurück
      </button>
    </template>
  </div>
</template>

<style scoped>
.register {
  max-width: 480px;
  margin: 0 auto;
}
form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.login {
  margin-top: 18px;
  font-size: 14px;
  text-align: center;
}
.login a {
  font-weight: 700;
}
.back {
  display: block;
  margin: 6px auto 0;
  padding: 6px;
  border: 0;
  background: none;
  color: var(--bp-text-muted);
  font-size: 13px;
}
</style>
