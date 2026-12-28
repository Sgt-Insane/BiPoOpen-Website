<script setup lang="ts">
import type { Wrapped } from '@bipo/shared';

const { slides } = useWrapped();
const LABELS: Record<Wrapped['records'][number]['key'], { icon: string; label: string; unit: string }> = {
    games: { icon: '🎮', label: 'MEISTE SPIELE', unit: 'Spiele' },
    wins: { icon: '🏆', label: 'MEISTE SIEGE', unit: 'Siege' },
    hits: { icon: '🎯', label: 'MEISTE TREFFER', unit: 'Becher' },
    winStreak: { icon: '🔥', label: 'LÄNGSTE SIEGESSERIE', unit: 'in Folge' },
    losingStreak: { icon: '🥀', label: 'LÄNGSTE PLEITE', unit: 'in Folge' },
};
</script>

<template>
    <span class="wr-kick wr-a1 sr-kick">DIE REKORDHALTER</span>
    <h2 class="wr-big wr-a1 sr-title">Für die<br>Ewigkeit.</h2>
    <p class="wr-a1 sr-sub">Die Bestmarken aller Zeiten.</p>
    <div class="sr-list wr-a2">
        <div v-for="{ key, player, value } in slides.records" :key="key" class="sr-row" :class="{ 'sr-row--muted': key === 'losingStreak' }">
            <span class="sr-icon" aria-hidden="true">{{ LABELS[key].icon }}</span>
            <span class="sr-who">
                <span class="sr-label">{{ LABELS[key].label }}</span>
                <span class="sr-holder"><WrappedAvatar :name="player.name" :image-id="player.imageId" :size="26" /><b v-fit-text>{{ player.name }}</b></span>
            </span>
            <span class="sr-value"><b class="wr-big">{{ formatNumber(value) }}</b><span>{{ LABELS[key].unit }}</span></span>
        </div>
    </div>
    <span class="wr-note sr-note">Rekorde wie im Spielerprofil</span>
</template>

<style scoped>
.sr-kick{
    margin-top: 18px;
    color: #F3CF6B;
}
.sr-title{
    margin: 10px 0 8px;
    font-size: 40px;
}
.sr-sub{
    margin: 0 0 18px;
    font-size: 14.5px;
    opacity: .8;
}
.sr-list{
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.sr-row{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 16px;
    background: rgba(255, 255, 255, .07);
}
.sr-row--muted{
    margin-top: 8px;
    opacity: .75;
}
.sr-icon{
    width: 30px;
    font-size: 24px;
    text-align: center;
}
.sr-who{
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
}
.sr-label{
    color: #F3CF6B;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 1px;
}
.sr-holder{
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;

    b{
        flex: 1;
        min-width: 0;
        font-size: 16px;
        white-space: nowrap;
    }
}
.sr-value{
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    b{ font-size: 28px; }
    span{ font-size: 11px; opacity: .75; }
}
.sr-note{
    margin-top: auto;
}
</style>
