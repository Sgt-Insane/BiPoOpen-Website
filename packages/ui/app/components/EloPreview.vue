<script setup lang="ts">
// Elo-Wechsel, den ein Ergebnis bringen wuerde
defineProps<{ changes: EloChange[] }>();
const isExplanationOpen = ref(false);
</script>

<template>
    <div class="EloPreview">
        <header><span>Elo nach diesem Spiel</span><button type="button" aria-label="Elo erklärt" @click="isExplanationOpen = true"><i class="pi pi-info" /></button></header>
        <div v-for="{ name, before, delta } in changes" :key="name" class="row">
            <span v-fit-text class="name">{{ name }}</span>
            <span class="rating">{{ formatScore(before) }} → <EloChip :rating="before + delta" :delta="delta" /></span>
        </div>
        <EloExplainedSheet v-model:visible="isExplanationOpen" />
    </div>
</template>

<style scoped>
.EloPreview{
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border-radius: 14px;
    background: var(--bp-fill-soft);
    color: var(--bp-text-strong);
}
header{
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 700;
}
button{
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    margin: -5px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--bp-text-muted);
}
.pi{
    padding: 5px;
    border: 1.5px solid var(--bp-text-subtle);
    border-radius: 50%;
    font-size: 9px;
}
.row{
    display: flex;
    align-items: baseline;
    gap: 12px;
}
.name{
    flex: 1;
    min-width: 0;
    white-space: nowrap;
}
.rating{
    color: var(--bp-text-muted);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
}
</style>
