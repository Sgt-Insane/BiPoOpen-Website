<script setup lang="ts">
import type { Player } from '@bipo/shared';

// Zeile einer beglichenen Schuld: wer und wann
defineProps<{ player: Player; date: string }>();
</script>

<template>
    <div class="DebtDone">
        <PlayerAvatar :name="player.name" :image-id="player.imageId" />
        <NuxtLink :to="getPlayerPath(player)" class="name">{{ player.name }}</NuxtLink>
        <slot><span class="date">{{ date }} ✓</span></slot>
    </div>
</template>

<style scoped>
.DebtDone{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 2px;
    --avatar-size: 36px;
}
.name{
    flex: 1;
    min-width: 0;
    color: var(--bp-text-strong);
    font-size: 15px;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: anywhere;
    text-decoration: none;
}
.date{
    flex-shrink: 0;
    color: var(--bp-secondary-text);
    font-size: 13px;
    font-weight: 700;
}
</style>
