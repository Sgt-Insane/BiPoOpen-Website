<template>
  <!-- Live-Video auf der Live-Seite: startet von selbst (ohne Ton), nach dem Schliessen mit einem Tipp -->
  <div v-if="isVisible" class="LiveStream">
    <button
      v-if="state === 'idle'"
      type="button"
      class="ls-start"
      @click="open"
    >
      <span class="ls-play" aria-hidden="true"><i class="pi pi-play"></i></span>
      <span>Live-Video ansehen</span>
    </button>

    <div v-else ref="boxRef" class="ls-box">
      <video ref="videoRef" autoplay playsinline :muted="muted"></video>

      <div v-if="state !== 'playing'" class="ls-message" aria-live="polite">
        <template v-if="state === 'connecting'">
          <i class="pi pi-spin pi-spinner"></i>
          <span>Verbinde mit der Kamera …</span>
        </template>
        <template v-else>
          <span>{{ message }}</span>
          <button
            v-if="message !== MESSAGES.ended"
            type="button"
            class="ls-retry"
            @click="start(live.id)"
          >
            Nochmal versuchen
          </button>
        </template>
      </div>

      <span v-if="state === 'playing'" class="ls-badge"
        ><span class="ls-dot"></span> LIVE</span
      >
      <button
        type="button"
        class="ls-icon ls-close"
        aria-label="Live-Video schließen"
        @click="stop"
      >
        <i class="pi pi-times"></i>
      </button>
      <div v-if="state === 'playing'" class="ls-controls">
        <button
          v-if="live.stream?.hasAudio"
          type="button"
          class="ls-icon ls-sound"
          :aria-label="muted ? 'Ton einschalten' : 'Ton ausschalten'"
          @click="muted = !muted"
        >
          <i class="pi" :class="muted ? 'pi-volume-off' : 'pi-volume-up'"></i
          ><span v-if="muted">Ton an</span>
        </button>
        <button
          type="button"
          class="ls-icon"
          aria-label="Vollbild"
          @click="toggleFullscreen"
        >
          <i class="pi pi-window-maximize"></i>
        </button>
      </div>
    </div>

    <div v-if="live.stream" class="ls-info">
      <span v-if="live.stream.streamer" class="ls-streamer">
        <PlayerAvatar
          :name="live.stream.streamer.name"
          :image-id="live.stream.streamer.imageId"
        />
        <span class="ls-name"
          ><b>{{ live.stream.streamer.name }}</b> streamt</span
        >
      </span>
      <span class="ls-count"
        ><i class="pi pi-eye" aria-hidden="true"></i>
        {{ live.stream.viewerCount }} Zuschauer</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import type { LiveGame } from "@bipo/shared";

const props = defineProps<{ live: LiveGame }>();

const MESSAGES = {
  failed:
    "Das Video ist gerade nicht verfügbar. In manchen Netzen klappt es nur im WLAN.",
  full: "Es schauen schon zu viele zu. Versuch es gleich nochmal.",
  ended: "Das Live-Video ist beendet.",
};

const { state, stream, start, close } = useStreamViewer();
// Nach dem Spiel macht die Kamera von selbst aus, das ist kein Fehler
const message = computed(
  () =>
    MESSAGES[
      state.value === "full"
        ? "full"
        : state.value === "ended" ||
            props.live.status === "done" ||
            props.live.status === "aborted"
          ? "ended"
          : "failed"
    ],
);
// Laufendes Bild bleibt, auch wenn das Spiel gerade ohne Stream gemeldet wird
const isVisible = computed(() => !!props.live.stream || state.value !== "idle");

const videoRef = ref<HTMLVideoElement | null>(null);
const boxRef = ref<HTMLElement | null>(null);
// Browser spielen von selbst nur ohne Ton ab
const muted = ref(true);
watch([stream, videoRef], () => {
  if (!videoRef.value) return;
  videoRef.value.srcObject = stream.value;
  if (stream.value) videoRef.value.play().catch(() => {});
});

let closed = false;
const stop = () => {
  closed = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  muted.value = true;
  close("idle");
};

const open = () => {
  closed = false;
  start(props.live.id);
};
onMounted(() => {
  if (props.live.stream) start(props.live.id);
});
// Kamera hat den Stream gestartet, neu gestartet oder beendet
watch(
  () => props.live.stream?.id,
  (id, before) => {
    if (id && !closed) start(props.live.id);
    else if (before && state.value !== "idle") close("ended");
  },
);

// iPhones koennen nur das Video selbst im Vollbild zeigen
const toggleFullscreen = () => {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
    return;
  }
  const video = videoRef.value as
    (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
  if (boxRef.value?.requestFullscreen)
    boxRef.value.requestFullscreen().catch(() => {});
  else video?.webkitEnterFullscreen?.();
};
</script>

<style scoped>
.LiveStream {
  min-width: 0;
}
.ls-start {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 48px;
  padding: 6px 12px 6px 8px;
  border: none;
  border-radius: 10px;
  background: var(--bp-primary-weak);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}
.ls-play {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--main-color);
  color: white;
}
.ls-play .pi {
  margin-left: 2px;
  font-size: 14px;
}
.ls-box {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  background: black;
  overflow: hidden;
}
.ls-box:fullscreen {
  border-radius: 0;
}
.ls-box video {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.ls-message {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px 48px;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  font-size: 14px;
  text-align: center;
}
.ls-retry {
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 12px;
  background: none;
  color: white;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.ls-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #c9343a;
  color: white;
  font-size: 12px;
  font-weight: 800;
}
.ls-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: white;
}
.ls-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 44px;
  height: 44px;
  border: none;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  color: white;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.ls-close {
  position: absolute;
  top: 6px;
  right: 6px;
}
.ls-controls {
  position: absolute;
  right: 6px;
  bottom: 6px;
  display: flex;
  gap: 6px;
}
.ls-info {
  --avatar-size: 24px;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 24px;
  margin-top: 8px;
  color: var(--bp-text-muted);
  font-size: 13px;
}
.ls-streamer {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.ls-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ls-name b {
  color: var(--bp-text-strong);
}
.ls-count {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
.ls-sound:has(span) {
  padding: 0 14px;
}
</style>
