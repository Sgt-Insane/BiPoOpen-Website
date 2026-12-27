<script setup lang="ts">
import type { Game } from '@bipo/shared';

// Letzte Spiele, neueste zuerst. Weitere kommen seitenweise nach
const props = defineProps<{ playerId: string }>();
const emit = defineEmits<{ changed: [] }>();
const PREVIEW_COUNT = 5;
const PAGE_SIZE = 20;

const api = useApi();
const load = (limit: number, offset = 0) => unwrap(api.games.get({ query: { playerId: props.playerId, onlyRanked: true, limit, offset } }));
const { data, refresh } = await useAsyncData(`player-games-${props.playerId}`, () => load(PREVIEW_COUNT));
const more = shallowRef<Game[]>([]);
const games = computed(() => [...data.value?.games ?? [], ...more.value]);
const remaining = computed(() => (data.value?.total ?? 0) - games.value.length);

const { isBusy, run } = useAction();
const loadMore = () => run(async () => {
    const page = await load(PAGE_SIZE, games.value.length);
    // Kommt gerade ein Spiel dazu, verschiebt sich die Liste: nichts doppelt zeigen
    more.value = [...more.value, ...page.games.filter(({ id }) => !games.value.some(game => game.id === id))];
});
const onChanged = async () => {
    more.value = [];
    await refresh();
    emit('changed');
};
const hasWon = ({ sides: [side1, side2] }: Game) => (side1.players.some(({ player }) => player?.id === props.playerId) ? side1.score > side2.score : side2.score > side1.score);
</script>

<template>
    <section v-if="games.length">
        <div class="bp-section-head">
            <h2>Letzte Spiele</h2>
            <button v-if="!more.length && remaining > 0" type="button" class="all" :disabled="isBusy" @click="loadMore">Alle {{ data!.total.toLocaleString('de-DE') }} <i class="pi pi-angle-right" /></button>
        </div>
        <GameCard v-for="game in games" :key="game.id" :game="game" showChip showElo @changed="onChanged">
            <template #meta><span class="result" :class="hasWon(game) ? 'is-win' : 'is-loss'">{{ hasWon(game) ? 'Sieg' : 'Niederlage' }}</span></template>
        </GameCard>
        <button v-if="more.length && remaining > 0" type="button" class="bp-more-button" :disabled="isBusy" @click="loadMore">Mehr anzeigen ({{ remaining.toLocaleString('de-DE') }} weitere)</button>
    </section>
</template>

<style scoped>
.all{
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--main-color);
    font-size: 14px;
    font-weight: 700;
}
.result{
    margin-left: auto;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
}
.is-win{
    background: color-mix(in srgb, var(--bp-success) 15%, transparent);
    color: var(--bp-success);
}
.is-loss{
    background: color-mix(in srgb, var(--bp-danger) 15%, transparent);
    color: var(--bp-danger);
}
</style>
