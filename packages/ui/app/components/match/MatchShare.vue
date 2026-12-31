<script setup lang="ts">
import { getLivePath } from "@bipo/shared";

// Link zur eigenen Seite eines Spiels teilen
const props = defineProps<{ match: Match; gameId: string }>();
const { isBusy, run } = useAction();

const share = async () => {
  const url = `${window.location.origin}${getLivePath(props.gameId)}`;
  if (navigator.share)
    return navigator
      .share({ title: props.match.sides.map(getSideName).join(" gegen "), url })
      .catch(() => {}); // selbst abgebrochen
  await run(() => navigator.clipboard.writeText(url), "Link kopiert");
};
</script>

<template>
  <!-- Sitzt im Kopf des Fensters: Antippen soll es nicht ziehen -->
  <button
    type="button"
    class="MatchShare"
    :disabled="isBusy"
    @pointerdown.stop
    @click="share"
  >
    <i class="pi pi-share-alt" />Spiel teilen
  </button>
</template>

<style scoped>
.MatchShare {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  margin-left: auto;
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.MatchShare:hover {
  color: var(--bp-text-strong);
}
.MatchShare .pi {
  font-size: 12px;
}
</style>
