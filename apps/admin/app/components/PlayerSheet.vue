<script setup lang="ts">
import { getPlayerKey, type Player } from "@bipo/shared";

const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ player: Player & { gameCount: number } }>();
const emit = defineEmits<{ changed: [] }>();

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { data: players } = usePlayers();
const name = ref("");
const otherName = ref("");
const confirmedName = ref("");
watch(
  [visible, () => props.player],
  () => {
    name.value = props.player.name;
    otherName.value = "";
    confirmedName.value = "";
  },
  { immediate: true },
);

const other = computed(() =>
  players.value.find(
    (player) =>
      player.id !== props.player.id &&
      getPlayerKey(player.name) === getPlayerKey(otherName.value),
  ),
);
const change = async (action: () => Promise<unknown>, message: string) => {
  if (await run(action, message)) emit("changed");
};
const rename = () =>
  change(
    () =>
      unwrap(
        api.manage.players({ id: props.player.id }).patch({ name: name.value }),
      ),
    "Spieler umbenannt",
  );
const setImage = (image: File) =>
  change(
    () => unwrap(api["player-images"]({ id: props.player.id }).put({ image })),
    "Bild gespeichert",
  );
const removeImage = () =>
  change(
    () => unwrap(api["player-images"]({ id: props.player.id }).delete()),
    "Bild entfernt",
  );
const merge = async () => {
  const into = other.value;
  if (!into) return;
  const message = `Alle Spiele und Teams von „${props.player.name}“ gehören danach „${into.name}“. Das lässt sich nicht rückgängig machen.`;
  if (!(await ask("Spieler zusammenführen?", message, "Zusammenführen")))
    return;
  if (
    !(await run(
      () =>
        unwrap(
          api.manage
            .players({ id: props.player.id })
            .merge.post({ intoPlayerId: into.id }),
        ),
      `Zusammengeführt: ${into.name}`,
    ))
  )
    return;
  visible.value = false;
  emit("changed");
};

// Alle Spiele zaehlen, auch die ohne Wertung
const { data: total, status: totalStatus } = useAsyncData(
  () => `player-total-${props.player.id}`,
  async () =>
    (
      await unwrap(
        api.games.get({ query: { playerId: props.player.id, limit: 1 } }),
      )
    ).total,
);
const canDelete = computed(
  () =>
    totalStatus.value === "success" &&
    (!total.value ||
      getPlayerKey(confirmedName.value) === getPlayerKey(props.player.name)),
);
const remove = async () => {
  const { id, name } = props.player;
  const games =
    total.value === 1 ? "dem einen Spiel" : `den ${total.value} Spielen`;
  const message = total.value
    ? `In ${games} von „${name}“ steht danach „Unbekannt“. Bild, Statistik, Rekorde, Shots und Meilen sind weg, und die Elo-Werte der Gegner werden neu berechnet. Das lässt sich nicht rückgängig machen.`
    : `„${name}“ hat keine Spiele und wird gelöscht.`;
  if (
    !canDelete.value ||
    !(await ask("Spieler endgültig löschen?", message, "Endgültig löschen"))
  )
    return;
  if (
    !(await run(
      () => unwrap(api.manage.players({ id }).delete()),
      `${name} ist gelöscht`,
    ))
  )
    return;
  visible.value = false;
  emit("changed");
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header>
      <div>
        <h2 class="sheet-title">{{ player.name }}</h2>
        <p class="bp-subtitle">{{ player.gameCount }} Spiele</p>
      </div>
    </template>
    <div class="PlayerSheet">
      <ImagePicker
        :name="player.name"
        :image-id="player.imageId"
        can-remove
        :disabled="isBusy"
        @picked="setImage"
        @removed="removeImage"
      />
      <form class="bp-field" @submit.prevent="rename">
        <label class="bp-label" for="player-name">Name</label>
        <div class="line">
          <input
            id="player-name"
            v-model="name"
            class="bp-input"
            maxlength="80"
            autocomplete="off"
          />
          <button
            class="bp-btn"
            :disabled="isBusy || !name.trim() || name.trim() === player.name"
          >
            Umbenennen
          </button>
        </div>
        <p class="bp-help">
          Wer später noch den alten Namen eintippt, landet trotzdem bei diesem
          Spieler.
        </p>
      </form>
      <form class="bp-field" @submit.prevent="merge">
        <span class="bp-label">Doppelt angelegt? Zusammenführen mit</span>
        <div class="line">
          <PlayerInput
            v-model="otherName"
            class="grow"
            only-existing
            :excluded-names="[player.name]"
            label="Zusammenführen mit"
          />
          <button class="bp-btn bp-btn--danger" :disabled="isBusy || !other">
            Zusammenführen
          </button>
        </div>
        <p class="bp-help">
          Der gewählte Spieler bleibt mit seinem Namen, „{{ player.name }}“
          verschwindet.
        </p>
      </form>
      <form class="bp-field danger" @submit.prevent="remove">
        <label class="bp-label" for="player-delete">Spieler löschen</label>
        <p v-if="total" class="warning">
          <i class="pi pi-exclamation-triangle" /><span
            ><b>{{ total === 1 ? "1 Spiel" : `${total} Spiele` }}</b>
            {{ total === 1 ? "verliert" : "verlieren" }} diesen Namen, dort
            steht dann „Unbekannt“. Nur doppelt angelegt? Dann besser
            zusammenführen.</span
          >
        </p>
        <div class="line">
          <input
            v-if="total"
            id="player-delete"
            v-model="confirmedName"
            class="bp-input"
            :placeholder="`„${player.name}“ eintippen`"
            autocomplete="off"
          />
          <button
            class="bp-btn bp-btn--danger"
            :disabled="isBusy || !canDelete"
          >
            Löschen
          </button>
        </div>
      </form>
    </div>
  </BottomSheet>
</template>

<style scoped>
.PlayerSheet {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.line {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.danger {
  padding-top: 20px;
  border-top: 1px solid var(--bp-border);
}
.warning {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-danger-weak);
  color: var(--bp-danger-strong);
  font-size: 13px;
  line-height: 1.45;
}
.grow {
  flex: 1;
}
@media (width <= 480px) {
  .line {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
