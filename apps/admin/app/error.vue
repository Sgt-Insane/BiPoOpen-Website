<script setup lang="ts">
defineProps<{ error: { statusCode?: number; message?: string } }>();
</script>

<template>
  <main class="error">
    <h1 class="bp-title">
      {{ error.statusCode === 404 ? "Nicht gefunden" : "Keine Verbindung" }}
    </h1>
    <p>
      {{
        error.statusCode === 404 ? "Diese Seite gibt es nicht." : error.message
      }}
    </p>
    <button
      type="button"
      class="bp-btn bp-btn--primary"
      @click="clearError({ redirect: '/' })"
    >
      Zur Übersicht
    </button>
  </main>
</template>

<style scoped>
.error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  max-width: 480px;
  margin: 15vh auto 0;
  padding: 0 20px;
}
</style>
