<template>
    <div class="MatchElementTeam"
        :class="{
            'mt-team-win': isWinner,
            'mt-team-loose': isLoser,
            'mt-team--compact': compact,
            'mt-team-live': live
        }"
        :style="knechtColor ? { '--mt-win-color': knechtColor } : undefined"
    >
        <!-- Team Header -->
        <div class="mt-team">
            <div class="mt-team-avatars">

                <!-- Team-Logo immer eckig -->
                <Avatar
                    v-if="teamLogo && team"
                    :name="teamName"
                    :avatarImage="teamLogo"
                    shape="square"
                    :grayscale="isLoser"
                    class="mt-logo"
                />

                <!-- Ohne Team-Logo: Spielerbilder immer rund -->
                <template v-else-if="team">
                    <Avatar
                        v-for="(player, index) in team.players"
                        :key="`${player.name}-${index}`"
                        :name="player.name"
                        shape="circle"
                        size="normal"
                        :grayscale="isLoser"
                        class="mt-avatar border-[2px] border-(--bp-surface) box-content"
                    />
                </template>
            </div>
            <div class="mt-team-main">
                <!-- Name und Score auf einer Hoehe, Elo darunter -->
                <div class="mt-team-line">
                    <div
                        v-fit-text="fitTextGroup"
                        class="mt-team-name"
                        :class="{ 'cursor-pointer': team && team.players.length === 1 }"
                        v-hint="teamName"
                        @click="team && team.players.length === 1 && openPlayerProfile?.(team.players[0].name)"
                    >
                        {{ teamName }}
                    </div>
                    <div class="mt-team-score">{{ formatPlayerScore(teamScore) }}</div>
                </div>
                <!-- Elo nach dem Spiel, im Doppel jeweils der Durchschnitt. Die Veraenderung erst aufgeklappt und nur
                     je Spieler: im 1 gegen 1 hier, im Doppel bei den einzelnen Spielern (nie fuer den Team-Durchschnitt).
                     Im 1 gegen 1 aufgeklappt auch ohne showElo, es gibt dort keine eigenen Spielerzeilen. -->
                <div v-if="elo && (showElo || singlesExpanded)" class="mt-team-elo">
                    <i class="pi pi-chart-line mt-elo-icon" aria-hidden="true"></i>
                    <GlossaryWord :term="elo.players > 1 ? 'eloAverage' : 'elo'">{{ elo.players > 1 ? 'Ø ' : '' }}{{ elo.rating.toLocaleString('de-DE') }} Elo</GlossaryWord>
                    <span v-if="singlesExpanded" class="mt-team-elo-delta" :class="getDeltaClass(elo.delta)">{{ formatEloDelta(elo.delta) }}</span>
                </div>
            </div>
        </div>

        <!-- Team Players when expanded -->
        <div v-if="team && playersVisible && team.players.length > 1" class="mt-team-players">
            <div class="mt-team-player cursor-pointer" v-for="({ player, elo: playerElo }, index) in playerEntries" :key="`${player.name}-${index}`" @click.stop="openPlayerProfile?.(player.name)">
                <Avatar
                    :name="player.name"
                    shape="circle"
                    size="normal"
                    class="mt-player-avatar shrink-0"
                    :grayscale="isLoser"
                />
                <!-- Elo direkt hinter dem Namen, bricht mit dem Namen um statt ihn abzuschneiden -->
                <div class="mt-team-player-name">
                    {{ player.name }}
                    <span v-if="playerElo" class="mt-team-player-elo">
                        <i class="pi pi-chart-line mt-elo-icon" aria-hidden="true"></i>
                        {{ playerElo.rating.toLocaleString('de-DE') }} Elo
                        <span class="mt-team-elo-delta" :class="getDeltaClass(playerElo.delta)">{{ formatEloDelta(playerElo.delta) }}</span>
                    </span>
                </div>
                <div class="mt-team-player-score">{{ formatPlayerScore(player.score) }}</div>
            </div>
        </div>

    </div>
</template>

<script setup lang="ts">
import { PropType, computed, inject } from 'vue';
import { getMatchScore } from "@/util/tournamentMatchFunctions";
import Avatar from '@/components/shared/Avatar.vue';
import GlossaryWord from '@/components/shared/GlossaryWord.vue';
import { getTeamColor } from '@/components/frontend/biPoKnecht/KnechtUtilFunctions';
import { vFitText, type FitTextGroup } from '@/components/shared/fitText';
import { getEloPlayerKey, type EloMatchSide } from '@/components/frontend/worldRanking/eloRating';

