<script setup lang="ts">
const props = defineProps<{ slug: string; name: string }>();
const poster = getPoster(props.slug);
const PAGE_SIZE = 20;

const ids = shallowRef<string[]>();
const shownCount = ref(PAGE_SIZE);
const openIndex = ref<number>();

// Hoch- und Querformat fuellen im Raster unterschiedlich viele Felder
const spans = ref<
  Record<string, { gridRowEnd: string; gridColumnEnd: string }>
>({});
const setSpan = (id: string, event: Event) => {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement;
  spans.value[id] = {
    gridRowEnd: `span ${naturalHeight > 500 ? 3 : naturalHeight > 350 ? 2 : 1}`,
    gridColumnEnd: `span ${naturalWidth > 900 ? 3 : 1}`,
  };
};
// Das Panorama von 2024 braucht mehr Pixel
const PANORAMA_ID = "1W5chqvZUks8OSy2e3_pxTv1uWFBJZ8WV";
const getThumbnail = (id: string) =>
  getPhotoUrl(id, id === PANORAMA_ID ? 1000 : 500);

const end = useTemplateRef("end");
let observer: IntersectionObserver | undefined;
onMounted(async () => {
  ids.value = await loadPhotoIds(props.slug);
  await nextTick();
  // Weitere Fotos, sobald das Ende naeher kommt
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting || shownCount.value >= ids.value!.length)
        return;
      shownCount.value += PAGE_SIZE;
      // Neu beobachten: Bleibt das Ende im Blick, meldet es sich sonst nicht nochmal
      observer!.unobserve(end.value!);
      requestAnimationFrame(() => end.value && observer?.observe(end.value));
    },
    { rootMargin: "1000px" },
  );
  if (end.value) observer.observe(end.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div class="TournamentPhotos">
    <p v-if="hasPhotographer(slug)" class="credit">
      Ein großes Dankeschön an Patrik Finger, der als Fotograf dabei war. Folgt
      ihm gerne auf Instagram:
      <a
        href="https://www.instagram.com/fingerontrigger"
        target="_blank"
        rel="noopener"
        >@fingerontrigger</a
      >
    </p>
    <img
      v-if="poster"
      :src="poster"
      :alt="`Plakat ${name}`"
      class="poster"
      loading="lazy"
    />
    <div class="gallery">
      <button
        v-for="(id, index) in ids?.slice(0, shownCount)"
        :key="id"
        type="button"
        :style="spans[id]"
        :aria-label="`Foto ${index + 1} groß anzeigen`"
        @click="openIndex = index"
      >
        <img
          :src="getThumbnail(id)"
          alt=""
          loading="lazy"
          referrerpolicy="no-referrer"
          @load="setSpan(id, $event)"
        />
      </button>
    </div>
    <div ref="end" />
    <PhotoViewer
      v-if="ids && openIndex !== undefined"
      :ids="ids"
      :start-index="openIndex"
      @close="openIndex = undefined"
    />
  </div>
</template>

<style scoped>
.TournamentPhotos {
  padding-top: 16px;
}
.credit {
  margin-bottom: 20px;
  text-align: center;
}
.poster {
  display: block;
  width: 60%;
  max-width: 320px;
  margin: 0 auto 20px;
  border-radius: 12px;
}
.gallery {
  display: grid;
  grid-auto-flow: dense;
  grid-auto-rows: 250px;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 2px;
}
.gallery button {
  padding: 0;
  border: 0;
  background: var(--bp-fill);
  cursor: zoom-in;
}
.gallery img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
@media (width <= 900px) {
  .gallery {
    grid-auto-rows: 110px;
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
