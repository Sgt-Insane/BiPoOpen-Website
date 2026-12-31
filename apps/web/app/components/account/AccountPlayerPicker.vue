<script setup lang="ts">
import type { Player, PlayerChoice } from "@bipo/shared";

// "Wer bist du?": einen vorhandenen Spieler suchen oder einen neuen Namen angeben
defineProps<{ isBusy: boolean }>();
const emit = defineEmits<{ submit: [choice: PlayerChoice] }>();
const MAX_RESULTS = 6;
const api = useApi();
const { data: players } = usePlayers();

const query = ref("");
const selected = shallowRef<Player>();
const isNew = ref(false);
const newName = ref("");
const results = computed(() =>
  query.value.trim()
    ? rankPlayers(players.value, query.value).slice(0, MAX_RESULTS)
    : [],
);
watch(query, () => {
  selected.value = undefined;
  isNew.value = false;
});

// Ohne die Liste geht es auch, dann lehnt erst der Server ab
const taken = ref(new Set<string>());
onMounted(async () => {
  const { playerIds } = await unwrap(api.auth["taken-players"].get()).catch(
    () => ({ playerIds: [] as string[] }),
  );
  taken.value = new Set(playerIds);
});

const pick = (player: Player) => {
  selected.value = player;
  isNew.value = false;
};
const pickNew = () => {
  selected.value = undefined;
  newName.value ||= query.value.trim();
  isNew.value = true;
};
const name = computed(() =>
  isNew.value ? newName.value.trim() : selected.value?.name,
);
const submit = () => {
  if (selected.value) emit("submit", { playerId: selected.value.id });
  else if (name.value) emit("submit", { name: name.value });
};
</script>

<template>
  <form class="AccountPlayerPicker" @submit.prevent="submit">
    <p>
      Such deinen Namen. Alle Spiele, die schon für dich eingetragen wurden,
      gehören dann zu deinem Konto.
    </p>
    <SearchField
      v-model="query"
      placeholder="Spieler suchen"
      @keydown.enter.prevent
    />
    <button
      v-for="player in results"
      :key="player.id"
      type="button"
      class="bp-card option"
      :aria-pressed="player.id === selected?.id"
      :disabled="taken.has(player.id)"
      @click="pick(player)"
    >
      <PlayerAvatar :name="player.name" :image-id="player.imageId" />
      <span class="bp-row-main"
        ><span class="bp-row-title">{{ player.name }}</span
        ><span class="bp-row-text">{{
          player.gameCount === 1 ? "1 Spiel" : `${player.gameCount} Spiele`
        }}</span></span
      >
      <span v-if="taken.has(player.id)" class="taken"
        ><i class="pi pi-lock" /> vergeben</span
      >
      <i v-else-if="player.id === selected?.id" class="pi pi-check-circle" />
    </button>
    <button
      v-if="!isNew"
      type="button"
      class="bp-card option new"
      @click="pickNew"
    >
      <span class="plus"><i class="pi pi-plus" /></span>
      <span class="bp-row-main"
        ><span class="bp-row-title">Ich bin noch nicht dabei</span
        ><span class="bp-row-text"
          >Neuen Spieler mit meinem Namen anlegen</span
        ></span
      >
    </button>
    <label v-else class="bp-field">
      <span class="bp-label">Dein Vor- und Nachname</span>
      <input
        v-model="newName"
        class="bp-input"
        autocomplete="name"
        maxlength="80"
        required
        autofocus
      />
    </label>
    <button
      class="bp-btn bp-btn--primary bp-btn--wide"
      :disabled="isBusy || !name"
    >
      {{ name ? `Ich bin ${name}` : "Spieler auswählen" }}
    </button>
  </form>
</template>

<style scoped>
.AccountPlayerPicker {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.option {
  --avatar-size: 40px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  color: var(--bp-text-strong);
  text-align: left;
}
.option[aria-pressed="true"] {
  border-color: var(--main-color);
  background: var(--bp-primary-faint);
}
.option:disabled {
  opacity: 0.6;
}
.pi-check-circle {
  color: var(--main-color);
  font-size: 20px;
}
.taken {
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.taken .pi {
  font-size: 12px;
}
.new {
  border-style: dashed;
  border-color: var(--bp-border-strong);
}
.plus {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--bp-fill);
}
</style>
