<script setup lang="ts">
const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ series?: Series }>();
const emit = defineEmits<{ changed: [] }>();

const headline = computed(() => {
    if (!props.series) return '';
    const { wins, winner, teams, games } = props.series;
    if (winner !== null) return `${teams[winner]!.name} gewinnt ${Math.max(...wins)} : ${Math.min(...wins)}`;
    return games.length ? `Stand ${wins[0]} : ${wins[1]}` : 'Noch nicht gespielt';
});
</script>

<template>
    <BottomSheet v-model:visible="visible" fit>
        <template #header>
            <div v-if="series">
                <div class="title">{{ series.title }}</div>
                <h2 class="sheet-title">{{ headline }}</h2>
            </div>
        </template>
        <template v-if="series">
            <div v-for="(game, index) in series.games" :key="game.id">
                <div class="bp-label">Spiel {{ index + 1 }}</div>
                <GameCard :game="game" @changed="emit('changed')" />
            </div>
            <MatchElement v-if="!series.games.length" :match="series.match" compact />
            <p class="bp-help">Best of {{ series.bestOf }}</p>
        </template>
    </BottomSheet>
</template>

<style scoped>
.title{
    color: var(--main-color);
    font-size: 12px;
    font-weight: 700;
}
.bp-label{
    margin-bottom: 4px;
}
</style>
