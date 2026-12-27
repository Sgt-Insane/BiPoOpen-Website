<template>
    <!-- WP-08 · Dein Jahr: Spieltage, Elo-Verlauf, Zahlen, nackte Meile -->
    <span class="wr-kick wr-a1 sy-kick">DEIN JAHR</span>
    <h2 class="wr-big wr-a1 sy-title">{{ player.firstName }}, <span class="sy-accent">{{ player.days }} {{ player.days === 1 ? 'Tag' : 'Tage' }}</span><br>am Tisch.</h2>

    <div class="sy-box wr-a2">
        <WrappedHeatmap :cells="player.heatmap" :palette="HEAT" />
        <div class="sy-chips">
            <span v-if="player.activeMonth" class="sy-chip"><span aria-hidden="true">📆</span><span><b>{{ player.activeMonth }}</b><br><span class="sy-dim">aktivster Monat</span></span></span>
            <span class="sy-chip"><span aria-hidden="true">🔁</span><span><b>{{ player.dayStreak }} {{ player.dayStreak === 1 ? 'Tag' : 'Tage' }}</b><br><span class="sy-dim">am Stück</span></span></span>
            <span v-if="player.favoriteWeekday" class="sy-chip"><span aria-hidden="true">🗓️</span><span><b>{{ player.favoriteWeekday }}</b><br><span class="sy-dim">Lieblingstag</span></span></span>
        </div>
    </div>

    <div v-if="chart" class="sy-elo wr-a3">
        <span class="sy-elo-head">
            <span>{{ eloHeadline }}</span>
            <span :style="{ color: chart.delta >= 0 ? '#6EE7A0' : '#FF8A96' }">{{ chart.delta >= 0 ? '+' : '−' }}{{ formatNumber(Math.abs(chart.delta)) }} ELO</span>
        </span>
        <div class="sy-chart">
            <svg width="330" height="100" viewBox="0 0 330 100" aria-hidden="true">
                <path :d="`${chart.line} L${chart.last.x} 82 L${chart.first.x} 82 Z`" fill="rgba(81,196,235,0.18)" />
                <path :d="chart.line" fill="none" stroke="#51C4EB" stroke-width="3" stroke-linejoin="round" />
                <path d="M10 82 H320" stroke="rgba(255,255,255,0.2)" />
                <circle :cx="chart.last.x" :cy="chart.last.y" r="5" fill="#FFFFFF" />
                <circle :cx="chart.first.x" :cy="chart.first.y" r="4.5" fill="rgba(255,255,255,0.6)" />
            </svg>
            <span class="sy-pin" :style="{ left: `${Math.max(6, chart.first.x - 4)}px`, top: `${chart.first.y - 24}px` }">{{ chart.firstLabel }}</span>
            <span class="sy-pin sy-pin--gold" :style="{ left: `${Math.min(324, chart.last.x + 4)}px`, top: `${Math.max(0, chart.last.y - 26)}px`, transform: 'translateX(-100%)' }">{{ chart.lastLabel }}</span>
            <span v-for="(letter, month) in MONTH_LETTERS" :key="month" class="sy-month" :style="{ left: `${10 + month * 310 / 11}px` }">{{ letter }}</span>
        </div>
    </div>

    <div class="sy-tiles wr-a4">
        <div class="wr-tile sy-tile"><span aria-hidden="true">🎮</span><b class="wr-big">{{ formatNumber(player.games) }}</b><span>Spiele gespielt</span></div>
        <div class="wr-tile sy-tile"><span aria-hidden="true">🍺</span><b class="wr-big">{{ formatNumber(player.hits) }}</b><span>Becher getroffen</span></div>
        <div class="wr-tile sy-tile"><span aria-hidden="true">🏆</span><b class="wr-big">{{ Math.round(player.winrate * 100) }} %</b><span>Siegquote · {{ player.wins }} {{ player.wins === 1 ? 'Sieg' : 'Siege' }}</span></div>
        <div class="wr-tile sy-tile"><span aria-hidden="true">🧹</span><b class="wr-big">{{ player.biggestWin?.score ?? '–' }}</b><span>{{ player.biggestWin ? `größter Sieg gegen ${player.biggestWin.opponent}` : 'noch kein Sieg' }}</span></div>
        <div class="wr-tile sy-tile"><span aria-hidden="true">🔥</span><b class="wr-big">{{ player.bestStreak }}</b><span>Siege am Stück</span></div>
        <div class="wr-tile sy-tile"><span aria-hidden="true">🎯</span><b class="wr-big">{{ formatNumber(player.maxHits) }}</b><span>Treffer in einem Spiel</span></div>
    </div>

    <div class="wr-tile wr-a5 sy-mile">
        <span aria-hidden="true" style="font-size: 24px">{{ player.miles.count ? '🏃‍♂️' : '🙌' }}</span>
        <span class="sy-mile-text">
            <b>{{ milesTitle }}</b>
            <span>{{ milesText }}</span>
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useWrapped } from '../wrappedContext';
import { MONTHS_SHORT, formatNumber } from '../wrappedStats';
import WrappedHeatmap from '../WrappedHeatmap.vue';

const { player: playerRef } = useWrapped();
const player = computed(() => playerRef.value!);

