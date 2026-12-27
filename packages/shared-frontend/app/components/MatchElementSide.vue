<script setup lang="ts">
import type { Game } from '@bipo/shared';

const props = defineProps<{
    side: MatchSide;
    elo?: NonNullable<Game['elo']>[number];
    placeholder?: string;
    isWinner: boolean;
    isLoser: boolean;
    winColor?: string;
    isExpanded: boolean;
    showElo?: boolean;
    compact?: boolean;
    nameGroup: FitTextGroup;
}>();

const players = computed(() => props.side.players.map(({ player, score }) => ({
    player, score, elo: player ? props.elo?.find(({ playerId }) => playerId === player.id) : undefined,
})));
// Im 1 gegen 1 gibt es keine eigene Zeile je Spieler, die Veraenderung steht dann beim Team
const singleDelta = computed(() => (props.isExpanded && props.side.players.length === 1 ? props.elo?.[0]?.delta : undefined));
const rating = computed(() => (props.elo?.length ? Math.round(props.elo.reduce((sum, elo) => sum + elo.rating, 0) / props.elo.length) : null));
</script>

<template>
    <div
        class="MatchElementSide"
        :class="{ 'mt-team-win': isWinner, 'mt-team--compact': compact }"
        :style="winColor ? { '--mt-win-color': winColor } : undefined"
    >
        <div class="mt-team">
            <div v-if="side.team?.logoId || side.players.length" class="mt-team-avatars">
                <PlayerAvatar v-if="side.team?.logoId" isTeam class="mt-avatar" :name="side.team.name" :imageId="side.team.logoId" :grayscale="isLoser" />
                <template v-else>
                    <PlayerAvatar v-for="({ player }, index) in players" :key="index" class="mt-avatar" :name="player?.name ?? '?'" :imageId="player?.imageId" :grayscale="isLoser" />
                </template>
            </div>
            <div class="mt-team-main">
                <div class="mt-team-line">
                    <div v-fit-text="nameGroup" class="mt-team-name">{{ getSideName(side) || placeholder || 'Steht noch nicht fest' }}</div>
                    <div class="mt-team-score">{{ side.score === null ? '–' : formatScore(side.score) }}</div>
                </div>
                <div v-if="rating && (showElo || singleDelta !== undefined)" class="mt-team-elo">
                    <i class="pi pi-chart-line mt-elo-icon" aria-hidden="true" />{{ elo!.length > 1 ? 'Ø ' : '' }}{{ rating.toLocaleString('de-DE') }} Elo
                    <span v-if="singleDelta !== undefined" class="mt-team-elo-delta" :class="{ 'is-up': singleDelta > 0, 'is-down': singleDelta < 0 }">{{ formatDelta(singleDelta) }}</span>
                </div>
            </div>
        </div>

        <div v-if="isExpanded && players.length > 1" class="mt-team-players">
            <div v-for="({ player, score, elo: playerElo }, index) in players" :key="index" class="mt-team-player">
                <PlayerAvatar class="mt-player-avatar" :name="player?.name ?? '?'" :imageId="player?.imageId" :grayscale="isLoser" />
                <div class="mt-team-player-name">
                    {{ player?.name ?? UNKNOWN_PLAYER }}
                    <span v-if="playerElo" class="mt-team-player-elo">
                        <i class="pi pi-chart-line mt-elo-icon" aria-hidden="true" />{{ playerElo.rating.toLocaleString('de-DE') }} Elo
                        <span class="mt-team-elo-delta" :class="{ 'is-up': playerElo.delta > 0, 'is-down': playerElo.delta < 0 }">{{ formatDelta(playerElo.delta) }}</span>
                    </span>
                </div>
                <div class="mt-team-player-score">{{ score === null ? '–' : formatScore(score) }}</div>
            </div>
        </div>
    </div>
</template>

<style scoped>
/* Groessen wachsen stufenlos mit der Bildschirmbreite (schmales Handy ~320px bis breites ~440px), darueber fest */
.MatchElementSide{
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
.MatchElementSide.mt-team--compact{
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
.mt-team-avatars{
    --avatar-size: var(--mt-avatar);
}
/* Rand in der Farbe der Karte trennt ueberlappende Bilder */
.mt-avatar:not(.is-team){
    box-shadow: 0 0 0 2px var(--bp-surface);
}
.mt-player-avatar{
    --avatar-size: var(--mt-player-avatar);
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
.mt-team-win .mt-team-score{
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
