<script setup lang="ts">
// Ohne Konto: Name nur fuer diese eine Lobby
const emit = defineEmits<{ saved: [name: string] }>();
const route = useRoute();
const name = ref("");
</script>

<template>
  <form
    class="LobbyName bp-card"
    @submit.prevent="name.trim() && emit('saved', name)"
  >
    <h2>Wer spielt mit?</h2>
    <PlayerInput
      v-model="name"
      placeholder="Deinen Namen suchen …"
      label="Dein Name"
      @picked="emit('saved', $event.name)"
    />
    <p class="bp-help">
      Schon gespielt? Dann such dich, damit die Würfe zu deinem Profil zählen.
      Der Name gilt nur für diese Lobby.
    </p>
    <button class="bp-btn bp-btn--primary" :disabled="!name.trim()">
      Weiter
    </button>
    <p class="bp-help account">
      Mit Konto musst du ihn nie eintippen.
      <NuxtLink :to="{ path: '/Profil', query: { ziel: route.path } }"
        >Anmelden</NuxtLink
      >
    </p>
  </form>
</template>

<style scoped>
.LobbyName {
  --avatar-size: 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: visible;
  padding: 16px;
}
h2 {
  color: var(--bp-text-strong);
  font-size: 17px;
  font-weight: 800;
}
.account {
  text-align: center;
}
.account a {
  font-weight: 700;
}
</style>
