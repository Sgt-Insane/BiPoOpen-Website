<script setup lang="ts">
import { getMediaUrl } from "@bipo/shared";

// Bild eines Spielers (rund) oder Logo eines Teams (eckig, nie beschnitten). Ohne Bild die Initialen.
// Die Groesse setzt die Stelle ueber --avatar-size
const props = defineProps<{
  name: string;
  imageId?: string | null;
  isTeam?: boolean;
  grayscale?: boolean;
}>();

// Bild nicht ladbar (z.B. offline): Initialen statt kaputtem Bild
const failedId = ref<string>();
const imageId = computed(() =>
  props.imageId && props.imageId !== failedId.value ? props.imageId : null,
);
</script>

<template>
  <span
    class="PlayerAvatar"
    :class="{ 'is-team': isTeam, 'is-gray': grayscale, 'has-image': imageId }"
  >
    <img
      v-if="imageId"
      :src="getMediaUrl(imageId)"
      alt=""
      loading="lazy"
      @error="failedId = imageId"
    />
    <template v-else>{{ getInitials(name) }}</template>
  </span>
</template>

<style scoped>
.PlayerAvatar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--avatar-size, 36px);
  height: var(--avatar-size, 36px);
  border-radius: 50%;
  /* --main-color mit 70 % Deckkraft auf der Flaeche, ohne den Text abzuschwaechen */
  background: color-mix(in srgb, var(--main-color) 75%, var(--bp-surface));
  color: white;
  font-size: calc(var(--avatar-size, 36px) * 0.38);
  font-weight: 600;
  line-height: 1;
  user-select: none;
}
.is-team {
  border-radius: 22%;
}
.has-image {
  background: none;
}
.is-team.has-image {
  border-radius: 0;
}
img {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  object-fit: cover;
}
.is-team img {
  object-fit: contain;
}
.is-gray {
  background: var(--bp-fill-strong);
  color: var(--bp-text);
}
.is-gray.has-image {
  background: none;
}
.is-gray img {
  filter: grayscale(1);
}
</style>
