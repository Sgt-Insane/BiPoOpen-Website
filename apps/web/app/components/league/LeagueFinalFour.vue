<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const emit = defineEmits<{ changed: [] }>();

const finalFour = computed(() => getFinalFour(props.data));
const openId = ref<string>();
const isOpen = ref(false);
const openSeries = computed(() => [...finalFour.value.semiFinals, finalFour.value.final, finalFour.value.thirdPlace].find(series => series?.id === openId.value));
const open = ({ id }: Series) => {
    openId.value = id;
    isOpen.value = true;
};
</script>

<template>
    <div class="FinalFour">
        <div class="bracket">
            <h2>Halbfinale</h2>
            <h2>Finale</h2>
            <div class="semi-finals">
                <div v-for="series in finalFour.semiFinals" :key="series.id" class="semi-final"><LeagueSeriesCard :series="series" @open="open(series)" /></div>
            </div>
            <div class="final">
                <div v-if="finalFour.final" class="final-slot">
                    <div v-if="finalFour.final.winner !== null" class="champion"><i class="pi pi-trophy" />Meister</div>
                    <LeagueSeriesCard :series="finalFour.final" is-final @open="open(finalFour.final)" />
                </div>
            </div>
            <div v-if="finalFour.thirdPlace" class="third-place">
                <h2>Spiel um Platz 3</h2>
                <LeagueSeriesCard :series="finalFour.thirdPlace" @open="open(finalFour.thirdPlace)" />
            </div>
        </div>
        <LeagueSeriesSheet v-model:visible="isOpen" :series="openSeries" @changed="emit('changed')" />
    </div>
</template>

<style scoped>
.FinalFour{
    padding: 16px 0 76px;
}
/* Links Halbfinals und Spiel um Platz 3, rechts das Finale auf halber Hoehe der Halbfinals */
.bracket{
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: calc(2 * var(--line-length));
    max-width: 640px;
    margin: 0 auto;
    --line-length: 12px;
    --line-color: var(--bp-border-strong);
    --semi-final-gap: 20px;
}
h2{
    margin-bottom: 8px;
    color: var(--main-color);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: .02em;
    text-transform: uppercase;
}
.semi-finals{
    display: flex;
    flex-direction: column;
    gap: var(--semi-final-gap);
}
.semi-final, .final-slot{
    position: relative;
}
/* Verbindungslinien: aus den Halbfinals heraus, senkrecht zusammen und ins Finale hinein */
.semi-final::after, .semi-final::before, .final-slot::before{
    content: '';
    position: absolute;
    background: var(--line-color);
}
.semi-final::after{
    top: 50%;
    right: calc(-1 * var(--line-length));
    width: var(--line-length);
    height: 2px;
}
.semi-final::before{
    right: calc(-1 * var(--line-length));
    width: 2px;
}
.semi-final:first-child::before{
    top: 50%;
    bottom: calc(-.5 * var(--semi-final-gap));
}
.semi-final:last-child::before{
    top: calc(-.5 * var(--semi-final-gap));
    bottom: 50%;
}
.final{
    display: flex;
    flex-direction: column;
    justify-content: center;
}
.final-slot::before{
    top: 50%;
    left: calc(-1 * var(--line-length));
    width: var(--line-length);
    height: 2px;
}
.champion{
    position: absolute;
    bottom: 100%;
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 6px;
    color: var(--bp-gold);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: .02em;
    text-transform: uppercase;
}
.champion .pi{
    color: #e2b93b;
    font-size: 11px;
}
.third-place{
    margin-top: 28px;
}
</style>
