<script setup lang="ts">
import type { LeagueSettings } from '@bipo/shared';
import wheelIcon from '../../../assets/league/wheel.png';

// Fester Schluessel: Beim Wechsel von Liga oder Saison bleibt die Seite mit ihrem Reiter stehen
definePageMeta({ key: 'league' });

const route = useRoute();
const { shownCompetition } = useSheets();
const { data: competitions } = await useCompetitions();

const seasons = computed(() => [...new Set(competitions.value.flatMap(({ type, season }) => (type === 'league' && season ? season : [])))].sort().reverse());
const season = computed(() => String(route.params.season));
if (!seasons.value.includes(season.value)) await navigateTo('/League', { replace: true });
const leagues = computed(() => competitions.value.filter(({ type, season: other }) => type === 'league' && other === season.value).sort((a, b) => a.division! - b.division!));
const cup = computed(() => competitions.value.find(({ type, season: other }) => type === 'cup' && other === season.value));
const competition = computed(() => {
    const segment = String(route.params.league ?? '');
    if (cup.value && segment.toLowerCase() === CUP_PATH_SEGMENT.toLowerCase()) return cup.value;
    return leagues.value.find(({ division }) => String(division) === segment) ?? leagues.value[0];
});
const isCup = computed(() => competition.value?.type === 'cup');
const { data, status, refresh } = await useCompetition(() => competition.value?.slug);

watch(competition, value => { shownCompetition.value = value ? { id: value.id, type: value.type } : null; }, { immediate: true });
onBeforeUnmount(() => { shownCompetition.value = null; });
// Unter dem Pokal liegt kein grauer Grund
useHead({ bodyAttrs: { class: () => (isCup.value ? '' : 'bp-gray-page') } });

// ─── Auswahl ───
const seasonOptions = computed(() => seasons.value.map(value => ({ value, label: formatSeason(value) })));
const leagueOptions = computed(() => [...leagues.value.map(({ division }) => ({ value: String(division), label: `${division}. Liga` })), ...cup.value ? [{ value: CUP_PATH_SEGMENT, label: 'League Cup' }] : []]);
const league = computed({
    get: () => (isCup.value ? CUP_PATH_SEGMENT : String(competition.value?.division)),
    set: value => navigateTo(`/League/${season.value}/${value}`, { replace: true }),
});

type View = 'table' | 'games' | 'final-four';
const view = ref<View>('table');
const slots = computed(() => competition.value?.settings as LeagueSettings);
// Das Final 4 beginnt erst, wenn die Hauptrunde komplett gespielt ist
const hasFinalFour = computed(() => {
    if (!data.value || isCup.value || !slots.value.finalFourSeeds) return false;
    const gameCount = getSeasonGameCount(data.value.detail);
    return gameCount > 0 && getSeasonGames(data.value.games).length >= gameCount;
});
watch(hasFinalFour, (hasIt) => { if (!hasIt && view.value === 'final-four') view.value = 'table'; });
const viewOptions = computed(() => [{ value: 'table' as const, label: 'Tabelle' }, { value: 'games' as const, label: 'Spiele' }, ...hasFinalFour.value ? [{ value: 'final-four' as const, label: 'Final 4' }] : []]);

const isDrawOpen = ref(false);

// ─── Vorschau beim Teilen ───
const title = computed(() => (isCup.value ? `League Cup ${formatSeason(season.value)}` : `BiPo League ${formatSeason(season.value)}, ${competition.value?.division}. Liga`));
usePageMeta(title, () => {
    if (!data.value) return 'Tabelle, Spieltage und Final 4 der BiPo League';
    const { detail, standings, games } = data.value;
    const getNames = (ids: string[]) => ids.map(id => detail.teams.find(team => team.id === id)?.name);
    if (competition.value?.winnerName) return `${isCup.value ? 'Pokalsieger' : 'Meister'}: ${competition.value.winnerName}`;
    if (isCup.value) {
        const stage = detail.stages.at(-1);
        const pairings = stage?.matchups.filter(({ isBye }) => !isBye) ?? [];
        const decided = pairings.filter(({ id }) => standings.matchups.find(({ matchupId }) => matchupId === id)?.winnerTeamId);
        return stage ? `${stage.name}: ${decided.length} von ${pairings.length} Paarungen entschieden` : 'Der League Cup startet in Kürze';
    }
    if (!games.length) return `${detail.teams.length} Teams kämpfen um die Meisterschaft`;
    const [first, second, third] = getNames(getLeagueTable(detail, getSeasonGames(games)).map(({ teamId }) => teamId));
    return `Tabellenführer ist ${first}${third ? ` vor ${second} und ${third}` : ''}`;
});
</script>

<template>
    <div :style="{ '--league-bar-height': `${(leagueOptions.length > 1 ? 48 : 0) + (isCup ? 0 : 45)}px` }">
        <header class="head bp-white-band bp-white-band--top">
            <h1 class="bp-title">BiPo League <InfoWord term="liga" class="info"><i class="pi pi-info-circle" /></InfoWord></h1>
            <PillSelect v-if="seasonOptions.length > 1" :modelValue="season" :options="seasonOptions" label="Saison" @update:modelValue="navigateTo(`/League/${$event}`)" />
        </header>
        <div class="bar bp-white-band">
            <SegmentTabs v-if="leagueOptions.length > 1" v-model="league" :options="leagueOptions" label="Liga" class="leagues" />
            <UnderlineTabs v-if="!isCup" v-model="view" :options="viewOptions" label="Ansicht" />
        </div>

        <template v-if="data">
            <LeagueCup v-if="isCup" :key="data.detail.competition.id" :data="data" @changed="refresh()" />
            <p v-else-if="!data.detail.teams.length" class="bp-empty">Für diese Liga sind noch keine Teams eingetragen.</p>
            <template v-else>
                <LeagueStandings v-if="view === 'table'" :data="data" :slots="slots" @changed="refresh()" />
                <LeagueMatchdays v-else-if="view === 'games'" :data="data" :slots="slots" @changed="refresh()" />
                <LeagueFinalFour v-else :data="data" @changed="refresh()" />
                <FloatingButton label="Spiele auslosen" :image="wheelIcon" @click="isDrawOpen = true" />
                <LeagueDrawSheet v-model:visible="isDrawOpen" :data="data" :leagues="leagues" />
            </template>
        </template>
        <p v-else-if="status === 'error'" class="bp-empty">Die Liga konnte nicht geladen werden.</p>
        <div v-else class="skeletons" aria-busy="true"><div v-for="index in 10" :key="index" class="bp-skeleton" /></div>
    </div>
</template>

<style scoped>
.head{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0 14px;
}
.head .bp-title{
    white-space: nowrap;
}
.info{
    min-width: 32px;
    min-height: 32px;
    margin: -6px 0 -6px -8px;
    font-size: .55em;
    opacity: .55;
    vertical-align: middle;
}
.bar{
    position: sticky;
    z-index: 4;
    top: var(--app-header-height);
}
.leagues{
    margin-bottom: 4px;
}
@media (width <= 350px){
    .head .bp-title{
        font-size: 25px;
    }
}
.skeletons{
    padding-top: 12px;
}
.skeletons .bp-skeleton{
    height: 52px;
    margin-bottom: 6px;
}
</style>
