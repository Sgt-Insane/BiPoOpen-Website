<script setup lang="ts">
// Reiter einer Seite, jeder ist eine eigene Unterseite: ueber die ganze Breite, der aktive ist unterstrichen
defineProps<{
  tabs: { to: string; label: string; isActive: boolean }[];
  label: string;
}>();
</script>

<template>
  <nav class="UnderlineTabs" :aria-label="label">
    <NuxtLink
      v-for="{ to, label: text, isActive } in tabs"
      :key="to"
      :to="to"
      replace
      :class="{ 'is-active': isActive }"
      :aria-current="isActive ? 'page' : undefined"
      >{{ text }}</NuxtLink
    >
  </nav>
</template>

<style scoped>
.UnderlineTabs {
  display: flex;
  border-bottom: 1px solid var(--bp-border);
}
a {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  height: 44px;
  margin-bottom: -1px;
  padding: 0 8px;
  border-bottom: 2px solid transparent;
  color: var(--bp-text-muted);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.UnderlineTabs a:hover {
  color: var(--bp-text-strong);
}
.UnderlineTabs a.is-active {
  border-color: var(--main-color);
  color: var(--main-color);
}
</style>
