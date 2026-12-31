<script setup lang="ts">
import type { PlayerChoice } from "@bipo/shared";

// Legt fest, zu welchem Spieler ein Konto gehoert. Das bestaetigt es zugleich
const props = defineProps<{ userId: string }>();
const emit = defineEmits<{ saved: [] }>();
const api = useApi();
const { isBusy, run } = useAction();
const { data: players, refresh } = usePlayers();
const name = ref("");
const save = async () => {
  const value = name.value.trim();
  if (!value) return;
  const player = players.value.find((other) => other.name === value);
  const choice: PlayerChoice = player
    ? { playerId: player.id }
    : { name: value };
  if (
    await run(
      () =>
        unwrap(api.manage.accounts({ id: props.userId }).player.put(choice)),
      `Das Konto gehört jetzt zu ${value}`,
    )
  ) {
    name.value = "";
    emit("saved");
    if (!player) await refresh();
  }
};
</script>

<template>
  <form class="AccountPlayerForm" @submit.prevent="save">
    <PlayerInput v-model="name" label="Anderer Spieler" />
    <button class="bp-btn bp-btn--primary" :disabled="isBusy || !name.trim()">
      Festlegen
    </button>
  </form>
</template>

<style scoped>
.AccountPlayerForm {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.PlayerInput {
  flex: 1;
  min-width: 0;
}
</style>
