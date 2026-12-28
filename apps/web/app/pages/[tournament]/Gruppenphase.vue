<script setup lang="ts">
// Auch unter /2026 und dem alten Link /2026/Teams. /2026/Anmeldung zeigt nach der Auslosung die Gruppen
definePageMeta({ alias: ["", "Teams", "Anmeldung"] });
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
usePageMeta(
  () => props.data.detail.competition.name,
  () => getTournamentSummary(props.data),
  () => getTournamentPreview(props.data),
);
</script>

<template>
  <TournamentGroups :data="data" @changed="emit('changed')" />
</template>
