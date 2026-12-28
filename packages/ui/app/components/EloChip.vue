<script setup lang="ts">
// Einzige Darstellung eines Elo-Werts. delta: Veraenderung durch das Spiel. isAverage: Schnitt eines Teams
defineProps<{ rating: number; delta?: number; isAverage?: boolean }>();
</script>

<template>
    <span class="EloChip" title="Elo">
        <i class="pi pi-chart-line icon" aria-hidden="true" />
        <span>{{ isAverage ? 'Ø ' : '' }}{{ formatScore(rating) }}</span>
        <span v-if="delta !== undefined" class="delta" :class="{ 'is-up': delta > 0, 'is-down': delta < 0 }">{{ formatDelta(delta) }}</span>
    </span>
</template>

<style scoped>
/* Alles in em: --elo-chip-size skaliert den ganzen Chip. Auf dunklen Karten setzt die Umgebung die --bp-Farben */
.EloChip{
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: .35em;
    width: fit-content;
    padding: .1em .5em;
    border-radius: .5em;
    background: var(--bp-fill);
    color: var(--bp-text);
    font-size: var(--elo-chip-size, 12px);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    white-space: nowrap;
}
.icon{
    color: var(--bp-text-subtle);
    font-size: .85em;
}
.delta{
    color: var(--bp-text-muted);
}
.delta.is-up{
    color: var(--bp-success);
}
.delta.is-down{
    color: var(--bp-danger);
}
</style>
