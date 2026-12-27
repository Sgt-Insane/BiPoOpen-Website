<template>
    <div class="PlacesPage">
        <PlaceMap ref="mapRef" class="pk-map" :places="places" :selectedId="selectedId" :padding="padding" @select="select"/>

        <div ref="headerRef" class="pk-header">
            <PageHeader title="BiPo Karte">
            </PageHeader>
        </div>

        <div ref="panelRef" class="pk-panel" :class="{ 'pk-panel--list': !selected }">
            <div class="pk-tools">
                <a class="pk-credit" href="https://www.esri.com" target="_blank" rel="noopener">{{ MAP_CREDIT }}</a>
                <button type="button" class="pk-round" aria-label="Mein Standort" :disabled="locating" @click="locate">
                    <i class="pi" :class="locating ? 'pi-spin pi-spinner' : 'pi-compass'"></i>
                </button>
            </div>

            <!-- Kopf: antippen oder wischen klappt das Panel ein und aus -->
            <div class="pk-panel-head" @pointerdown="onSwipeStart" @pointerup="onSwipeEnd">
                <button type="button" class="pk-handle" :aria-label="collapsed ? 'Ausklappen' : 'Einklappen'" :aria-expanded="!collapsed" @click="collapsed = !collapsed"><span></span></button>
                <div v-if="selected" class="pk-place-head">
                    <span class="pk-pin"><i class="pi pi-map-marker"></i></span>
                    <div class="pk-place-text">
                        <h2>{{ getPlaceLabel(selected) }}</h2>
                        <div v-if="selected.address" class="pk-muted">{{ selected.address }}</div>
                    </div>
                    <button type="button" class="pk-close" aria-label="Schließen" @click="select(null)"><i class="pi pi-times"></i></button>
                </div>
                <div v-else class="pk-list-head">
                    <h2>Top-Orte</h2>
                    <span v-if="playedPlaces.length" class="pk-muted">{{ formatGameCount(totalGames) }} · {{ playedPlaces.length }} {{ playedPlaces.length === 1 ? 'Ort' : 'Orte' }}</span>
                </div>
            </div>

            <div v-show="!collapsed" ref="contentRef" class="pk-content">
                <PlaceDetails v-if="selected" :key="selected.id" :place="selected"/>
                <template v-else>
                    <button v-for="(place, index) in listedPlaces" :key="place.id" type="button" class="pk-row" @click="select(place.id)">
                        <span class="pk-rank">{{ place.games.length ? index + 1 - liveOnlyCount : '' }}</span>
                        <span class="pk-name"><span v-if="place.live.length" class="pk-live-dot" role="img" aria-label="Gerade live"></span>{{ getPlaceLabel(place) }}</span>
                        <span class="pk-bar"><span :style="{ width: `${place.games.length / maxGames * 100}%` }"></span></span>
                        <span class="pk-count">{{ place.games.length.toLocaleString('de-DE') }}</span>
                    </button>
                    <div v-if="loading" aria-busy="true"><div v-for="i in 3" :key="i" class="bp-skeleton pk-skeleton"></div></div>
                    <div v-else-if="!listedPlaces.length" class="pk-empty">
                        {{ failed ? 'Die Spiele konnten nicht geladen werden.' : 'Noch kein Spiel mit Standort. Beim nächsten Eintragen wird der Ort automatisch ermittelt.' }}
                    </div>
                </template>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// Karte aller Spielorte im Vollbild. Panel unten (Desktop: links) zeigt Top-Orte oder den gewaehlten Ort.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import PageHeader from '@/components/shared/PageHeader.vue';
import { combineResults } from '@/components/frontend/results/resultsUtil';
import { getAllOpenGames } from '@/components/frontend/openGames/OpenGamesUtilFunctions';
import { getAllLeagueGames } from '@/components/frontend/league/LeagueUtilFunctions';
import { useLiveGames } from '@/components/frontend/live/useLiveGames';
import { onGameSaved } from '@/components/shared/GameEntry/useAddGame';
import { getCachedGameData } from '@/util/gameDataCache';
import PlaceMap from './PlaceMap.vue';
import PlaceDetails from './PlaceDetails.vue';
import { buildPlaces, formatGameCount, getPlaceLabel } from './places';
import { useTournamentEntries } from './tournamentPlaces';
import { getCurrentPosition } from './currentPosition';
import { MAP_CREDIT } from './mapView';

