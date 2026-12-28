<script setup lang="ts">
// PrimeIcons hat keine gefuellte Glocke. Gefuellt = eingeschaltet
defineProps<{ isFilled?: boolean }>();
</script>

<template>
  <svg
    class="BellIcon"
    viewBox="0 0 24 24"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      d="M6 9.5a6 6 0 0 1 12 0c0 3.6 1 5.6 1.9 6.7.4.5 0 1.3-.6 1.3H4.7c-.6 0-1-.8-.6-1.3C5 15.1 6 13.1 6 9.5Z"
      :fill="isFilled ? 'currentColor' : 'none'"
    />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" fill="none" />
  </svg>
</template>

<style scoped>
.BellIcon {
  flex-shrink: 0;
  width: 1.15em;
  height: 1.15em;
}
</style>
