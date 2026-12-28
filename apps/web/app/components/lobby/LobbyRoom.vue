<script setup lang="ts">
import { MAX_LOBBY_SIDE, type Lobby, type LobbyKind } from "@bipo/shared";

const props = defineProps<{ lobby: Lobby; isBusy: boolean }>();
const emit = defineEmits<{
  share: [];
  swap: [];
  kind: [kind: LobbyKind];
  ready: [isReady: boolean];
  leave: [];
  add: [name: string, side: 0 | 1];
  remove: [playerId: string];
}>();

const KIND_LABELS = {
  open: { label: "Offen", color: "var(--bp-text-secondary)" },
  league: { label: "Liga", color: "#2AA3B8" },
  cup: { label: "Cup", color: "#EA5160" },
};
const sides = computed(() =>
  ([0, 1] as const).map((side) => ({
    side,
    name: side ? "Team Blau" : "Team Rot",
    color: getSideColor([], side),
    players: props.lobby.players.filter((player) => player.side === side),
  })),
);
const me = computed(() =>
  props.lobby.players.find(({ id }) => id === props.lobby.myId),
);
const hasRoom = (side: 0 | 1) =>
  sides.value[side]!.players.length < MAX_LOBBY_SIDE;
const isDuel = computed(() =>
  sides.value.every(({ players }) => players.length === 1),
);
const kind = computed({
  get: () => props.lobby.kind,
  set: (value) => emit("kind", value),
});
const option = computed(() =>
  props.lobby.options.find(({ kind }) => kind === props.lobby.kind)!,
);

const status = computed(() => {
  if (sides.value.some(({ players }) => !players.length))
    return "Warte auf Gegner …";
  const waiting = props.lobby.players.filter(
    ({ hasPhone, isReady }) => hasPhone && !isReady,
  );
  return waiting.length === 1
    ? `Warte auf ${waiting[0]!.name} …`
    : waiting.length
      ? `Warte auf ${waiting.length} Spieler …`
      : "Spiel startet …";
});

// ─── Spieler ohne eigenes Handy ───
const guestSide = ref<0 | 1 | null>(null);
const guestName = ref("");
const openGuest = (side: 0 | 1) => {
  guestSide.value = side;
  guestName.value = "";
};
const addGuest = (name: string) => {
  if (!name.trim() || guestSide.value === null) return;
  rememberPlayers([name]);
  emit("add", name.trim(), guestSide.value);
  guestSide.value = null;
};
</script>

