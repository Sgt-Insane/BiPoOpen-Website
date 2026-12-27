<template>
    <!-- Live-Ticker auf der Startseite: laufende Knecht-Spiele, nur wenn gerade eins laeuft -->
    <section v-if="games.length" class="HomeLiveGames">
        <h2 class="hl-title"><span class="hl-dot"></span> Live</h2>
        <LiveGameCard v-for="game in games" :key="game.id" :game="game"/>
    </section>
</template>

<script setup lang="ts">
import LiveGameCard from './LiveGameCard.vue';
import { useLiveGames } from './useLiveGames';

const { games } = useLiveGames();
</script>

<style scoped>
.HomeLiveGames{
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.hl-title{
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
.hl-dot{
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #E5484D;
    animation: hl-pulse 1.6s infinite;
}
@keyframes hl-pulse{
    0%{ box-shadow: 0 0 0 0 rgba(229, 72, 77, .6); }
    70%{ box-shadow: 0 0 0 8px rgba(229, 72, 77, 0); }
    100%{ box-shadow: 0 0 0 0 rgba(229, 72, 77, 0); }
}
</style>
