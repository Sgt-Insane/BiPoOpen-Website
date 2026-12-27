<template>
    <div class="LiveGame">
        <PageHeader :title="title">
            <template v-if="info" #actions><span class="lg-info">{{ info }}</span></template>
        </PageHeader>
        <div class="lg-content">
            <div v-if="!view" class="lg-card lg-empty">
                <template v-if="notFound">Dieses Live-Spiel gibt es nicht (mehr).</template>
                <template v-else><i class="pi pi-spin pi-spinner"></i> Lade …</template>
            </div>
            <!-- Vor dem Anwurf und nach dem Ende: Teams und Ergebnis. Dazwischen stehen sie am Spielfeld -->
            <MatchElement v-else-if="!showField" :match="summary!" :live="!view.isOver && game?.status !== 'done'" showChip class="lg-match" />

            <LiveField v-if="game && showField" :key="fieldKey" :game="game" @reset="fieldResets++" />

            <LiveStreamPlayer v-if="game" :game="game"/>

            <!-- Dieses Handy als Kamera: Aufnahme und Livestream zu genau diesem Spiel -->
            <router-link v-if="canFilm" :to="{ name: 'Aufnahme', query: { spiel: id } }" class="lg-film">
                <i class="pi pi-video"></i> Dieses Spiel filmen<DevBadge feature="aufnahme" />
                <i class="pi pi-chevron-right lg-film-arrow"></i>
            </router-link>

            <div v-if="view && view.match.turns?.length" class="lg-card">
                <MatchTimeline :match="view.match" :live="!finished" />
            </div>
            <div v-else-if="view" class="lg-card lg-empty">Noch kein Wurf – der Spielverlauf erscheint hier live.</div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import DevBadge from '@/components/shared/DevBadge.vue';
import PageHeader from '@/components/shared/PageHeader.vue';
import { useGrayPage } from '@/components/shared/useGrayPage';
import MatchElement from '@/components/shared/MatchElement/MatchElement.vue';
import MatchTimeline from '@/components/shared/MatchElement/MatchTimeline.vue';
import { isFeatureOn } from '@/util/featureFlags';
import { getLiveGame, waitForLiveGame, type LiveGame } from '@/components/frontend/biPoKnecht/knechtLive';
import LiveField from './LiveField.vue';
import LiveStreamPlayer from '../stream/LiveStreamPlayer.vue';
import { getLiveView } from './liveView';

const POLL_MS = 2000;

const route = useRoute();
useGrayPage();
const id = String(route.params.LiveId ?? '');

const game = shallowRef<LiveGame | null>(null);
const notFound = ref(false);
const now = ref(Date.now());
const view = computed(() => game.value ? getLiveView(game.value, now.value) : null);
const finished = computed(() => game.value?.status !== 'live' || view.value?.isOver);
const canFilm = computed(() => isFeatureOn('aufnahme') && !!game.value && !finished.value);

// Spielfeld ab dem Anwurf bis zum Ende. Anderer Anwurf (Revanche) oder andere Becherfarben: neu aufbauen
const showField = computed(() => !!game.value && !finished.value && game.value.startTeamIndex !== null);
// Ohne Wuerfe: der Spielverlauf steht schon darunter
const summary = computed<Match | null>(() => view.value && { ...view.value.match, _id: id, turns: undefined });

const title = computed(() => {
    if (!game.value || !finished.value) return view.value?.paused ? 'Pausiert' : 'Live';
    return game.value.status === 'aborted' ? 'Abgebrochen' : 'Beendet';
});
const info = computed(() => {
    const by = view.value?.paused && game.value?.pausedBy ? `von ${game.value.pausedBy}` : null;
    const minute = view.value?.minute ?? null;
    return [by, minute === null ? null : `${minute}'`].filter(Boolean).join(' · ');
});

const fieldResets = ref(0);
const fieldKey = computed(() => [game.value?.startedAt, game.value?.startTeamIndex, game.value?.match.cupColors, fieldResets.value].join('|'));

// Neue Wuerfe per Long-Polling (sofort nach jeder Aenderung). Kennt das Backend das noch nicht, wie bisher alle POLL_MS.
// Der Timer laeuft weiter fuer die Spielzeit und als Rueckfall.
let timer: ReturnType<typeof setInterval> | null = null;
let longPolling = true;
let watching = false;
let alive = true;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const watchGame = async () => {
    if (watching) return;
    watching = true;
    while (alive && longPolling && game.value?.status === 'live') {
        if (document.visibilityState !== 'visible') { await sleep(POLL_MS); continue; }
        const result = await waitForLiveGame(id, game.value.version, 7000);
        if (!alive) break;
        if (result === 'unsupported') longPolling = false;
        else if (!result) await sleep(POLL_MS);
        else if ('game' in result) game.value = result.game;
    }
    watching = false;
};

const load = async () => {
    now.value = Date.now();
    // Beendet: nicht weiter abfragen
    if (game.value && game.value.status !== 'live') {
        if (timer) clearInterval(timer);
        timer = null;
        return;
    }
    if (game.value && longPolling) return watchGame();
    if (document.visibilityState !== 'visible' && game.value) return;
    const loaded = await getLiveGame(id);
    if (loaded) game.value = loaded;
    else if (!game.value) notFound.value = true;
    if (game.value && longPolling) watchGame();
};

onMounted(() => {
    load();
    timer = setInterval(load, POLL_MS);
});
onBeforeUnmount(() => {
    alive = false;
    if (timer) clearInterval(timer);
});
</script>

<style scoped>
.LiveGame{
    max-width: 760px;
    margin: 0 auto;
    padding: 8px 0 32px;
}
.lg-content{
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.lg-info{
    font-size: 14px;
    font-weight: 600;
    color: var(--bp-text-muted);
    white-space: nowrap;
}
.lg-match{ margin-bottom: 0; }
/* Der Spielverlauf steht direkt darunter */
.lg-match :deep(.mt-footer){ display: none; }
.lg-card{
    padding: 14px;
    border-radius: 16px;
    background: var(--bp-surface);
    box-shadow: 0 1px 2px rgba(16, 24, 40, .06);
}
.lg-film{
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 12px 16px;
    border-radius: 16px;
    background: var(--bp-surface);
    box-shadow: 0 1px 2px rgba(16, 24, 40, .06);
    color: var(--bp-text-strong);
    font-weight: 700;
    text-decoration: none;
}
.lg-film-arrow{
    margin-left: auto;
    color: var(--bp-text-muted);
}
.lg-empty{
    font-size: 14px;
    color: var(--bp-text-muted);
    text-align: center;
}
</style>
