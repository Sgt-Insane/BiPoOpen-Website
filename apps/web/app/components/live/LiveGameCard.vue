<script setup lang="ts">
import type { LiveGame } from "@bipo/shared";

// isSelectable: auswaehlen statt oeffnen
const props = defineProps<{ live: LiveGame; isSelectable?: boolean }>();
const emit = defineEmits<{ select: [] }>();
const view = computed(() => getLiveView(props.live, serverNow()));
</script>

<template>
  <div class="LiveGameCard" :class="{ 'is-paused': live.state.isPaused }">
    <MatchElement :match="view.game" is-live show-chip>
      <template v-if="view.minute !== null" #meta
        ><b class="minute">{{ view.minute }}'</b></template
      >
      <template #bottom>
        <!-- Die Flaeche des Links liegt ueber der ganzen Kachel -->
        <button
          v-if="isSelectable"
          type="button"
          class="open"
          @click="emit('select')"
        >
          <span
            >{{ view.phase
            }}<template v-if="view.standing">
              · Noch {{ view.standing.join(" : ") }} Becher</template
            ></span
          ><i class="pi pi-chevron-right" />
        </button>
        <NuxtLink v-else :to="getLivePath(live.id)" class="open">
          <span
            ><i v-if="live.state.isPaused" class="pi pi-pause-circle" />
            {{ view.phase
            }}<template v-if="view.standing">
              · Noch {{ view.standing.join(" : ") }} Becher</template
            ><template v-if="view.lastThrow"
              ><br /><small>{{ view.lastThrow }}</small></template
            ></span
          >
          <i class="pi pi-chevron-right" />
        </NuxtLink>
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--bp-text);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}
.open::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: 12px;
}
.open:focus-visible {
  outline: 0;
}
.open:focus-visible::after {
  outline: 2px solid var(--main-color);
}
small {
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 400;
}
.open .pi {
  font-size: 12px;
}
</style>
