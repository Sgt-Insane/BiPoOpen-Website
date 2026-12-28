<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
usePageMeta(
  () => `${props.data.detail.competition.name}, K.o.-Phase`,
  () => getTournamentSummary(props.data),
  () => ({ kicker: "K.o.-Phase", ...getTournamentPreview(props.data) }),
);
</script>

<template>
  <TournamentBracket :data="data" @changed="emit('changed')" />
</template>
