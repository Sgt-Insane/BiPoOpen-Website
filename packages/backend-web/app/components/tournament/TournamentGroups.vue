<script setup lang="ts">
import type { TournamentSettings } from '@bipo/shared';

const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();

const groups = computed(() => getGroups(props.data));
const settings = computed(() => props.data.detail.competition.settings as TournamentSettings);
// Steht in der Adresse, damit man eine Gruppe verschicken kann: ?gruppe=B
const route = useRoute();
const index = computed(() => Math.max(0, groups.value.findIndex((_, position) => getGroupLetter(position) === String(route.query.gruppe).toUpperCase())));
const group = computed(() => groups.value[index.value]);
const nextRound = computed(() => props.data.detail.stages.find(({ type }) => type === 'ko')?.name);
const zones = computed(() => group.value?.rows.map((_, place): Zone => (place < settings.value.advancingTeamsPerGroup ? 'qualify' : null)));

const top = useTemplateRef('top');
// Wer weiter unten war, faengt bei der neuen Gruppe wieder oben an
const show = async (newIndex: number) => {
    if (!groups.value[newIndex]) return;
    await navigateTo({ query: { ...route.query, gruppe: getGroupLetter(newIndex) } }, { replace: true });
    if (top.value && top.value.getBoundingClientRect().top < 0) top.value.scrollIntoView();
};
const swipe = useSwipe(direction => show(index.value + direction));

const teamId = ref<string>();
const isTeamOpen = ref(false);
const openTeam = (id: string) => {
    teamId.value = id;
    isTeamOpen.value = true;
};
</script>

<template>
    <p v-if="!group" class="bp-empty">Die Gruppen stehen noch nicht fest.</p>
    <div v-else ref="top" class="TournamentGroups">
        <div class="letters" role="tablist" aria-label="Gruppe">
            <button v-for="({ stage }, position) in groups" :key="stage.id" type="button" role="tab" :aria-label="stage.name" :aria-selected="position === index" @click="show(position)">{{ getGroupLetter(position) }}</button>
        </div>
        <div :key="group.stage.id" class="group" v-on="swipe">
            <h2>{{ group.stage.name }}</h2>
            <StandingsTable :rows="group.rows" :teams="data.detail.teams" :zones="zones" :showDifference="settings.hasScores" showPlayers @select="openTeam">
                <span v-if="nextRound" class="bp-zone-qualify">{{ nextRound }}</span>
            </StandingsTable>
            <h2 class="games-title">Spiele</h2>
            <TournamentMatch v-for="matchup in group.stage.matchups" :key="matchup.id" :data="data" :matchup="matchup" @changed="emit('changed')" />
        </div>
        <TournamentTeamSheet v-model:visible="isTeamOpen" :data="data" :teamId="teamId" @changed="emit('changed')" />
    </div>
</template>

<style scoped>
.TournamentGroups{
    scroll-margin-top: calc(var(--app-header-height) + 45px);
}
.letters{
    position: sticky;
    z-index: 3;
    top: calc(var(--app-header-height) + 45px);
    display: flex;
    gap: 4px;
    padding: 12px 0;
    background: var(--page-gray);
}
.letters button{
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0;
    border: 1px solid var(--bp-border-strong);
    border-radius: 10px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font-size: 15px;
    font-weight: 700;
}
.letters button:hover{
    background: var(--bp-fill-soft);
}
.letters button[aria-selected="true"]{
    border-color: var(--main-color);
    background: var(--main-color);
    color: white;
}
.group{
    animation: appear .2s ease;
}
@keyframes appear{
    from{ opacity: 0; }
}
h2{
    margin: 4px 0 10px;
    color: var(--main-color);
    font-size: 22px;
    line-height: 1.3;
}
.games-title{
    margin-top: 24px;
}
</style>
