<script setup lang="ts">
import { getPosterUrl, getVideoUrl } from "@bipo/shared";

// Highlight-Video eines Spiels. Geladen wird es erst beim Antippen
defineProps<{ gameId: string }>();
</script>

<template>
  <video
    class="MatchVideo"
    :src="getVideoUrl(gameId)"
    :poster="getPosterUrl(gameId)"
    controls
    playsinline
    preload="none"
    aria-label="Highlight-Video"
  />
</template>

<style scoped>
.MatchVideo {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 12px;
  background: black;
}
</style>
