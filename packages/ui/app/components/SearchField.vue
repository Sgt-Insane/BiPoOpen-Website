<script setup lang="ts">
const query = defineModel<string>({ required: true });
defineProps<{ placeholder: string }>();
</script>

<template>
  <div class="SearchField">
    <i class="pi pi-search" />
    <input
      v-model="query"
      type="search"
      :placeholder="placeholder"
      :aria-label="placeholder"
      autocomplete="off"
      enterkeyhint="search"
      @keydown.esc="query = ''"
    />
    <button
      v-if="query"
      type="button"
      aria-label="Suche löschen"
      @click="query = ''"
    >
      <i class="pi pi-times" />
    </button>
  </div>
</template>

<style scoped>
.SearchField {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 6px 0 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-subtle);
}
.SearchField:focus-within {
  border-color: var(--main-color);
}
input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: none;
  color: var(--bp-text-strong);
}
input::placeholder {
  color: var(--bp-text-subtle);
}
input::-webkit-search-cancel-button {
  display: none;
}
button {
  width: 32px;
  height: 32px;
  border: 0;
  background: none;
  color: inherit;
}
.pi {
  font-size: 14px;
}
</style>