const HEAT = ['rgba(255,255,255,0.08)', '#7A2C3A', '#B83A4B', '#EA5160', '#FF9AA4'];
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// Elo am Ende jedes Monats, Linie zwischen y 30 (hoechster Wert) und 77 (niedrigster)
const chart = computed(() => {
    const elo = player.value.elo;
    if (!elo) return null;
    const points = elo.ratings
        .map((rating, month) => rating === null ? null : { month, rating })
        .filter((entry): entry is { month: number; rating: number } => !!entry);
    if (!points.length) return null;
    const ratings = points.map(entry => entry.rating);
    const min = Math.min(...ratings);
    const max = Math.max(...ratings);
    const toXY = ({ month, rating }: { month: number; rating: number }) => ({
        x: 10 + month * 310 / 11,
        y: max === min ? 54 : 77 - (rating - min) / (max - min) * 47,
    });
    const coords = points.map(toXY);
    const first = points[0];
    const last = points[points.length - 1];
    const rankText = (rank: number | null) => rank ? ` · Platz ${rank}` : '';
    return {
        line: coords.map((coord, index) => `${index ? 'L' : 'M'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`).join(' '),
        first: coords[0],
        last: coords[coords.length - 1],
        firstLabel: `${MONTHS_SHORT[first.month]}${first.month === 0 ? rankText(elo.startRank) : ''} · ${formatNumber(first.rating)}`,
        lastLabel: `${MONTHS_SHORT[last.month]}${rankText(elo.endRank)} · ${formatNumber(last.rating)}`,
        delta: elo.end - elo.start,
    };
});

const eloHeadline = computed(() => {
    const elo = player.value.elo!;
    if (elo.startRank && elo.endRank && elo.startRank !== elo.endRank) return `WELTRANGLISTE · PLATZ ${elo.startRank} AUF PLATZ ${elo.endRank}`;
    if (elo.endRank) return `WELTRANGLISTE · PLATZ ${elo.endRank}`;
    return 'WELTRANGLISTE · ELO-VERLAUF';
});

const milesTitle = computed(() => {
    const count = player.value.miles.count;
    return count ? `${count} nackte ${count === 1 ? 'Meile' : 'Meilen'}` : 'Keine nackte Meile';
});
const milesText = computed(() => {
    const { count, open, doneDate } = player.value.miles;
    if (!count) return 'In jedem Spiel mindestens einen Becher getroffen.';
    const times = count === 1 ? 'Einmal null Treffer.' : `${count}-mal null Treffer.`;
    if (open) return `${times} ${open === count ? 'Noch offen' : `${open} noch offen`}.`;
    return doneDate ? `${times} Gelaufen am ${doneDate.getDate()}. ${doneDate.toLocaleDateString('de-DE', { month: 'long' })} ✓` : `${times} Gelaufen ✓`;
});
</script>

<style scoped>
.sy-kick{
    margin-top: 14px;
    color: #51C4EB;
}
.sy-title{
    margin: 10px 0 12px;
    font-size: 34px;
}
.sy-accent{
    color: #51C4EB;
}
.sy-box{
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    border-radius: 18px;
    background: rgba(255, 255, 255, .06);
}
.sy-chips{
    display: flex;
    gap: 6px;
    margin-top: 2px;
}
.sy-chip{
    display: flex;
    flex: 1;
    align-items: center;
    gap: 5px;
    padding: 6px 7px;
    border-radius: 10px;
    background: rgba(255, 255, 255, .07);
    font-size: 11px;
    line-height: 1.15;

    > span:first-child{ font-size: 13px; }
}
.sy-dim{
    opacity: .75;
}
.sy-elo{
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 8px;
    padding: 10px 8px 4px;
    border-radius: 18px;
    background: rgba(255, 255, 255, .06);
}
.sy-elo-head{
    display: flex;
    justify-content: space-between;
    padding: 0 6px;
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 1px;

    span:first-child{ opacity: .75; }
}
.sy-chart{
    position: relative;
    align-self: center;
    width: 330px;
    height: 100px;

    svg{ position: absolute; top: 0; left: 0; }
}
.sy-pin{
    position: absolute;
    padding: 2px 7px;
    border-radius: 8px;
    background: rgba(255, 255, 255, .14);
    font-size: 10.5px;
    font-weight: 800;
    white-space: nowrap;
}
.sy-pin--gold{
    background: #F3CF6B;
    color: #3D2C05;
}
.sy-month{
    position: absolute;
    top: 86px;
    font-size: 9.5px;
    opacity: .6;
    transform: translateX(-50%);
}
.sy-tiles{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    margin-top: 8px;
}
.sy-tile{
    gap: 1px;
    padding: 10px 11px;
    background: rgba(255, 255, 255, .08);

    > span:first-child{ font-size: 14px; }
    b{ font-size: 22px; }
    > span:last-child{ font-size: 11px; line-height: 1.25; opacity: .8; }
}
.sy-mile{
    flex-direction: row;
    align-items: center;
    gap: 12px;
    margin-top: 6px;
    padding: 10px 14px;
    background: rgba(243, 207, 107, .16);
}
.sy-mile-text{
    display: flex;
    flex: 1;
    flex-direction: column;

    b{ font-size: 14.5px; }
    span{ font-size: 12px; opacity: .85; }
}
</style>
