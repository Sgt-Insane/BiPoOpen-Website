<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
usePageMeta(
  () => `${props.data.detail.competition.name}, K.o.-Phase`,
  () => getTournamentSummary(props.data),
  () => ({ kicker: "K.o.-Phase", ...getTournamentPreview(props.data) }),
);
</script>

<template>
  <TournamentBracket :data="data" />
</template>
