<script setup lang="ts">
import { getMediaUrl } from "@bipo/shared";

// Rundes Bild oder Logo, sonst graue Initialen. Eigene Farben, weil Wrapped in hell und dunkel gleich aussieht
withDefaults(
  defineProps<{
    name: string;
    imageId?: string | null;
    size?: number;
    ring?: string;
    ringWidth?: number;
  }>(),
  { size: 34, ringWidth: 2 },
);
const hasFailed = ref(false);
</script>

<template>
  <span
    class="WrappedAvatar"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      fontSize: `${Math.round(size * 0.36)}px`,
      borderColor: ring ?? 'transparent',
      borderWidth: ring ? `${ringWidth}px` : '0',
    }"
  >
    <img
      v-if="imageId && !hasFailed"
      :src="getMediaUrl(imageId)"
      alt=""
      @error="hasFailed = true"
    />
    <template v-else>{{ getInitials(name) }}</template>
  </span>
</template>

<style scoped>
.WrappedAvatar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  overflow: hidden;
  border-style: solid;
  border-radius: 50%;
  background: #dadde2;
  color: #4b5159;
  font-weight: 800;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: #ffffff;
  }
}
</style>
