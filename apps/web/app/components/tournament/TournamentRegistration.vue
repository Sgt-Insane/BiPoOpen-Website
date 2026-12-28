<script setup lang="ts">
import type { Registration } from "@bipo/shared";

const props = defineProps<{ slug: string }>();
const emit = defineEmits<{ registered: [registrations: Registration[]] }>();
const api = useApi();
const { isBusy, run } = useAction();

const teamName = ref("");
const player1 = ref("");
const player2 = ref("");
const logo = shallowRef<File>();
const logoPreview = ref<string>();
const setLogo = (image?: File) => {
  if (logoPreview.value) URL.revokeObjectURL(logoPreview.value);
  logo.value = image;
  logoPreview.value = image && URL.createObjectURL(image);
};
onBeforeUnmount(() => setLogo());
const isComplete = computed(() =>
  [teamName, player1, player2].every(({ value }) => value.trim()),
);
const registeredName = ref("");

const register = () =>
  run(async () => {
    const registrations = await unwrap(
      api.competitions({ slug: props.slug }).registrations.post({
        teamName: teamName.value,
        player1: player1.value,
        player2: player2.value,
        logo: logo.value,
      }),
    );
    registeredName.value = teamName.value.trim();
    [teamName, player1, player2].forEach((field) => {
      field.value = "";
    });
    setLogo();
    emit("registered", registrations);
  });
</script>

<template>
  <section>
    <div class="bp-section-head"><h2>Team anmelden</h2></div>
    <div v-if="registeredName" class="bp-card done" role="status">
      <i class="pi pi-check-circle" />
      <p>
        <b>{{ registeredName }} ist angemeldet</b>Ob ihr einen Startplatz habt,
        seht ihr unten in der Liste: Dort steht dann „dabei“.
      </p>
      <button
        type="button"
        class="bp-btn bp-btn--small"
        @click="registeredName = ''"
      >
        Weiteres Team
      </button>
    </div>
    <form v-else class="bp-card form" @submit.prevent="register">
      <label class="bp-field"
        ><span class="bp-label">Teamname</span
        ><input
          v-model="teamName"
          class="bp-input"
          required
          maxlength="80"
          autocomplete="off"
      /></label>
      <div class="bp-field">
        <span class="bp-label">Spieler 1</span
        ><PlayerInput
          v-model="player1"
          placeholder="Vor- und Nachname"
          label="Spieler 1"
          :excluded-names="[player2]"
        />
      </div>
      <div class="bp-field">
        <span class="bp-label">Spieler 2</span
        ><PlayerInput
          v-model="player2"
          placeholder="Vor- und Nachname"
          label="Spieler 2"
          :excluded-names="[player1]"
        />
      </div>
      <div class="bp-field">
        <span class="bp-label">Teamlogo (optional)</span>
        <div class="logo">
          <img
            v-if="logoPreview"
            :src="logoPreview"
            alt="Vorschau"
          /><ImagePicker
            :name="teamName || 'Team'"
            is-team
            :disabled="isBusy"
            @picked="setLogo"
          />
        </div>
      </div>
      <p class="bp-help">
        Teamname, Namen und Logo stehen danach öffentlich in der Liste der
        Teams. Die Anmeldung garantiert noch keinen Startplatz.
      </p>
      <button
        class="bp-btn bp-btn--primary bp-btn--wide"
        :disabled="isBusy || !isComplete"
      >
        Anmelden
      </button>
    </form>
  </section>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: visible;
  padding: 16px;
}
.logo {
  display: flex;
  align-items: center;
  gap: 14px;
}
.logo img {
  width: 72px;
  height: 72px;
  object-fit: contain;
}
.logo img + .ImagePicker :deep(> :first-child) {
  display: none;
}
.done {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 16px;
}
.done .pi {
  color: var(--bp-success);
  font-size: 28px;
}
.done p {
  flex: 1;
  min-width: 200px;
  margin: 0;
  color: var(--bp-text-muted);
  font-size: 14px;
  line-height: 1.45;
}
.done b {
  display: block;
  color: var(--bp-text-strong);
  font-size: 16px;
}
</style>
