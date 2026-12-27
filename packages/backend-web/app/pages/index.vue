<script setup lang="ts">
// Vorlaeufig: Die richtige Startseite kommt, wenn Liga, Turniere und Profile stehen
definePageMeta({ isGray: true });
usePageMeta('Weck BiPo Open', 'Ergebnisse, Liga, Turniere und Weltrangliste rund ums BiPo');

const api = useApi();
const { data, refresh } = await useAsyncData('home-games', () => unwrap(api.games.get({ query: { limit: 8, withoutTournaments: true } })));
</script>

<template>
    <div class="home">
        <h1 class="bp-title">Letzte Spiele</h1>
        <GameCard v-for="game in data?.games" :key="game.id" :game="game" showChip @changed="refresh()" />
        <NuxtLink to="/Ergebnisse" class="bp-more-button">Alle Ergebnisse<i class="pi pi-angle-right" /></NuxtLink>
    </div>
</template>

<style scoped>
.home{
    max-width: 640px;
    margin: 0 auto;
    padding-top: 8px;
}
.bp-title{
    margin-bottom: 14px;
}
</style>
