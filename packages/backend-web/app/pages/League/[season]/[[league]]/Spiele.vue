<script setup lang="ts">
import type { LeagueSettings } from '@bipo/shared';

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const slots = computed(() => props.data.detail.competition.settings as LeagueSettings);
usePageMeta(() => `${getLeagueTitle(props.data)}, Spiele`, () => `${getSeasonGames(props.data.games).length} von ${getSeasonGameCount(props.data.detail)} Spielen gespielt`);
</script>

<template>
    <LeagueMatchdays :data="data" :slots="slots" @changed="emit('changed')" />
</template>
