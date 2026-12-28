<script setup lang="ts">
// Fester Link auf die laufende Saison
definePageMeta({ alias: ["/BiPo-League", "/Spielplan"] });
const { data: competitions } = await useCompetitions();
const season = competitions.value
  .flatMap(({ type, season }) => (type === "league" && season ? season : []))
  .sort()
  .at(-1);
if (season) await navigateTo(`/League/${season}`, { replace: true });
</script>

<template>
  <p class="bp-empty">Es gibt noch keine Saison.</p>
</template>
