<script setup lang="ts">
import type { TournamentSettings } from "@bipo/shared";

const props = defineProps<{ data: CompetitionData }>();
// Ohne Treffer je Spieler gibt es keine Liste
if (
  !(props.data.detail.competition.settings as TournamentSettings)
    .trackPlayerShots
)
  throw createError({ statusCode: 404, fatal: true });
usePageMeta(
  () => `${props.data.detail.competition.name}, MVP`,
  () => {
    const [first] = getMvpList(props.data.games);
    return first
      ? `Am besten trifft ${first.player.name} mit ${formatAverage(first.average)} Treffern pro Spiel`
      : "Wer trifft am besten?";
  },
  () => ({
    kicker: props.data.detail.competition.name,
    title: "MVP",
    icon: "ranking",
    ranking: getMvpList(props.data.games)
      .slice(0, 3)
      .map(({ player, average }) => ({
        name: player.name,
        imageId: player.imageId,
        note: `${formatAverage(average)} Treffer pro Spiel`,
      })),
  }),
);
</script>

<template>
  <TournamentMvp :games="data.games" />
</template>
