<template>
    <!-- Einstieg in die Karte unter "Zuletzt gespielt" -->
    <router-link to="/Karte" class="HomePlacesCard">
        <div v-if="loading" class="bp-skeleton hp-skeleton"></div>
        <PlaceMapPreview v-else :places="places" />
        <div class="hp-bar">
            <div class="hp-text">
                <div class="hp-title">BiPo Karte</div>
                <div class="hp-subtitle"><span v-if="livePlaces.length" class="hp-dot"></span>{{ subtitle }}</div>
            </div>
            <span class="hp-button"><i class="pi pi-map"></i> Karte</span>
        </div>
    </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { combineResults } from '@/components/frontend/results/resultsUtil';
import { useLiveGames } from '@/components/frontend/live/useLiveGames';
import { getEveningDate } from '@/components/shared/GameTimeline/gameTimeline';
import PlaceMapPreview from './PlaceMapPreview.vue';
import { buildPlaces, formatGameCount, getPlaceLabel } from './places';
import { useTournamentEntries } from './tournamentPlaces';

const props = defineProps<{ openGames: Match[]; leagueGames: Match[]; loading: boolean }>();

const { games: liveGames } = useLiveGames();
const tournamentEntries = useTournamentEntries();
const places = computed(() => buildPlaces([...combineResults(props.openGames, props.leagueGames), ...tournamentEntries.value], liveGames.value));

const livePlaces = computed(() => places.value.filter(place => place.live.length));

// Live schlaegt heute, heute schlaegt gesamt
const subtitle = computed(() => {
    if (livePlaces.value.length) return `Gerade live: ${livePlaces.value.map(getPlaceLabel).join(', ')}`;

    const today = getEveningDate(Date.now()).getTime();
    const todayPlaces = places.value
        .map(place => ({ place, count: place.games.filter(entry => entry.time && getEveningDate(entry.time).getTime() === today).length }))
        .filter(entry => entry.count)
        .sort((a, b) => b.count - a.count);
    if (todayPlaces.length) return `Heute ${formatGameCount(todayPlaces[0].count)} · ${getPlaceLabel(todayPlaces[0].place)}`;

    const played = places.value.filter(place => place.games.length);
    if (!played.length) return 'Trag ein Spiel ein und bring den ersten Ort auf die Karte';
    const total = played.reduce((sum, place) => sum + place.games.length, 0);
    return `${formatGameCount(total)} an ${played.length} ${played.length === 1 ? 'Ort' : 'Orten'}`;
});
</script>

<style scoped>
.HomePlacesCard{
    --preview-height: 150px;
    display: block;
    overflow: hidden;
    border: 1px solid var(--bp-border);
    border-radius: 16px;
    background: var(--bp-surface);
    box-shadow: 0 1px 4px rgba(0, 0, 0, .04);
    color: inherit;
    text-decoration: none;
}
.hp-skeleton{
    height: var(--preview-height);
    border-radius: 0;
}
.hp-bar{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
}
.hp-text{
    flex: 1;
    min-width: 0;
}
.hp-title{
    font-size: 16px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
.hp-subtitle{
    font-size: 13px;
    color: var(--bp-text-muted);
}
.hp-dot{
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 6px;
    border-radius: 50%;
    background: #E5484D;
}
.hp-button{
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 16px;
    border-radius: 999px;
    background: var(--bp-inverse-bg);
    color: var(--bp-inverse-text);
    font-size: 14px;
    font-weight: 700;
}
@media (width > 900px){
    .HomePlacesCard{ --preview-height: 240px; }
}
</style>