const route = useRoute();
const router = useRouter();
const toast = useToast();


// ─── Spiele ───
const cached = getCachedGameData();
const openGames = shallowRef<Match[]>(cached?.openGames ?? []);
const leagueGames = shallowRef<Match[]>(cached?.leagueGames ?? []);
const loading = ref(!cached);
const failed = ref(false);

const loadGames = async () => {
    const [openResult, leagueResult] = await Promise.allSettled([getAllOpenGames(), getAllLeagueGames()]);
    if (openResult.status === 'fulfilled') openGames.value = openResult.value;
    if (leagueResult.status === 'fulfilled') leagueGames.value = leagueResult.value;
    failed.value = openResult.status === 'rejected' && leagueResult.status === 'rejected';
    loading.value = false;
};
loadGames();
onGameSaved(loadGames);

const { games: liveGames } = useLiveGames();

const tournamentEntries = useTournamentEntries();
const entries = computed(() => [...combineResults(openGames.value, leagueGames.value), ...tournamentEntries.value]);
// Bis die Spiele da sind leer, damit sich die Karte gleich richtig ausrichtet
const places = computed(() => loading.value ? [] : buildPlaces(entries.value, liveGames.value));

// ─── Liste ───
const playedPlaces = computed(() => places.value.filter(place => place.games.length));
const totalGames = computed(() => playedPlaces.value.reduce((sum, place) => sum + place.games.length, 0));
const maxGames = computed(() => Math.max(1, ...playedPlaces.value.map(place => place.games.length)));
// Erstes Spiel an einem neuen Ort laeuft noch: steht oben, zaehlt aber nicht als Platz
const liveOnly = computed(() => places.value.filter(place => place.live.length && !place.games.length));
const liveOnlyCount = computed(() => liveOnly.value.length);
// Feste Orte ohne Spiele stehen am Ende
const listedPlaces = computed(() => [...liveOnly.value, ...playedPlaces.value, ...places.value.filter(place => !place.games.length && !place.live.length)]);

// ─── Auswahl ───
// Aus dem Link: ?ort=<Name> (Profil) oder ?spiel=<id> (Ort oben im Spiel)
const chosenId = ref<string | null>();
const linkedId = computed(() => {
    const { ort, spiel } = route.query;
    return places.value.find(place => place.id === ort || place.games.some(entry => entry.match._id === spiel) || place.live.some(game => game.id === spiel))?.id ?? null;
});
const selectedId = computed(() => chosenId.value === undefined ? linkedId.value : chosenId.value);
const selected = computed(() => places.value.find(place => place.id === selectedId.value) ?? null);

const contentRef = ref<HTMLElement>();
const select = (id: string | null) => {
    if (id === selectedId.value) return;
    chosenId.value = id;
    if (id) collapsed.value = false;
    if (contentRef.value) contentRef.value.scrollTop = 0;
};

// ─── Panel ───
const collapsed = ref(false);
const SWIPE_PX = 30;
let swipeStart: number | null = null;
const onSwipeStart = (event: PointerEvent) => { swipeStart = event.clientY; };
const onSwipeEnd = (event: PointerEvent) => {
    const distance = swipeStart === null ? 0 : event.clientY - swipeStart;
    swipeStart = null;
    if (Math.abs(distance) > SWIPE_PX) collapsed.value = distance > 0;
};

// Verdeckter Rand der Karte: unten das Panel, auf dem Desktop links
const headerRef = ref<HTMLElement>();
const panelRef = ref<HTMLElement>();
const padding = ref({ top: 70, bottom: 0, left: 0, right: 0 });
const updatePadding = () => {
    const isDesktop = window.matchMedia('(width > 900px)').matches;
    padding.value = {
        top: headerRef.value?.offsetHeight ?? 70,
        bottom: isDesktop ? 0 : panelRef.value?.offsetHeight ?? 0,
        left: isDesktop ? (panelRef.value?.offsetWidth ?? 0) + 20 : 0,
        right: 0,
    };
};
let observer: ResizeObserver | undefined;
onMounted(() => {
    updatePadding();
    observer = new ResizeObserver(updatePadding);
    observer.observe(panelRef.value!);
});
onBeforeUnmount(() => observer?.disconnect());

