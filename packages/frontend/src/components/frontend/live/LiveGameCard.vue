<template>
    <!-- Laufendes Spiel als MatchElement, antippen oeffnet den Live-Ticker. Fuer Startseite und Karte.
         selectable: stattdessen auswaehlen (Spiel filmen) -->
    <div class="LiveGameCard" :class="{ 'LiveGameCard--paused': view.paused }">
        <!-- Pausiert: Pause-Symbol mittig ueber der Kachel -->
        <span v-if="view.paused" class="hl-pause" role="img" aria-label="Pausiert"><span></span><span></span></span>
        <MatchElement :match="match" live showChip>
            <template #meta>
                <span v-if="view.minute !== null" class="hl-minute">{{ view.minute }}'</span>
            </template>
            <template #bottom>
                <!-- Die Flaeche des Links bzw. Knopfs liegt ueber der ganzen Kachel -->
                <component :is="selectable ? 'button' : RouterLink" v-bind="selectable ? { type: 'button' } : { to: `/Live/${game.id}` }" class="hl-open" :aria-label="`${view.teamNames.join(' gegen ')} ${selectable ? 'auswählen' : 'live verfolgen'}`" @click="selectable && emit('select')">
                    <span class="hl-status">
                        <span v-if="game.stream" class="hl-stream"><i class="pi pi-video" aria-hidden="true"></i> Livestream</span>
                        <span>{{ view.phase }}</span>
                        <span v-if="view.standing">Noch {{ view.standing.join(' : ') }} Becher</span>
                        <span v-if="view.lastAction" class="hl-last">{{ view.lastAction }}</span>
                    </span>
                    <i class="pi pi-chevron-right" aria-hidden="true"></i>
                </component>
            </template>
        </MatchElement>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import MatchElement from '@/components/shared/MatchElement/MatchElement.vue';
import type { LiveGame } from '@/components/frontend/biPoKnecht/knechtLive';
import { getLiveView } from './liveView';

const props = defineProps<{ game: LiveGame; selectable?: boolean }>();
const emit = defineEmits<{ select: [] }>();
const view = computed(() => getLiveView(props.game));
// Das Spiel ist noch nicht gespeichert: mit der id des Live-Spiels findet die Karte seinen Ort
const match = computed<Match>(() => ({ ...view.value.match, _id: props.game.id }));
</script>

<style scoped>
.LiveGameCard{
    position: relative;
    min-width: 0;
}
.LiveGameCard :deep(.Match){ margin-bottom: 0; }
/* Ort bleibt einzeln antippbar */
.LiveGameCard :deep(.mt-place){
    position: relative;
    z-index: 2;
}
.hl-minute{
    font-size: clamp(12px, 3.1vw, 13px);
    font-weight: 700;
    color: var(--p-text-muted-color);
}
.hl-open{
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 2px 0 0;
    border: none;
    background: none;
    color: var(--bp-text-muted);
    font: inherit;
    font-size: 12px;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
}
.hl-open::after{
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    border-radius: 12px;
}
.hl-open:focus-visible{ outline: none; }
.hl-open:focus-visible::after{ outline: 2px solid var(--main-color); }
.hl-open .pi{ font-size: 12px; }
.hl-status{
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 2px 10px;
    min-width: 0;
}
/* Kamera laeuft: zu sehen auf der Live-Seite */
.hl-stream{
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 800;
    color: #C9343A;
}
.hl-last{ color: var(--bp-text); }
/* Pausiert: Inhalt gedaempft, rundes Pause-Symbol in der Mitte (Farben der Seite) */
.LiveGameCard--paused :deep(.MatchElementTeam),
.LiveGameCard--paused .hl-open{ opacity: .45; }
.hl-pause{
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: var(--main-color);
    box-shadow: 0 4px 14px rgba(0, 0, 0, .18);
    transform: translate(-50%, -50%);
    pointer-events: none;
}
.hl-pause span{
    width: 5px;
    height: 18px;
    border-radius: 2px;
    background: white;
}
</style>
