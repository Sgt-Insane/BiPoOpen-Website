<script setup lang="ts">
import type { LiveGame } from "@bipo/shared";

// isSelectable: auswaehlen statt oeffnen
const props = defineProps<{ live: LiveGame; isSelectable?: boolean }>();
const emit = defineEmits<{ select: [] }>();
const view = computed(() => getLiveView(props.live, serverNow()));
const label = computed(
  () => `Live: ${view.value.game.sides.map(getSideName).join(" gegen ")}`,
);
</script>

<template>
  <div class="LiveGameCard" :class="{ 'is-paused': live.state.isPaused }">
    <MatchElement :match="view.game" is-live show-chip>
      <template v-if="view.minute !== null" #meta
        ><b class="minute">{{ view.minute }}'</b></template
      >
      <template #bottom>
        <!-- Unsichtbar ueber der ganzen Kachel -->
        <button
          v-if="isSelectable"
          type="button"
          class="open"
          :aria-label="label"
          @click="emit('select')"
        />
        <NuxtLink
          v-else
          :to="getLivePath(live.id)"
          class="open"
          :aria-label="label"
        />
      </template>
    </MatchElement>
  </div>
</template>

<style scoped>
.LiveGameCard {
  position: relative;
  min-width: 0;
}
.minute {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.is-paused :deep(.MatchElementSide) {
  opacity: 0.5;
}
/* Der Ort bleibt einzeln antippbar */
.LiveGameCard :deep(.mt-place) {
  position: relative;
  z-index: 2;
}
.open {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  cursor: pointer;
}
.open:focus-visible {
  outline: 2px solid var(--main-color);
}
</style>
