<script setup lang="ts">
// Fotos ueber den ganzen Bildschirm. Wischen macht der Browser selbst, geladen wird nur, was gleich zu sehen ist
const props = defineProps<{ ids: string[]; startIndex: number }>();
const emit = defineEmits<{ close: [] }>();

const strip = useTemplateRef("strip");
const index = ref(props.startIndex);
const WIDTH = 1600;
const show = (newIndex: number, behavior: ScrollBehavior = "smooth") => {
  if (strip.value && props.ids[newIndex])
    strip.value.scrollTo({
      left: newIndex * strip.value.clientWidth,
      behavior,
    });
};
const onScroll = () => {
  if (strip.value)
    index.value = Math.round(strip.value.scrollLeft / strip.value.clientWidth);
};
const onResize = () => show(index.value, "instant");
const onKeydown = ({ key }: KeyboardEvent) => {
  if (key === "Escape") emit("close");
  if (key === "ArrowRight") show(index.value + 1);
  if (key === "ArrowLeft") show(index.value - 1);
};
onMounted(() => {
  show(props.startIndex, "instant");
  document.documentElement.style.overflow = "hidden";
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", onResize);
});
onBeforeUnmount(() => {
  document.documentElement.style.overflow = "";
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", onResize);
});
</script>

<template>
  <Teleport to="body">
    <div class="PhotoViewer" role="dialog" aria-modal="true" aria-label="Fotos">
      <div ref="strip" class="strip" @scroll.passive="onScroll">
        <div v-for="(id, position) in ids" :key="id" class="slide">
          <img
            v-if="Math.abs(position - index) <= 1"
            :src="getPhotoUrl(id, WIDTH)"
            :alt="`Foto ${position + 1}`"
            referrerpolicy="no-referrer"
          />
        </div>
      </div>
      <span class="count">{{ index + 1 }} / {{ ids.length }}</span>
      <button
        type="button"
        class="close"
        aria-label="Schließen"
        @click="emit('close')"
      >
        <i class="pi pi-times" />
      </button>
      <button
        v-if="index"
        type="button"
        class="previous"
        aria-label="Vorheriges Foto"
        @click="show(index - 1)"
      >
        <i class="pi pi-chevron-left" />
      </button>
      <button
        v-if="index < ids.length - 1"
        type="button"
        class="next"
        aria-label="Nächstes Foto"
        @click="show(index + 1)"
      >
        <i class="pi pi-chevron-right" />
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.PhotoViewer {
  position: fixed;
  z-index: 2000;
  inset: 0;
  background: rgba(0, 0, 0, 0.92);
  color: white;
}
.strip {
  display: flex;
  height: 100%;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
.slide {
  display: flex;
  flex: 0 0 100%;
  align-items: center;
  justify-content: center;
  padding: 56px 8px 16px;
  scroll-snap-align: center;
  scroll-snap-stop: always;
}
.slide img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.count {
  position: absolute;
  top: 16px;
  left: 16px;
  font-weight: 700;
}
button {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  color: white;
}
.close {
  top: 6px;
  right: 8px;
}
.previous,
.next {
  top: calc(50% - 22px);
}
.previous {
  left: 8px;
}
.next {
  right: 8px;
}
/* Mit dem Finger wird gewischt */
@media (hover: none) {
  .previous,
  .next {
    display: none;
  }
}
</style>