const props = defineProps({
    match: {type: Object as PropType<Match>, required: true },
    playersVisible: {type: Boolean, required: true },
    isTeam2: {type: Boolean, required: true },
    placeholder: {type: String, default: undefined},
    // Elo dieser Seite nach dem Spiel: in der Teamzeile nur mit showElo, aufgeklappt je Spieler
    elo: {type: Object as PropType<EloMatchSide>, default: undefined},
    showElo: {type: Boolean, default: false},
    // Kompakte Variante: kleinere Logos, Schrift und Ergebnis-Box
    compact: {type: Boolean, default: false},
    // Beide Teamnamen eines Spiels gleich gross (v-fit-text)
    fitTextGroup: {type: Object as PropType<FitTextGroup>, default: undefined},
    // Laufendes Spiel: kein Sieger und kein (ausgegrauter) Verlierer
    live: {type: Boolean, default: false},
});

const team = computed(() => props.isTeam2 ? props.match.team2 : props.match.team1);
// Mit dem BiPo Knecht gezaehlte Spiele haben Becherfarben je Team (rot/blau, ggf. getauscht)
const knechtColor = computed(() => props.live || props.match.turns?.length ? getTeamColor(props.match, props.isTeam2 ? 1 : 0) : null);

const formatEloDelta = (delta: number) => {
    if (delta > 0) return `+${delta}`;
    if (delta < 0) return `−${Math.abs(delta)}`;
    return '±0';
};
const getDeltaClass = (delta: number) => ({ 'is-up': delta > 0, 'is-down': delta < 0 });

// Aufgeklappt im 1 gegen 1: die Team-Elo ist die Elo des Spielers
const singlesExpanded = computed(() => props.playersVisible && team.value?.players.length === 1);
// Elo je Spieler fuer die aufgeklappten Zeilen (nicht gewertete Spiele haben keine)
const playerEntries = computed(() => (team.value?.players ?? []).map(player => ({
    player,
    elo: props.elo?.playerChanges.find(change => change.key === getEloPlayerKey(player.name)),
})));

let teamName = computed(() => {
    if(team.value){
        if(team.value.name){
            return team.value.name;
        }else{
            return team.value.players.map(p => p.name.trim()).filter(name => name.length > 0).join(' & ');
        }
    }

    return props.placeholder || "TBD";
});

let teamScore = computed<number | undefined>(() => {
    return getMatchScore(props.match, !props.isTeam2);
});

let opponentTeamScore = computed<number | undefined>(() => {
    return getMatchScore(props.match, props.isTeam2);
});

const isWinner = computed(() => !props.live && teamScore.value != undefined && opponentTeamScore.value != undefined && teamScore.value > opponentTeamScore.value);
const isLoser = computed(() => !props.live && teamScore.value != undefined && opponentTeamScore.value != undefined && teamScore.value < opponentTeamScore.value);

let teamLogo = computed(() => {
    if(team.value && team.value.logo)
        return team.value.logo;
    return undefined;
});

// 6.5 -> "6,5"
const formatPlayerScore = (score: number | undefined) => score == undefined ? '–' : score.toLocaleString('de-DE');

const openPlayerProfile = inject<(name: string) => void>('openPlayerProfile');
</script>

