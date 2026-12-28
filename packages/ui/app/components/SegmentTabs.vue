<script setup lang="ts" generic="T extends string">
// Auswahl ueber die ganze Breite: graue Leiste, aktive Option als weisse Pille
const value = defineModel<T>({ required: true });
defineProps<{
  options: { value: T; label: string; color?: string; note?: string }[];
  label: string;
}>();
</script>

<template>
  <div class="SegmentTabs" role="tablist" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="tab"
      :aria-selected="option.value === value"
      @click="value = option.value"
    >
      <span
        v-if="option.color"
        class="dot"
        :style="{ background: option.color }"
      />{{ option.label }}<small v-if="option.note">{{ option.note }}</small>
    </button>
  </div>
</template>

<style scoped>
.SegmentTabs {
  display: flex;
  padding: 4px;
  border-radius: 12px;
  background: var(--bp-fill);
}
button {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: none;
  color: var(--bp-text-muted);
  font-size: 15px;
  font-weight: 700;
  transition:
    background 0.2s ease,
    color 0.2s ease;
}
small {
  font-size: 11px;
  font-weight: 600;
  color: var(--bp-text-muted);
}
button:has(small) {
  flex-wrap: wrap;
  column-gap: 4px;
  row-gap: 0;
  align-content: center;
  font-size: 13px;
}
button:hover {
  color: var(--bp-text-strong);
}
button[aria-selected="true"] {
  background: var(--bp-surface);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  color: var(--bp-text-strong);
}
:global(html.bp-dark .SegmentTabs button[aria-selected="true"]) {
  background: var(--bp-border-strong);
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
