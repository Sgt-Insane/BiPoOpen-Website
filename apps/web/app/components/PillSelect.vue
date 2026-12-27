<script setup lang="ts" generic="T extends string">
// Kleine Auswahl als Pille. Das eigene Feld des Browsers sieht schon im HTML vom Server richtig aus
const value = defineModel<T>({ required: true });
defineProps<{ options: { value: T; label: string }[]; label: string; disabled?: boolean }>();
</script>

<template>
    <span class="PillSelect">
        <select v-model="value" :aria-label="label" :disabled="disabled">
            <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <i class="pi pi-chevron-down" />
    </span>
</template>

<style scoped>
.PillSelect{
    position: relative;
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
}
select{
    width: 100%;
    height: 36px;
    padding: 0 32px 0 14px;
    border: 1px solid var(--bp-border-strong);
    border-radius: 999px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font-size: 14px;
    font-weight: 700;
    appearance: none;
    cursor: pointer;
}
select:disabled{
    opacity: .45;
    cursor: default;
}
.pi{
    position: absolute;
    right: 13px;
    font-size: 11px;
    pointer-events: none;
}
</style>
