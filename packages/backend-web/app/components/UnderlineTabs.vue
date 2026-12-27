<script setup lang="ts" generic="T extends string">
// Reiter einer Seite: ueber die ganze Breite, der aktive ist unterstrichen
const value = defineModel<T>({ required: true });
defineProps<{ options: { value: T; label: string }[]; label: string }>();
</script>

<template>
    <div class="UnderlineTabs" role="tablist" :aria-label="label">
        <button v-for="option in options" :key="option.value" type="button" role="tab" :aria-selected="option.value === value" @click="value = option.value">{{ option.label }}</button>
    </div>
</template>

<style scoped>
.UnderlineTabs{
    display: flex;
    border-bottom: 1px solid var(--bp-border);
}
button{
    flex: 1;
    height: 44px;
    margin-bottom: -1px;
    padding: 0 8px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--bp-text-muted);
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
}
button:hover{
    color: var(--bp-text-strong);
}
button[aria-selected="true"]{
    border-color: var(--main-color);
    color: var(--main-color);
}
</style>
