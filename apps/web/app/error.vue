<script setup lang="ts">
import type { NuxtError } from "#app";

const props = defineProps<{ error: NuxtError }>();
const isMissing = computed(() => props.error.status === 404);
useHead({ title: () => (isMissing.value ? "Seite nicht gefunden" : "Fehler") });
</script>

<template>
  <NuxtLayout name="default">
    <div class="error">
      <h1 class="bp-title">
        {{ isMissing ? "Seite nicht gefunden" : "Da ist etwas schiefgelaufen" }}
      </h1>
      <p>
        {{
          isMissing
            ? "Vielleicht hat sich die Adresse geändert."
            : "Versuch es in ein paar Sekunden nochmal."
        }}
      </p>
      <button
        type="button"
        class="bp-btn bp-btn--primary"
        @click="clearError({ redirect: '/' })"
      >
        Zur Startseite
      </button>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding-top: 18vh;
  text-align: center;
}
</style>
