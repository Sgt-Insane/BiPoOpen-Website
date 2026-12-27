<template>
    <span class="KnechtBallClock" :class="{ 'kbc--stopped': stopped }" role="timer" :aria-label="`Ball in der Hand seit ${label}`">
        <span class="kbc-ball" aria-hidden="true"></span>{{ label }}
    </span>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import type { HeldBall } from './knechtTurnClock';
import type { BiPoKnechtGame } from './useBiPoKnecht';

// Laufende Uhr am Namen: so lange hat der Spieler den Ball schon in der Hand. Eigenes Bauteil, damit nur diese Zahl neu
// gezeichnet wird und nicht die ganze Spielerkarte.
const props = defineProps<{ game: BiPoKnechtGame; ball: HeldBall }>();

const now = ref(Date.now());
const timer = setInterval(() => { now.value = Date.now(); }, 100);
onUnmounted(() => clearInterval(timer));

const stopped = computed(() => props.game.isBallThrown(props.ball));
const label = computed(() => {
    // Erst nach dem Antippen neu berechnen: der letzte Takt kann etwas davor liegen
    const tenths = Math.floor(Math.max(0, props.game.getHeldMs(props.ball, now.value)) / 100);
    const seconds = Math.floor(tenths / 10);
    return seconds < 60 ? `${seconds},${tenths % 10} s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});
</script>

<style scoped>
.KnechtBallClock{
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    margin-left: auto;
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--kn-team-color);
    color: white;
    font-size: 13px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.kbc-ball{
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: white;
    animation: kbc-pulse 1s ease-in-out infinite;
}
.kbc--stopped .kbc-ball{ animation: none; opacity: .5; }
@keyframes kbc-pulse{ 50%{ transform: scale(.6); } }
@media (prefers-reduced-motion: reduce){
    .kbc-ball{ animation: none; }
}
</style>
