<script setup lang="ts" generic="T extends string">
const value = defineModel<T>({ required: true });
defineProps<{ options: { value: T; label: string }[]; label: string }>();
</script>

<template>
  <div class="ChipTabs" role="tablist" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="tab"
      :aria-selected="option.value === value"
      @click="value = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.ChipTabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
button {
  min-height: 34px;
  padding: 0 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 13px;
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
