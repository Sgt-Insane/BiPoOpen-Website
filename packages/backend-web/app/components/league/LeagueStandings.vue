<script setup lang="ts">
const props = defineProps<{ data: CompetitionData; slots: LeagueSlots }>();
const emit = defineEmits<{ changed: [] }>();

type Round = 'all' | 'first' | 'second';
const ROUNDS: { value: Round; label: string }[] = [{ value: 'all', label: 'Gesamt' }, { value: 'first', label: 'Hinrunde' }, { value: 'second', label: 'Rückrunde' }];
const round = ref<Round>('all');

const seasonGames = computed(() => getSeasonGames(props.data.games));
const rounds = computed(() => splitByRound(seasonGames.value));
// Erst mit dem ersten Rueckrundenspiel gibt es etwas zu trennen
const hasSecondRound = computed(() => rounds.value[1].length > 0);
const games = computed(() => (!hasSecondRound.value || round.value === 'all' ? seasonGames.value : rounds.value[round.value === 'first' ? 0 : 1]));
// Aufstieg, Final 4 und Abstieg entscheidet nur die Gesamttabelle. Zurueckgezogene Teams stehen nur dort
const isTotal = computed(() => games.value === seasonGames.value);
const teams = computed(() => (isTotal.value ? props.data.detail.teams : getActiveTeams(props.data.detail.teams)));

const teamId = ref<string>();
const isTeamOpen = ref(false);
const openTeam = (id: string) => {
    teamId.value = id;
    isTeamOpen.value = true;
};
</script>

<template>
    <div>
        <ChipTabs v-if="hasSecondRound" v-model="round" :options="ROUNDS" label="Runde" class="rounds" />
        <LeagueTable :teams="teams" :games="games" :slots="isTotal ? slots : undefined" class="table" :class="{ 'table--first': !hasSecondRound }" @select="openTeam" />
        <LeagueTeamSheet v-model:visible="isTeamOpen" :data="data" :teamId="teamId" @changed="emit('changed')" />
    </div>
</template>

<style scoped>
.rounds{
    position: sticky;
    z-index: 3;
    top: calc(var(--app-header-height) + var(--league-bar-height));
    padding: 12px 0;
    background: var(--page-gray);
}
.table{
    margin-bottom: 76px;    /* Platz fuer den schwebenden Knopf */
}
.table--first{
    margin-top: 12px;
}
</style>
