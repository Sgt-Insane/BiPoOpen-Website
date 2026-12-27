<template>
    <div class="KnechtControls" @click.stop>
        <!-- Re-Rack oben, gleich gross wie die anderen Knoepfe, in Gruen -->
        <button v-if="game.canReRack.value" type="button" class="kn-control kn-control-rerack" :disabled="!!game.pick.value || !!game.pendingBall.value" @click="game.reRack()">
            <KnechtIcon name="reRack" /> <span>Re-Rack <small>({{ reRacksLeft }} übrig)</small></span>
        </button>

        <button
            type="button"
            class="kn-control kn-control-bouncer"
            :class="{ 'kn-control--armed': game.bouncerArmed.value }"
            :disabled="!!game.pick.value"
            @click="game.toggleBouncer()"
        >
            <KnechtIcon name="bouncer" />
            <span>{{ bouncerLabel }}</span>
        </button>

        <!-- Nach einem Nullwurf: "Gefangen?". Der Platz bleibt immer frei, damit die Becher nicht verrutschen (leer = Tisch) -->
        <div v-if="catchSlot" class="kn-catch-slot">
            <KnechtCatch v-if="catchTeam !== null" :game="game" :team="catchTeam" @catch="$emit('catch', $event)" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import KnechtCatch from './KnechtCatch.vue';
import KnechtIcon from './KnechtIcon.vue';
import type { BiPoKnechtGame } from './useBiPoKnecht';

// catchSlot: Platz fuer die Gesichter des werfenden Teams (Schiri quer: die liegen woanders). catchTeam: gerade zu sehen
const props = withDefaults(defineProps<{ game: BiPoKnechtGame; catchSlot?: boolean; catchTeam?: number | null }>(), { catchTeam: null });
defineEmits<{ catch: [player: number] }>();

const bouncerLabel = computed(() => props.game.bouncerArmed.value ? 'Bouncer aktiv' : 'Bouncer');

const reRacksLeft = computed(() => props.game.state.value.reRacksLeft[props.game.state.value.activeTeamIndex]);
</script>

<style scoped>
.KnechtControls{
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    width: min(240px, 100%);
    /* Zwischen den Knoepfen liegt der Tisch */
    pointer-events: none;
}
.kn-catch-slot{
    display: flex;
    align-items: center;
    justify-content: center;
    /* So hoch wie ein Knopf, die Gesichter ragen 2 px in den Abstand: die Becher brauchen auf niedrigen Handys jeden Pixel */
    height: 40px;
}
/* Darf breiter sein als die Knoepfe (4 Spieler), bleibt aber im Tisch */
.kn-catch-slot > *{
    flex: none;
    max-width: calc(100cqw - 16px);
}
/* Mit Namen: neben den runden Knoepfen am rechten Rand bleiben (sonst traefe der Finger "Sonderaktion"), lange Namen werden gekuerzt */
.kn-catch-slot > :not(.kn-catch--many){
    position: relative;
    left: -24px;
    max-width: calc(100cqw - 66px);
}
:global(.kn-rack--rotated .kn-catch-slot > :not(.kn-catch--many)){ left: 24px !important; }
.kn-control{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 40px;
    padding: 0 12px;
    border: 1.5px solid var(--bp-border);
    border-radius: 12px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    pointer-events: auto;
    box-shadow: 0 2px 6px rgba(0, 0, 0, .06);
    transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.kn-control:active:not(:disabled){
    transform: scale(.97);
}
.kn-control:disabled{
    opacity: .5;
    cursor: default;
}
.kn-control--armed{
    border-color: #F5A524;
    background: #F5A524;
    color: white;
}
.kn-control-rerack{
    border-color: #1F8A70;
    background: #1F8A70;
    color: white;
}
.kn-control-rerack small{
    font-weight: 600;
    opacity: .85;
}
</style>
