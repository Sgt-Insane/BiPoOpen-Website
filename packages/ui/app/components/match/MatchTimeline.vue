<script setup lang="ts">
// Verlauf eines gespielten Spiels. Die Wuerfe laedt er erst beim Oeffnen der Details
const props = defineProps<{ gameId: string }>();
const api = useApi();
const {
  data: game,
  error,
  refresh,
} = useAsyncData(
  `game-${props.gameId}`,
  () => unwrap(api.games({ id: props.gameId }).get()),
  { lazy: true, server: false },
);
</script>

<template>
  <p v-if="error" class="bp-empty">
    Der Spielverlauf lässt sich gerade nicht laden.
    <button type="button" class="retry" @click="refresh()">
      Nochmal versuchen
    </button>
  </p>
  <p v-else-if="!game" class="bp-empty loading">Wird geladen …</p>
  <MatchProgress v-else :game="game" />
</template>

<style scoped>
/* Etwa so hoch wie der fertige Verlauf, damit beim Laden wenig springt */
.loading {
  min-height: 260px;
}
.retry {
  padding: 0;
  border: 0;
  background: none;
  color: var(--main-color);
  font-weight: 700;
}
</style>
