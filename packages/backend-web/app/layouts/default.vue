<script setup lang="ts">
const route = useRoute();
const { loadViewer } = useViewer();
// Erst im Browser: Das HTML vom Server ist fuer alle gleich. Wer Rechte hat, sieht danach die Aktionen an den Spielen
onMounted(() => loadViewer().catch(() => {}));
useHead({ bodyAttrs: { class: () => (route.meta.isGray ? 'bp-gray-page' : '') } });
</script>

<template>
    <div>
        <AppHeader />
        <main class="Page"><slot /></main>
        <AppFooter />
        <AppBottomNav />
        <PlayerSearchSheet />
        <TournamentSheet />
        <AddGameSheet />
        <GameSheets />
        <InfoBubble />
    </div>
</template>
