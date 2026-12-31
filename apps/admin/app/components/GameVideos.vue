<script setup lang="ts">
import type { GameVideo } from "@bipo/shared";

// Alle Highlight-Videos. Verstecken nimmt sie nur von der Webseite, die Datei bleibt auf dem Server
const api = useApi();
const { isBusy, run } = useAction();
const videos = shallowRef<GameVideo[]>();
const load = async () => {
  videos.value = await unwrap(api.manage.videos.get());
};
onMounted(() => run(load));

const setHidden = ({ game }: GameVideo, isHidden: boolean) =>
  run(
    async () => {
      await unwrap(api.manage.videos({ id: game.id }).put({ isHidden }));
      await load();
    },
    isHidden ? "Video versteckt" : "Video ist wieder zu sehen",
  );
const describe = ({ seconds, bytes, isHidden }: GameVideo) =>
  [
    isHidden ? "Versteckt" : "Für alle zu sehen",
    formatGameClock(seconds),
    `${Math.round(bytes / 1e6)} MB`,
  ].join(" · ");
</script>

<template>
  <VideoUpload @uploaded="run(load)" />
  <div v-if="!videos" aria-busy="true">
    <div v-for="index in 3" :key="index" class="bp-skeleton video" />
  </div>
  <p v-else-if="!videos.length" class="bp-empty">
    Noch keine Highlight-Videos. Sie entstehen von selbst, wenn ein Spiel live
    übertragen wird.
  </p>
  <div v-else>
    <MatchElement
      v-for="video in videos"
      :key="video.game.id"
      :match="{ ...video.game, hasVideo: false }"
      show-chip
      timestamp="date"
    >
      <template #bottom>
        <MatchVideo
          :game-id="video.game.id"
          :class="{ 'is-hidden': video.isHidden }"
        />
        <div class="line">
          <span>{{ describe(video) }}</span>
          <button
            type="button"
            class="bp-btn bp-btn--small"
            :disabled="isBusy"
            @click="setHidden(video, !video.isHidden)"
          >
            <i class="pi" :class="video.isHidden ? 'pi-eye' : 'pi-eye-slash'" />
            {{ video.isHidden ? "Wieder zeigen" : "Verstecken" }}
          </button>
        </div>
      </template>
    </MatchElement>
  </div>
</template>

<style scoped>
.video {
  height: 280px;
  margin-bottom: 8px;
}
.is-hidden {
  opacity: 0.45;
}
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--bp-text-muted);
  font-size: 13px;
}
</style>
