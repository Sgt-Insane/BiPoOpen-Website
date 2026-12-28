<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
// Vorher gibt es diese Seite noch nicht, dann geht es zur Tabelle
if (!hasFinalFour(props.data))
  await navigateTo(
    `/League/${props.data.detail.competition.season}/${props.data.detail.competition.division}`,
    { replace: true },
  );
usePageMeta(
  () => `${getLeagueTitle(props.data)}, Final 4`,
  () => {
    const winnerName = getWinnerName(props.data);
    return winnerName
      ? `Meister: ${winnerName}`
      : "Die besten vier Teams spielen um die Meisterschaft";
  },
  () => getLeaguePreview(props.data),
);
</script>

<template>
  <LeagueFinalFour :data="data" @changed="emit('changed')" />
</template>
