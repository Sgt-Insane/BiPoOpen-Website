<script setup lang="ts">
const route = useRoute();
const { ensureViewer } = useViewer();
// Erst im Browser: Das HTML vom Server ist fuer alle gleich. Wer angemeldet ist, kommt danach dazu
onMounted(() => ensureViewer().catch(() => {}));
const { isWinter } = useWinter();
useHead({
  htmlAttrs: { class: () => (isWinter.value ? "bp-winter" : "") },
  bodyAttrs: { class: () => (route.meta.isGray ? "bp-gray-page" : "") },
});
</script>

<template>
  <div>
    <AppHeader />
    <main class="Page"><slot /></main>
    <AppFooter />
    <AppBottomNav />
    <LazyWinterSnow v-if="isWinter" />
    <PlayerSearchSheet />
    <TournamentSheet />
    <AddGameSheet />
    <NewAchievementsSheet />
    <InfoBubble />
  </div>
</template>
