<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from "@bipo/shared";

// Neues Passwort mit Anzeige, wie sicher es ist
const password = defineModel<string>({ required: true });
defineProps<{ label: string }>();
const LEVELS = ["", "Schwach", "Geht so", "Gut", "Stark"];
const strength = computed(() => getPasswordStrength(password.value));
</script>

<template>
  <label class="bp-field">
    <span class="bp-label">{{ label }}</span>
    <input
      v-model="password"
      class="bp-input"
      type="password"
      name="new-password"
      autocomplete="new-password"
      :minlength="MIN_PASSWORD_LENGTH"
      maxlength="200"
      required
    />
    <span class="bars" aria-hidden="true"
      ><span
        v-for="bar in 4"
        :key="bar"
        :class="bar <= strength && `level-${strength}`"
    /></span>
    <span class="bp-help" aria-live="polite">{{
      password.length < MIN_PASSWORD_LENGTH
        ? `Mindestens ${MIN_PASSWORD_LENGTH} Zeichen`
        : LEVELS[strength]
    }}</span>
  </label>
</template>

<style scoped>
.bars {
  display: flex;
  gap: 4px;
}
.bars span {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--bp-fill-strong);
}
.bars .level-1 {
  background: var(--bp-danger);
}
.bars .level-2 {
  background: var(--bp-gold-icon);
}
.bars .level-3,
.bars .level-4 {
  background: var(--bp-success);
}
</style>