// ─── Eigener Standort ───
const mapRef = ref<InstanceType<typeof PlaceMap>>();
const locating = ref(false);
const locate = async () => {
    locating.value = true;
    try {
        mapRef.value?.showPosition(await getCurrentPosition());
    } catch (error) {
        toast.add({ severity: 'warn', summary: error === 'denied' ? 'Standort ist im Browser nicht erlaubt' : 'Standort nicht gefunden', life: 3500 });
    } finally {
        locating.value = false;
    }
};
</script>

<style scoped>
.PlacesPage{
    position: fixed;
    inset: var(--app-header-height) 0 0;
    z-index: 5;
    overflow: hidden;
    color: var(--bp-text-strong);
}
.pk-map{
    position: absolute;
    inset: 0;
}
/* Kopf wie auf den anderen Seiten, ueber die ganze Breite */
.pk-header{
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1;
    padding: 16px 16px 10px;
    background: var(--page-gray);
}
.pk-header .PageHeader{
    margin: 0;
}
.pk-round{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border: none;
    border-radius: 50%;
    background: var(--bp-surface);
    box-shadow: 0 2px 10px rgba(0, 0, 0, .25);
    color: var(--bp-text-strong);
    cursor: pointer;
}

/* ─── Panel ─── */
.pk-panel{
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    max-height: 58%;
    border-radius: 20px 20px 0 0;
    background: var(--bp-surface);
    box-shadow: 0 -4px 20px rgba(0, 0, 0, .25);
}
.pk-tools{
    position: absolute;
    bottom: 100%;
    left: 0;
    right: 0;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    padding: 10px;
    pointer-events: none;
}
.pk-tools > *{
    pointer-events: auto;
}
.pk-credit{
    padding: 1px 6px;
    border-radius: 6px;
    background: rgba(0, 0, 0, .45);
    color: white;
    font-size: 10px;
    text-decoration: none;
}
.pk-panel-head{
    flex-shrink: 0;
    padding: 0 14px 10px;
    touch-action: none;
}
.pk-handle{
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 22px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
}
.pk-handle span{
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--bp-border-strong);
}
.pk-panel h2{
    margin: 0;
    font-size: 18px;
    font-weight: 800;
    overflow-wrap: anywhere;
}
.pk-muted{
    font-size: 13px;
    color: var(--bp-text-muted);
}
.pk-list-head{
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
}
.pk-place-head{
    display: flex;
    align-items: center;
    gap: 12px;
}
.pk-place-text{
    flex: 1;
    min-width: 0;
}
.pk-pin{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--bp-primary-weak);
    color: var(--main-color);
    font-size: 18px;
}
.pk-close{
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    background: var(--bp-fill);
    color: var(--bp-text-strong);
    cursor: pointer;
}
.pk-content{
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 14px 14px;
}

/* ─── Top-Orte ─── */
.pk-row{
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 40px;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
}
.pk-rank{
    width: 16px;
    color: var(--bp-text-muted);
}
.pk-name{
    flex: 1;
    min-width: 0;
    font-weight: 700;
    overflow-wrap: anywhere;
}
.pk-live-dot{
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    border-radius: 50%;
    background: #E5484D;
}
.pk-bar{
    width: 30%;
    height: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: var(--bp-fill);
}
.pk-bar span{
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--main-color);
}
.pk-count{
    min-width: 34px;
    text-align: right;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
}
.pk-skeleton{
    height: 26px;
    margin-bottom: 10px;
    border-radius: 8px;
}
.pk-empty{
    padding: 14px 0;
    font-size: 14px;
    color: var(--bp-text-muted);
}

@media (width <= 900px){
    /* Uebersicht: mehr Platz fuer die Karte, die Liste scrollt */
    .pk-panel--list{
        max-height: 36%;
    }
    .PlacesPage{
        inset: var(--app-header-height) 0 calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom));
    }
}
/* DESKTOP: Panel als Karte links unter dem Kopf */
@media (width > 900px){
    .pk-panel{
        top: 80px;
        right: auto;
        bottom: auto;
        left: 16px;
        width: 388px;
        max-height: calc(100% - 140px);
        border-radius: 20px;
    }
    .pk-tools{
        position: fixed;
        right: 0;
        bottom: 0;
        left: auto;
    }
    .pk-handle{
        height: 14px;
        visibility: hidden;
    }
}
</style>
