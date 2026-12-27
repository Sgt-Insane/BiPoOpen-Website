<script setup lang="ts">
import type { Game } from '@bipo/shared';

// Ein gespieltes Spiel mit den Aktionen der Verwaltung
const props = defineProps<{ game: Game; showChip?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const { openEntry, openTransfer, hideGame, restoreGame } = useGameSheets();
const isOpen = ref(false);
const done = () => emit('changed');
// Turnierspiele gehoeren fest zu ihrer Paarung
const canTransfer = computed(() => props.game.competition?.type !== 'tournament' && props.game.sides.every(({ players }) => players.length === 1));
</script>

<template>
    <MatchElement :match="game" :showChip="showChip" timestamp="date" compact>
        <template #meta>
            <span v-if="showChip && game.stage" class="stage">{{ game.stage.name }}</span>
            <button type="button" class="menu" :aria-expanded="isOpen" aria-label="Aktionen" @click="isOpen = !isOpen"><i class="pi pi-ellipsis-h" /></button>
        </template>
        <template v-if="isOpen" #bottom>
            <div class="actions">
                <button v-if="game.deletedAt" type="button" class="bp-btn bp-btn--small" @click="restoreGame(game, done)"><i class="pi pi-undo" />Wiederherstellen</button>
                <template v-else>
                    <button type="button" class="bp-btn bp-btn--small" @click="openEntry({ game }, done)"><i class="pi pi-pencil" />Bearbeiten</button>
                    <button v-if="canTransfer" type="button" class="bp-btn bp-btn--small" @click="openTransfer(game, done)"><i class="pi pi-arrow-right-arrow-left" />Übertragen</button>
                    <button type="button" class="bp-btn bp-btn--small bp-btn--danger" @click="hideGame(game, done)"><i class="pi pi-trash" />Löschen</button>
                </template>
            </div>
        </template>
    </MatchElement>
</template>

<style scoped>
.stage{
    font-size: 11px;
    color: var(--bp-text-muted);
}
.menu{
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 26px;
    margin-left: auto;
    border: 0;
    border-radius: 999px;
    background: var(--bp-fill);
    color: var(--bp-text-strong);
}
.menu:hover,
.menu[aria-expanded="true"]{
    background: var(--bp-fill-strong);
}
.menu .pi{
    font-size: 12px;
}
.actions{
    display: flex;
    gap: 6px;
    margin: 6px 0 4px;
}
.actions .bp-btn{
    flex: 1;
    padding: 0 6px;
}
</style>
