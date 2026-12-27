<script setup lang="ts">
defineProps<{ open: number; done: number; doneLabel: string }>();
</script>

<template>
    <div class="DebtStats">
        <div class="bp-card"><b>{{ open }}</b><span>noch offen</span></div>
        <div class="bp-card is-done"><b>{{ done }}</b><span>{{ doneLabel }}</span></div>
    </div>
</template>

<style scoped>
.DebtStats{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}
.DebtStats > div{
    display: flex;
    flex-direction: column;
    padding: 12px 12px 10px;
    color: var(--bp-text-muted);
    font-size: 13px;
}
b{
    color: var(--bp-text-strong);
    font-size: 28px;
    font-weight: 800;
    line-height: 1.1;
}
.is-done b{
    color: var(--bp-secondary-text);
}
</style>
