<script setup lang="ts">
const { data: players, status, refresh } = usePlayers();
const search = ref("");
const limit = ref(50);
watch(search, () => {
  limit.value = 50;
});
const results = computed(() => rankPlayers(players.value, search.value));

type ListedPlayer = (typeof players.value)[number];
const selected = shallowRef<ListedPlayer>();
const isOpen = ref(false);
const open = (player: ListedPlayer) => {
  selected.value = player;
  isOpen.value = true;
};
const reload = async () => {
  await refresh();
  selected.value = players.value.find(({ id }) => id === selected.value?.id);
};
</script>

<template>
  <div class="players">
    <header>
      <h1 class="bp-title">Spieler</h1>
      <p class="bp-subtitle">
        {{ players.length }} Spieler · umbenennen, zusammenführen, Bild ändern
      </p>
    </header>
    <SearchField v-model="search" placeholder="Spieler suchen" />
    <div
      v-if="!players.length && status !== 'error'"
      aria-busy="true"
      class="bp-skeleton"
      style="height: 420px"
    />
    <p v-else-if="!results.length" class="bp-empty">Kein Spieler gefunden</p>
    <div v-else class="bp-card">
      <button
        v-for="player in results.slice(0, limit)"
        :key="player.id"
        type="button"
        class="bp-row"
        @click="open(player)"
      >
        <PlayerAvatar :name="player.name" :image-id="player.imageId" />
        <span class="bp-row-main">
          <span class="bp-row-title">{{ player.name }}</span>
          <span class="bp-row-text">{{
            player.gameCount === 1 ? "1 Spiel" : `${player.gameCount} Spiele`
          }}</span>
        </span>
        <EloChip v-if="player.elo" :rating="player.elo.rating" />
        <i class="pi pi-chevron-right" />
      </button>
    </div>
    <button
      v-if="results.length > limit"
      type="button"
      class="bp-btn bp-btn--wide"
      @click="limit += 100"
    >
      Mehr anzeigen
    </button>
    <PlayerSheet
      v-if="selected"
      v-model:visible="isOpen"
      :player="selected"
      @changed="reload"
    />
  </div>
</template>

<style scoped>
.players {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
