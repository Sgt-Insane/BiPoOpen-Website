<script setup lang="ts">
import { FORMATIONS, type PlayerAchievements } from '@bipo/shared';

// Dieselben Bilder wie die Animation im BiPo Knecht. Geschaffte zuerst, sonst die Reihenfolge des Knechts
const props = defineProps<{ formations: PlayerAchievements['formations'] }>();
const entries = computed(() => FORMATIONS
    .map(formation => ({ formation, count: props.formations.find(({ name }) => name === formation.name)?.count ?? 0 }))
    .sort((a, b) => Number(b.count > 0) - Number(a.count > 0)));
</script>

<template>
    <div>
        <p class="hint">Zählt, wenn dein Treffer im BiPo Knecht genau diese Becher stehen lässt. Im Doppel zählt auch der Treffer deines Partners.</p>
        <div class="grid">
            <div v-for="{ formation, count } in entries" :key="formation.name" class="formation" :class="{ 'is-locked': !count }">
                <div class="image" :style="getFormationTileStyle(formation)">
                    <KnechtFormationImage :formation="formation" still class="rack" />
                    <span v-if="count" class="done"><i class="pi pi-check" /></span>
                </div>
                <b>{{ formation.name }}</b>
                <small v-if="count">{{ count }} × geschafft</small>
                <small v-else><i class="pi pi-lock" /> noch nie</small>
            </div>
        </div>
    </div>
</template>

<style scoped>
.hint{
    margin: 0 0 10px;
    color: var(--bp-text-muted);
    font-size: 13px;
}
.grid{
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 10px;
}
.formation{
    min-width: 0;
    padding: 8px 8px 10px;
    border: 1px solid var(--bp-border);
    border-radius: 16px;
    background: var(--bp-surface);
}
.image{
    position: relative;
    display: grid;
    place-items: center;
    height: 124px;
    overflow: hidden;
    border-radius: 10px;
}
.rack{
    zoom: .56;
}
.done{
    position: absolute;
    top: 6px;
    right: 6px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--bp-success);
    color: white;
}
.done .pi{
    font-size: 11px;
    font-weight: 700;
}
.formation b, .formation small{
    display: block;
}
.formation b{
    margin-top: 8px;
    color: var(--bp-text-strong);
    font-size: 14px;
    line-height: 1.25;
}
.formation small{
    margin-top: 1px;
    color: var(--bp-primary-text);
    font-size: 12px;
    font-weight: 600;
}
.formation small .pi{
    font-size: 10px;
}
.is-locked{
    border-style: dashed;
    border-color: var(--bp-border-strong);
    background: none;
}
.is-locked .image{
    filter: grayscale(1);
    opacity: .4;
}
.is-locked :is(b, small){
    color: var(--bp-text-muted);
    font-weight: 600;
}
</style>
