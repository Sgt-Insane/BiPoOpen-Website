<script setup lang="ts">
import type { Game } from "@bipo/shared";

// Ein gespieltes Spiel. editable: mit den Aktionen, die der Angemeldete darf, nur in der Verwaltung
const props = withDefaults(
  defineProps<{
    game: Game;
    showChip?: boolean;
    timestamp?: "date" | "clock" | "none";
    showElo?: boolean;
    editable?: boolean;
  }>(),
  { timestamp: "date" },
);
const emit = defineEmits<{ changed: [] }>();
const { can } = useViewer();
const { openEntry, openTransfer, hideGame, restoreGame } = useGameSheets();
const isOpen = ref(false);
const slots = defineSlots<{ meta?: () => unknown }>();
const hasActions = computed(
  () => props.editable && (can("game.edit") || can("game.delete")),
);
// Gruppe oder K.o.-Runde nur bei Turnieren, in Liga und Cup steht sie nicht dabei
const stageName = computed(() =>
  props.showChip && props.game.competition?.type === "tournament"
    ? props.game.stage?.name
    : undefined,
);
// Ohne Inhalt keinen leeren Kopf zeigen
const hasMeta = computed(
  () => hasActions.value || !!slots.meta || !!stageName.value,
);
const done = () => emit("changed");
// Turnierspiele gehoeren fest zu ihrer Paarung
const canTransfer = computed(
  () =>
    can("game.edit") &&
    props.game.competition?.type !== "tournament" &&
    props.game.sides.every(({ players }) => players.length === 1),
);
</script>

<template>
  <MatchElement
    :match="game"
    :show-chip="showChip"
    :timestamp="timestamp === 'none' ? undefined : timestamp"
    :show-elo="showElo"
    :compact="!showElo"
  >
    <template v-if="hasMeta" #meta>
      <slot name="meta" />
      <span v-if="stageName" class="stage">{{ stageName }}</span>
      <button
        v-if="hasActions"
        type="button"
        class="menu"
        :aria-expanded="isOpen"
        aria-label="Aktionen"
        @click="isOpen = !isOpen"
      >
        <i class="pi pi-ellipsis-h" />
      </button>
    </template>
    <template v-if="isOpen" #bottom>
      <div class="actions">
        <button
          v-if="game.deletedAt && can('game.delete')"
          type="button"
          class="bp-btn bp-btn--small"
          @click="restoreGame(game, done)"
        >
          <i class="pi pi-undo" />Wiederherstellen
        </button>
        <template v-else-if="!game.deletedAt">
          <button
            v-if="can('game.edit')"
            type="button"
            class="bp-btn bp-btn--small"
            @click="openEntry({ game }, done)"
          >
            <i class="pi pi-pencil" />Bearbeiten
          </button>
          <button
            v-if="canTransfer"
            type="button"
            class="bp-btn bp-btn--small"
            @click="openTransfer(game, done)"
          >
            <i class="pi pi-arrow-right-arrow-left" />Übertragen
          </button>
          <button
            v-if="can('game.delete')"
            type="button"
            class="bp-btn bp-btn--small bp-btn--danger"
            @click="hideGame(game, done)"
          >
            <i class="pi pi-trash" />Löschen
          </button>
        </template>
      </div>
    </template>
  </MatchElement>
</template>

<style scoped>
.stage {
  font-size: 11px;
  color: var(--bp-text-muted);
}
.menu {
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
.menu[aria-expanded="true"] {
  background: var(--bp-fill-strong);
}
.menu .pi {
  font-size: 12px;
}
.actions {
  display: flex;
  gap: 6px;
  margin: 6px 0 4px;
}
.actions .bp-btn {
  flex: 1;
  padding: 0 6px;
}
</style>
