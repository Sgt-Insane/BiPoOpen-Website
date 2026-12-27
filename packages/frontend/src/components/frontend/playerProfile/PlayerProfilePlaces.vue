<template>
    <!-- Lieblingsorte des Spielers: Karte mit seinen Orten und Bilanz je Ort -->
    <section v-if="playerPlaces.length" class="pp-section">
        <div class="pp-section-head">
            <h2 class="pp-section-title">Lieblingsorte</h2>
            <span class="pp-section-aside">{{ playerPlaces.length === 1 ? '1 Ort' : `${playerPlaces.length} Orte` }}</span>
        </div>

        <div class="pp-card pl-card">
            <router-link to="/Karte" class="pl-map" aria-label="Karte öffnen"><PlaceMapPreview :places="ownPlaces"/></router-link>
            <div>
                <router-link
                    v-for="(entry, index) in playerPlaces.slice(0, MAX_PLACES)"
                    :key="entry.place.id"
                    :to="{ path: '/Karte', query: { ort: entry.place.id } }"
                    class="pl-row"
                >
                    <span class="pl-rank">{{ index + 1 }}</span>
                    <span class="pl-main">
                        <span class="pl-name">{{ getPlaceLabel(entry.place) }}</span>
                        <span class="pl-meta">{{ formatGameCount(entry.games) }} · {{ Math.round(entry.winrate * 100) }} % gewonnen</span>
                        <span v-if="entry.isBest" class="pl-best">👑 Bester Spieler hier</span>
                    </span>
                    <span class="pl-score"><span class="pp-win">{{ entry.wins }}</span> : <span class="pp-loss">{{ entry.games - entry.wins }}</span></span>
                </router-link>
            </div>
            <router-link to="/Karte" class="bp-more-button">Karte öffnen <i class="pi pi-chevron-right"></i></router-link>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue';
import PlaceMapPreview from '@/components/frontend/places/PlaceMapPreview.vue';
import { buildPlaces, formatGameCount, getPlaceLabel } from '@/components/frontend/places/places';
import { getTournamentEntries } from '@/components/frontend/places/tournamentPlaces';
import { getPlayerPlaces } from '@/components/frontend/places/placeStats';
import { combineResults } from '@/components/frontend/results/resultsUtil';
import { onGameSaved } from '@/components/shared/GameEntry/useAddGame';
import { getCachedGameData, getGameData } from '@/util/gameDataCache';

const props = defineProps<{ playerName: string }>();

const MAX_PLACES = 3;

// Das Profil hat die Spiele schon geladen, sie kommen aus dem gemeinsamen Cache
const gameData = shallowRef(getCachedGameData());
const load = () => getGameData().then(data => { gameData.value = data; }).catch(() => { /* Abschnitt fehlt dann */ });
onMounted(load);
onGameSaved(load);

const playerPlaces = computed(() => gameData.value
    ? getPlayerPlaces(buildPlaces([...combineResults(gameData.value.openGames, gameData.value.leagueGames), ...getTournamentEntries(gameData.value.tournaments)]), props.playerName)
    : []);

// Waerme nach den eigenen Spielen, nicht nach allen am Ort
const ownPlaces = computed(() => playerPlaces.value.map(({ place, games }) => ({ ...place, games: place.games.slice(0, games) })));
</script>

<style scoped>
.pl-card{
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
}
.pl-map{
    --preview-height: 150px;
    display: block;
    overflow: hidden;
    border-radius: 12px;
}
/* Zeilen wie bei Partner & Gegner */
.pl-row{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 2px;
    color: var(--bp-text-strong);
    text-decoration: none;
}
.pl-row + .pl-row{
    border-top: 1px solid var(--bp-border);
}
.pl-rank{
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--bp-fill);
    font-size: 13px;
    font-weight: 800;
}
.pl-main{
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
}
.pl-name{
    font-size: 14px;
    font-weight: 700;
    overflow-wrap: anywhere;
}
.pl-meta{
    margin-top: 1px;
    font-size: 12px;
    color: var(--bp-text-muted);
}
.pl-best{
    margin-top: 1px;
    font-size: 12px;
    font-weight: 700;
    color: var(--bp-gold);
}
.pl-score{
    flex-shrink: 0;
    font-size: 14px;
    font-weight: 800;
    color: var(--bp-text-faint);
    font-variant-numeric: tabular-nums;
}
@media (width > 900px){
    .pl-map{ --preview-height: 260px; }
}
</style>
