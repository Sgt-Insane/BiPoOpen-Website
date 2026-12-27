<script setup lang="ts">
import { getAccuracy, getThrowStats, type Pair } from '@bipo/shared';

// Verlauf eines mit dem BiPo Knecht gezaehlten Spiels. Die Wuerfe laedt er erst beim Aufklappen
const props = defineProps<{ gameId: string }>();

const api = useApi();
const { data: game, error, refresh } = useAsyncData(`game-${props.gameId}`, () => unwrap(api.games({ id: props.gameId }).get()), { lazy: true, server: false });

const colors = computed(() => ([0, 1] as const).map(side => getSideColor(game.value?.cupColors ?? [], side)) as Pair<string>);
const stats = computed(() => (game.value ? getThrowStats(game.value.events, game.value) : []));
const accuracies = computed(() => stats.value.map((players, side) => {
    const hits = players.reduce((sum, entry) => sum + entry.hits, 0);
    const throws = players.reduce((sum, entry) => sum + entry.throws, 0);
    return { side: side as 0 | 1, hits, throws, accuracy: getAccuracy({ hits, throws }) };
}));
const info = computed(() => {
    const { referee, playedAt, endedAt } = game.value!;
    return [referee && `Schiri: ${referee}`, playedAt && endedAt && `${formatGameClock((endedAt.getTime() - playedAt.getTime()) / 1000)} min`].filter(Boolean).join(' · ');
});

// Im 1 gegen 1 nur die Wuerfe: Elo und Treffer stehen dort schon oben in der Teamzeile
const isTeamGame = computed(() => game.value!.sides.some(({ players }) => players.length > 1));
const rows = computed(() => getThrowLog(game.value!));
const tab = ref<'players' | 'throws'>('players');
const TABS = computed(() => [
    { value: 'players' as const, label: 'Spieler', note: String(game.value!.sides.flatMap(({ players }) => players).length) },
    { value: 'throws' as const, label: 'Würfe', note: String(rows.value.filter(({ kind }) => kind === 'throw').length) },
]);
const throwList = useTemplateRef('throwList');
const showThrow = async (index: number) => {
    tab.value = 'throws';
    await nextTick();
    throwList.value?.show(index);
};
</script>

<template>
    <div class="MatchTimeline">
        <p v-if="error" class="bp-empty">Der Spielverlauf lässt sich gerade nicht laden. <button type="button" class="retry" @click="refresh()">Nochmal versuchen</button></p>
        <p v-else-if="!game" class="bp-empty loading">Wird geladen …</p>
        <template v-else>
            <header><h3>Spielverlauf</h3><span v-if="info"><i v-if="game.referee" class="pi pi-flag" /> {{ info }}</span></header>
            <MatchCupChart :game="game" :colors="colors" @select="showThrow" />

            <div v-if="accuracies.some(({ throws }) => throws)" class="accuracy">
                <div v-for="{ side, hits, throws, accuracy } in accuracies" :key="side" class="accuracy-side" :style="{ '--side-color': colors[side] }">
                    <b>{{ accuracy }} %</b><small>{{ hits }} von {{ throws }}</small>
                    <span class="bar"><span :style="{ width: `${accuracy}%` }" /></span>
                </div>
                <span class="accuracy-title">Trefferquote</span>
            </div>

            <SegmentTabs v-if="isTeamGame" v-model="tab" :options="TABS" label="Spielverlauf" />
            <MatchPlayers v-if="isTeamGame && tab === 'players'" :game="game" :stats="stats" :colors="colors" />
            <MatchThrows v-else ref="throwList" :game="game" :rows="rows" :colors="colors" />
        </template>
    </div>
</template>

<style scoped>
.MatchTimeline{
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 10px 0 4px;
}
/* Etwa so hoch wie der fertige Verlauf, damit beim Laden wenig springt */
.loading{
    min-height: 260px;
}
.retry{
    padding: 0;
    border: 0;
    background: none;
    color: var(--main-color);
    font-weight: 700;
}
header{
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 8px;
    font-size: 12px;
    color: var(--bp-text-muted);
    font-variant-numeric: tabular-nums;
}
h3{
    margin: 0;
    font-size: 15px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
/* Team 1 links, Team 2 rechts, die Balken wachsen von der Mitte nach aussen */
.accuracy{
    position: relative;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
}
.accuracy-side{
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.25;
}
.accuracy-side b{
    font-size: 18px;
    font-weight: 900;
    color: var(--side-color);
}
.accuracy-side small{
    font-size: 12px;
    color: var(--bp-text-muted);
}
.bar{
    display: flex;
    justify-content: flex-end;
    width: 100%;
    height: 6px;
    margin-top: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: var(--bp-fill);
}
.bar span{
    border-radius: 3px;
    background: var(--side-color);
}
.accuracy-side + .accuracy-side{
    align-items: flex-end;
}
.accuracy-side + .accuracy-side .bar{
    justify-content: flex-start;
}
.accuracy-title{
    position: absolute;
    top: 3px;
    left: 50%;
    font-size: 13px;
    font-weight: 700;
    color: var(--bp-text-strong);
    transform: translateX(-50%);
}
</style>
