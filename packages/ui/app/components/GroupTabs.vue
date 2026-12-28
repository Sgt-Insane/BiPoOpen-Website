<script setup lang="ts" generic="T extends string">
// Gleich breite Knoepfe in einer Reihe: A bis H. Bleiben beim Scrollen unter der Kopfzeile stehen (--group-tabs-top)
defineProps<{
  modelValue: T;
  options: { value: T; label: string; title: string }[];
}>();
const emit = defineEmits<{ "update:modelValue": [value: T] }>();
</script>

<template>
  <div class="GroupTabs" role="tablist" aria-label="Gruppe">
    <button
      v-for="{ value, label, title } in options"
      :key="value"
      type="button"
      role="tab"
      :aria-label="title"
      :aria-selected="value === modelValue"
      @click="emit('update:modelValue', value)"
    >
      {{ label }}
    </button>
  </div>
</template>

<style scoped>
.GroupTabs {
  position: sticky;
  z-index: 3;
  top: var(--group-tabs-top, var(--app-header-height));
  display: flex;
  gap: 4px;
  padding: 12px 0;
  background: var(--page-gray);
}
button {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0;
  border: 1px solid var(--bp-border-strong);
  border-radius: 10px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 700;
}
button:hover {
  background: var(--bp-fill-soft);
}
button[aria-selected="true"] {
  border-color: var(--main-color);
  background: var(--main-color);
  color: white;
}
</style>
