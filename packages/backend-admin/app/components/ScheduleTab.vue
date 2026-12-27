<script setup lang="ts">
// Spielplan eines Turniers bzw. Hauptrunde und Final Four einer Liga
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();
const { openEntry } = useGameSheets();
const api = useApi();
const { isBusy, run } = useAction();

const stages = computed(() => props.data.detail.stages);
const seasonGames = (stage: Stage) => props.data.games.filter(game => game.stage?.id === stage.id);
const activeCount = computed(() => props.data.detail.teams.filter(team => !team.withdrawn).length);
const getProgress = (stage: Stage) => {
    if (stage.type === 'season') return `${seasonGames(stage).length} von ${activeCount.value * (activeCount.value - 1)} Spielen`;
    const decided = stage.matchups.filter(({ id }) => props.data.standings.matchups.find(({ matchupId }) => matchupId === id)?.winnerTeamId).length;
    return `${decided} von ${stage.matchups.length} entschieden`;
};

// Paarung von Hand festlegen
const isEditing = ref(false);
const editing = shallowRef<{ stage: Stage; matchup: Matchup }>();
const team1Id = ref<string | null>(null);
const team2Id = ref<string | null>(null);
const edit = (stage: Stage, matchup: Matchup) => {
    editing.value = { stage, matchup };
    team1Id.value = matchup.team1Id;
    team2Id.value = matchup.team2Id;
    isEditing.value = true;
};
const options = computed(() => props.data.detail.teams.filter(({ id, withdrawn }) => !withdrawn && (!editing.value?.stage.teamIds.length || editing.value.stage.teamIds.includes(id))));
const save = async () => {
    const { id } = props.data.detail.competition;
    const matchupId = editing.value!.matchup.id;
    if (!await run(() => unwrap(api.manage.competitions({ id }).matchups({ matchupId }).put({ team1Id: team1Id.value, team2Id: team2Id.value })), 'Paarung geändert')) return;
    isEditing.value = false;
    emit('changed');
};
</script>

<template>
    <div class="ScheduleTab">
        <p v-if="!stages.length" class="bp-empty">Noch kein Spielplan. Unter „Gruppen“ kannst du auslosen.</p>
        <section v-for="stage in stages" :key="stage.id">
            <header class="stage-head">
                <h2 class="bp-section-title">{{ stage.name }}</h2>
                <span class="bp-help">{{ getProgress(stage) }}</span>
            </header>
            <template v-if="stage.type === 'season'">
                <button type="button" class="bp-btn bp-btn--primary bp-btn--wide add" @click="openEntry({ detail: data.detail, stage }, () => emit('changed'))"><i class="pi pi-plus" />Ligaspiel eintragen</button>
                <GameCard v-for="game in seasonGames(stage)" :key="game.id" :game="game" @changed="emit('changed')" />
                <p v-if="!seasonGames(stage).length" class="bp-empty">Noch keine Spiele</p>
            </template>
            <div v-else class="matchups">
                <MatchupCard v-for="matchup in stage.matchups" :key="matchup.id" :data="data" :stage="stage" :matchup="matchup" :canChange="stage.type !== 'group'" @changed="emit('changed')" @change="edit(stage, matchup)" />
            </div>
        </section>

        <BottomSheet v-model:visible="isEditing" fit>
            <template #header><h2 class="sheet-title">Paarung ändern · {{ editing?.stage.name }}</h2></template>
            <form class="edit" @submit.prevent="save">
                <TeamSelect v-model="team1Id" :teams="options" :excludedIds="[team2Id]" label="Team 1" placeholder="Steht noch nicht fest" showClear />
                <TeamSelect v-model="team2Id" :teams="options" :excludedIds="[team1Id]" label="Team 2" placeholder="Steht noch nicht fest" showClear />
                <p class="bp-help">Normalerweise nicht nötig: Die K.o.-Runde füllt sich nach den Ergebnissen von selbst.</p>
                <button class="bp-btn bp-btn--primary bp-btn--wide" :disabled="isBusy">Speichern</button>
            </form>
        </BottomSheet>
    </div>
</template>

<style scoped>
.ScheduleTab{
    display: flex;
    flex-direction: column;
    gap: 22px;
}
.stage-head{
    display: flex;
    align-items: baseline;
    justify-content: space-between;
}
.add{
    margin-bottom: 12px;
}
.matchups{
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    align-items: start;
    column-gap: 14px;
}
.edit{
    display: flex;
    flex-direction: column;
    gap: 14px;
}
</style>