<style scoped>
/* Groessen wachsen stufenlos mit der Bildschirmbreite (schmales Handy ~320px bis breites ~440px), darueber fest */
.MatchElementTeam{
    --mt-font: clamp(13.5px, 3.9vw, 17px);
    --mt-avatar: clamp(26px, 8.6vw, 38px);
    --mt-player-avatar: clamp(22px, 6.4vw, 28px);
    --mt-elo-font: clamp(10.5px, 2.75vw, 12px);
    --mt-score-font: clamp(15px, 4.2vw, 18px);
    --mt-score-height: clamp(26px, 7.4vw, 31px);
    --mt-gap: clamp(8px, 2.8vw, 12px);

    display: flex;
    flex-direction: column;
    color: var(--bp-text);
}
.MatchElementTeam.mt-team--compact{
    --mt-font: 14px;
    --mt-avatar: 24px;
    --mt-player-avatar: 20px;
    --mt-elo-font: 10.5px;
    --mt-score-font: 13px;
    --mt-score-height: 22px;
    --mt-gap: 8px;
}
.mt-team{
    display: flex;
    align-items: center;
    gap: var(--mt-gap);
    min-height: calc(var(--mt-avatar) + 4px);
    font-size: var(--mt-font);
}
.mt-team-avatars{
    display: flex;
    align-items: center;
    flex-shrink: 0;
}
.mt-team-avatars > * + *{
    margin-left: calc(var(--mt-avatar) * -0.36);
}
.mt-logo,
.mt-avatar{
    width: var(--mt-avatar) !important;
    height: var(--mt-avatar) !important;
    min-width: var(--mt-avatar) !important;
    font-size: calc(var(--mt-avatar) * 0.39) !important;
}
.mt-player-avatar{
    width: var(--mt-player-avatar) !important;
    height: var(--mt-player-avatar) !important;
    min-width: var(--mt-player-avatar) !important;
    font-size: calc(var(--mt-player-avatar) * 0.4) !important;
}
.mt-team-main{
    flex: 1;
    min-width: 0;
}
.mt-team-line{
    display: flex;
    align-items: center;
    gap: calc(var(--mt-gap) + 6px);
}
/* Immer eine Zeile: zu lange Namen werden kleiner (v-fit-text), nie mit … gekuerzt */
.mt-team-name{
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    line-height: 1.25;
}
/* Elo bewusst zurueckhaltend, der Name bleibt im Vordergrund.
   Rueckt in den Leerraum unter dem Namen, den die hoehere Score-Box laesst. */
.mt-team-elo{
    margin-top: min(0px, calc((var(--mt-font) * 1.25 - var(--mt-score-height)) / 2 + 1px));
    font-size: var(--mt-elo-font);
    line-height: 1.3;
    color: var(--bp-text-faint);
    font-variant-numeric: tabular-nums;
}
/* Elo-Symbol vor jeder Elo-Zahl */
.mt-elo-icon{
    margin-right: 3px;
    font-size: 0.85em;
    vertical-align: -0.05em;
}
.mt-team-elo-delta{
    margin-left: 2px;
    font-weight: 700;
}
.mt-team-elo-delta.is-up{
    color: var(--bp-success);
}
.mt-team-elo-delta.is-down{
    color: var(--bp-danger);
}
.mt-team-win .mt-team-name{
    font-weight: 700;
    color: var(--bp-text-strong);
}

/* Ergebnis-Box: Sieger rot, sonst neutral grau */
.mt-team-score{
    min-width: calc(var(--mt-score-height) + 4px);
    height: var(--mt-score-height);
    padding: 0 6px;
    border-radius: 6px;
    background: var(--bp-fill);
    color: var(--bp-text-strong);
    font-size: var(--mt-score-font);
    font-weight: 600;
    line-height: var(--mt-score-height);
    text-align: center;
    flex-shrink: 0;
}
.mt-team-win .mt-team-score,
.mt-team-live .mt-team-score{
    /* Knecht-Spiele: Becherfarbe des Siegers (passt zum Spielverlauf), sonst Rot */
    background: var(--mt-win-color, var(--main-color));
    color: white;
    font-weight: 700;
}

/* Aufgeklappte Spieler mit Wuerfen */
.mt-team-players{
    display: flex;
    flex-direction: column;
    gap: 2px;
    /* Spielernamen buendig mit dem Teamnamen */
    padding: 4px 0 6px calc(var(--mt-avatar) + var(--mt-gap));
}
.mt-team-player{
    display: flex;
    align-items: center;
    gap: var(--mt-gap);
    min-height: calc(var(--mt-player-avatar) + 2px);
    font-size: calc(var(--mt-font) - 2px);
    color: var(--bp-text);
}
.mt-team-player-name{
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
}
.mt-team-player-elo{
    margin-left: 4px;
    font-size: var(--mt-elo-font);
    color: var(--bp-text-faint);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.mt-team-player-score{
    min-width: calc(var(--mt-score-height) + 4px);
    text-align: center;
    color: var(--bp-text-strong);
    flex-shrink: 0;
}
</style>
