<template>
    <!-- Spielfeld des Knechts zum Zuschauen: gleiche Komponenten, nichts antippbar.
         Schmal: Teams oben und unten wie im Spielermodus. Breit: links und rechts wie beim Schiri. -->
    <div class="LiveField" :class="{ 'LiveField--wide': wide }">
        <template v-if="wide">
            <div v-for="teamIndex in [0, 1]" :key="teamIndex" class="lf-side" :class="{ 'lf-side--target': isTarget(teamIndex) }">
                <KnechtPlayers :game="field" :teamIndex="teamIndex" :compact="isTarget(teamIndex)" readonly />
                <div class="lf-rack">
                    <KnechtRack :game="field" :teamIndex="teamIndex" :direction="teamIndex === 0 ? 'left' : 'right'" :isTarget="isTarget(teamIndex)" :owners="owners.racks[teamIndex]" showDrinkers readonly />
                    <span v-if="formations[teamIndex]" class="lf-formation">{{ formations[teamIndex]!.name }}</span>
                </div>
            </div>
        </template>
        <template v-else>
            <KnechtPlayers :game="field" :teamIndex="1" :compact="isTarget(1)" readonly />
            <div v-for="teamIndex in [1, 0]" :key="teamIndex" class="lf-rack" :class="{ 'lf-rack--target': isTarget(teamIndex) }">
                <KnechtRack :game="field" :teamIndex="teamIndex" :direction="teamIndex === 1 ? 'up' : 'down'" :isTarget="isTarget(teamIndex)" :owners="owners.racks[teamIndex]" showDrinkers readonly />
                <span v-if="formations[teamIndex]" class="lf-formation">{{ formations[teamIndex]!.name }}</span>
            </div>
            <KnechtPlayers :game="field" :teamIndex="0" :compact="isTarget(0)" readonly />
        </template>
        <span v-if="matchFormation" class="lf-formation lf-formation--match">{{ MATCH_FORMATION_NAMES[matchFormation] }}</span>
        <KnechtCelebration :celebration="field.celebration.value" class="lf-celebration" />
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KnechtCelebration from '@/components/frontend/biPoKnecht/KnechtCelebration.vue';
import KnechtPlayers from '@/components/frontend/biPoKnecht/KnechtPlayers.vue';
import KnechtRack from '@/components/frontend/biPoKnecht/KnechtRack.vue';
import { animationMode } from '@/components/frontend/biPoKnecht/knechtAnimations';
import { getCupOwners } from '@/components/frontend/biPoKnecht/knechtCupOwners';
import type { LiveGame } from '@/components/frontend/biPoKnecht/knechtLive';
import { useBiPoKnecht } from '@/components/frontend/biPoKnecht/useBiPoKnecht';
import { MATCH_FORMATION_NAMES } from '@/components/frontend/biPoKnecht/knechtFormations';
import { getLiveMatchFormation, getRackFormation } from './liveView';

const props = defineProps<{ game: LiveGame }>();
// Der neue Stand passt nicht zum angezeigten Spiel: Feld neu aufbauen
const emit = defineEmits<{ reset: [] }>();

const field = useBiPoKnecht(props.game.match, props.game.startTeamIndex, props.game.actions);
// Neue Wuerfe mit Animation wie auf den Handys am Tisch, aber ohne Ton (der kommt aus dem Livestream)
watch(() => props.game.actions, (actions) => { if (field.syncActions(actions, true)) emit('reset'); });

const owners = computed(() => getCupOwners(field.state.value));
// Name bleibt stehen, solange die Becher so stehen
const formations = computed(() => [0, 1].map(teamIndex => getRackFormation(field.state.value, teamIndex)));
const matchFormation = computed(() => getLiveMatchFormation(field.state.value));
const isTarget = (teamIndex: number) => field.state.value.status === 'playing' && field.state.value.activeTeamIndex !== teamIndex;

animationMode.value = 'player';

const wideQuery = window.matchMedia('(min-width: 700px)');
const wide = ref(wideQuery.matches);
const onWideChange = (event: MediaQueryListEvent) => { wide.value = event.matches; };
onMounted(() => wideQuery.addEventListener('change', onWideChange));
onBeforeUnmount(() => wideQuery.removeEventListener('change', onWideChange));
</script>

<style scoped>
/* Masse wie das Spielfeld in BiPoKnecht.vue: der Tisch, auf den geworfen wird, ist groesser */
.LiveField{
    position: relative;
    display: flex;
    flex-direction: column;
    height: clamp(380px, 50svh, 480px);
    border-radius: 16px;
    background: var(--bp-surface);
    box-shadow: 0 1px 2px rgba(16, 24, 40, .06);
    overflow: hidden;
}
.LiveField--wide{
    flex-direction: row;
    height: 340px;
}
/* Name der Formation in der Ecke neben den Bechern */
.lf-formation{
    position: absolute;
    right: 8px;
    bottom: 8px;
    z-index: 2;
    max-width: calc(100% - 16px);
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--bp-surface);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .18);
    color: var(--bp-text-strong);
    font-size: 12px;
    font-weight: 700;
    pointer-events: none;
}
/* Beide Tische zusammen: mittig zwischen den Racks */
.lf-formation--match{
    right: auto;
    bottom: auto;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
}
.lf-rack{
    position: relative;
    flex: 2 1 0;
    min-width: 0;
    min-height: 0;
    transition: flex-grow .35s cubic-bezier(.4, 0, .2, 1);
}
.lf-rack--target{ flex-grow: 3; }
.lf-rack + .lf-rack{ border-top: 2px solid var(--bp-surface); }
.lf-side{
    display: flex;
    flex: 2 1 0;
    flex-direction: column;
    min-width: 0;
    transition: flex-grow .35s cubic-bezier(.4, 0, .2, 1);
}
.lf-side--target{ flex-grow: 3; }
.lf-side + .lf-side{ border-left: 2px solid var(--bp-surface); }
/* Zuschauer muessen weiter scrollen koennen, auch waehrend einer Animation */
.lf-celebration{ pointer-events: none; }
</style>
