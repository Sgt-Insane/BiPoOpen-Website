<script setup lang="ts">
const { year, slides } = useWrapped();
const numbers = computed(() => slides.value.numbers);
</script>

<template>
    <span class="wr-kick wr-a1 sn-kick">DAS JAHR IN ZAHLEN</span>
    <h2 class="wr-big wr-a1 sn-title">{{ year }} wurde<br>ordentlich<br>getrunken.</h2>
    <div class="sn-grid wr-a2">
        <div class="wr-tile" style="background: rgba(255,255,255,0.1)">
            <span class="wr-big sn-value">{{ formatNumber(numbers.games) }}</span>
            <span class="sn-label">Spiele eingetragen</span>
        </div>
        <div class="wr-tile" style="background: rgba(234,81,96,0.35)">
            <span class="wr-big sn-value">{{ formatNumber(numbers.cups) }}</span>
            <span class="sn-label">Becher getroffen</span>
        </div>
        <div class="wr-tile" style="background: rgba(81,196,235,0.22)">
            <span class="wr-big sn-value">{{ formatNumber(numbers.players) }}</span>
            <span class="sn-label">aktive Spieler</span>
            <span class="sn-sub">davon {{ numbers.newPlayers }} neu dabei</span>
        </div>
        <div class="wr-tile" style="background: rgba(255,255,255,0.1)">
            <span class="wr-big sn-value">{{ numbers.milesDue }}</span>
            <span class="sn-label">{{ numbers.milesDue === 1 ? 'nackte Meile' : 'nackte Meilen' }} fällig</span>
            <span class="sn-sub">davon {{ numbers.milesDone }} gelaufen</span>
        </div>
    </div>
    <div v-if="numbers.peakDay" class="wr-tile wr-a4 sn-peak">
        <span class="sn-peak-icon" aria-hidden="true">📅</span>
        <span class="sn-peak-text">
            <b>Spitzentag: {{ numbers.peakDay.label }}</b>
            <span>{{ numbers.peakDay.games }} Spiele an einem Abend</span>
        </span>
    </div>
</template>

<style scoped>
.sn-kick{
    margin-top: 18px;
    color: #51C4EB;
}
.sn-title{
    margin: 10px 0 22px;
    font-size: 40px;
}
.sn-grid{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}
.sn-value{
    font-size: 34px;
}
.sn-label{
    font-size: 13px;
    opacity: .85;
}
.sn-sub{
    font-size: 11.5px;
    opacity: .7;
}
.sn-peak{
    flex-direction: row;
    align-items: center;
    gap: 12px;
    margin-top: 10px;
    background: rgba(255, 255, 255, .08);
}
.sn-peak-icon{
    font-size: 28px;
}
.sn-peak-text{
    display: flex;
    flex-direction: column;

    b{ font-size: 14.5px; }
    span{ font-size: 12.5px; opacity: .8; }
}
</style>