<template>
  <div class="LobbyRoom">
    <section class="pin bp-card">
      <span class="bp-label">PIN</span>
      <b>{{ lobby.code }}</b>
      <button type="button" class="bp-btn bp-btn--small" @click="emit('share')">
        <i class="pi pi-share-alt" />Einladen
      </button>
      <p class="bp-help">Oder stoßt mit einem weiteren Handy an.</p>
    </section>

    <div class="teams">
      <template v-for="{ side, name, color, players } in sides" :key="side">
        <button
          v-if="side"
          type="button"
          class="swap"
          :aria-label="isDuel ? 'Seiten tauschen' : 'Ins andere Team wechseln'"
          :disabled="isBusy || !me || (!isDuel && !hasRoom(me.side ? 0 : 1))"
          @click="emit('swap')"
        >
          <i class="pi pi-sort-alt" />
        </button>
        <section class="team bp-card" :style="{ '--side-color': color }">
          <h2>{{ name }}</h2>
          <div v-for="player in players" :key="player.id" class="player">
            <span class="avatar">
              <PlayerAvatar :name="player.name" :image-id="player.imageId" />
              <i
                v-if="player.hasPhone && player.isReady"
                class="pi pi-check"
                role="img"
                aria-label="Bereit"
              />
            </span>
            <span class="player-name"
              >{{ player.name
              }}<small v-if="player.id === lobby.myId" class="me">Du</small
              ><small v-else-if="!player.hasPhone">Ohne Handy</small></span
            >
            <button
              v-if="
                player.id !== lobby.myId && (!player.hasPhone || lobby.isHost)
              "
              type="button"
              class="remove"
              :aria-label="`${player.name} entfernen`"
              :disabled="isBusy"
              @click="emit('remove', player.id)"
            >
              <i class="pi pi-times" />
            </button>
          </div>
          <p v-if="!players.length" class="empty">Wartet auf Spieler …</p>
          <form
            v-if="guestSide === side"
            class="guest"
            @submit.prevent="addGuest(guestName)"
          >
            <PlayerInput
              v-model="guestName"
              class="guest-input"
              recent-first
              label="Spieler ohne Handy"
              :excluded-names="lobby.players.map(({ name }) => name)"
              @picked="addGuest($event.name)"
            />
            <button
              type="submit"
              class="bp-btn bp-btn--primary"
              aria-label="Hinzufügen"
              :disabled="!guestName.trim() || isBusy"
            >
              <i class="pi pi-check" />
            </button>
          </form>
          <button
            v-else-if="hasRoom(side)"
            type="button"
            class="add"
            @click="openGuest(side)"
          >
            <i class="pi pi-plus" />Spieler ohne Handy
          </button>
        </section>
      </template>
    </div>

    <section v-if="lobby.options.length > 1" class="kind bp-card">
      <span class="bp-label">Was spielt ihr?</span>
      <SegmentTabs
        v-model="kind"
        :options="
          lobby.options.map(({ kind }) => ({
            value: kind,
            ...KIND_LABELS[kind],
          }))
        "
        label="Spielart"
      />
      <p class="bp-help">
        <b>{{ option.title }}</b> · {{ option.detail }}
      </p>
    </section>

    <slot />

    <div class="footer">
      <button
        v-if="!me?.isReady"
        type="button"
        class="bp-btn bp-btn--primary bp-btn--wide start"
        :disabled="isBusy"
        @click="emit('ready', true)"
      >
        <i v-if="isBusy" class="pi pi-spin pi-spinner" />Bereit
      </button>
      <template v-else>
        <p class="status" aria-live="polite">{{ status }}</p>
        <button
          type="button"
          class="bp-btn bp-btn--wide"
          :disabled="isBusy"
          @click="emit('ready', false)"
        >
          Doch nicht bereit
        </button>
      </template>
      <button type="button" class="leave" @click="emit('leave')">
        Lobby verlassen
      </button>
    </div>
  </div>
</template>

<style scoped>
.LobbyRoom {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pin {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 14px;
}
.pin b {
  margin-right: -0.25em;
  color: var(--bp-text-strong);
  font-size: 44px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.25em;
  line-height: 1.1;
}
.pin p {
  margin: 4px 0 0;
}
.teams {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
/* Auf der Naht zwischen den Teams */
.swap {
  position: relative;
  z-index: 1;
  align-self: center;
  width: 40px;
  height: 40px;
  margin: -24px 0;
  border: 0;
  border-radius: 50%;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
}
.swap:disabled .pi {
  opacity: 0.4;
}
.team {
  --avatar-size: 34px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-top: 4px solid var(--side-color);
}
.team h2 {
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 800;
}
.player {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--side-color) 12%, var(--bp-surface));
}
.avatar {
  position: relative;
  display: flex;
}
.avatar .pi {
  position: absolute;
  right: -4px;
  bottom: -3px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  border: 2px solid var(--bp-surface);
  border-radius: 50%;
  background: var(--bp-success);
  color: white;
  font-size: 8px;
  font-weight: 900;
}
.player-name {
  flex: 1;
  min-width: 0;
  color: var(--bp-text-strong);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.player-name small {
  display: block;
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 600;
}
.player-name .me {
  color: var(--bp-text-strong);
}
.remove {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--bp-text-muted);
}
.empty {
  margin: 0;
  padding: 12px 4px;
  color: var(--bp-text-muted);
  font-size: 14px;
}
.add {
  display: flex;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  min-height: 32px;
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--bp-text-secondary);
  font-size: 13px;
  font-weight: 700;
}
.add .pi {
  font-size: 11px;
}
/* Der Tausch-Knopf ragt unten ins erste Team */
.team:first-child {
  padding-bottom: 18px;
}
.guest {
  --avatar-size: 28px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.guest-input {
  flex: 1;
}
.kind {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}
.kind p {
  margin: 0;
}
.footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.start {
  min-height: 52px;
  font-size: 16px;
}
.status {
  margin: 4px 0;
  color: var(--bp-text-strong);
  font-weight: 800;
}
.leave {
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  background: none;
  color: var(--bp-text-secondary);
  font-size: 14px;
  font-weight: 700;
}
</style>
