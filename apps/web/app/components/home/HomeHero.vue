<script setup lang="ts">
// Grosse Kacheln zum Durchblaettern, jede vor einem zufaelligen Turnierfoto.
// Weiter geht es, sobald der Fortschrittsbalken voll ist (animationend)
const props = defineProps<{ slides: HomeSlide[]; photoIds: string[] }>();
const DURATION_MS = 7000;

const activeKey = ref(props.slides[0]?.key);
const activeIndex = computed(() =>
  Math.max(
    0,
    props.slides.findIndex(({ key }) => key === activeKey.value),
  ),
);
const active = computed(() => props.slides[activeIndex.value]);
const go = (step: number) => {
  activeKey.value = props.slides.at(
    (activeIndex.value + step) % props.slides.length,
  )?.key;
};

// Das naechste Foto laedt schon im Hintergrund, die uebrigen erst, wenn sie dran sind
const photos = ref(
  Object.fromEntries(
    props.slides.map(({ key }, index) => [key, props.photoIds[index]]),
  ),
);
const loaded = ref(new Set([activeKey.value]));
onMounted(() =>
  watch(
    activeIndex,
    (index) =>
      [index, index + 1].forEach((position) =>
        loaded.value.add(props.slides[position % props.slides.length]?.key),
      ),
    { immediate: true },
  ),
);
let spareIndex = props.slides.length;
const replacePhoto = (key: string) => {
  photos.value[key] = props.photoIds[spareIndex++];
};
// Scheitert das erste Foto, bevor die Seite bereit ist, kommt kein error-Ereignis mehr an
const root = useTemplateRef("root");
onMounted(() => {
  const image = root.value?.querySelector<HTMLImageElement>(".photo");
  if (image?.complete && !image.naturalWidth && activeKey.value)
    replacePhoto(activeKey.value);
});

const isHovered = ref(false);
const isTouched = ref(false);
const { touchstart, touchend } = useSwipe((direction) => go(direction));
const onTouchStart = (event: TouchEvent) => {
  isTouched.value = true;
  touchstart(event);
};
const onTouchEnd = (event: TouchEvent) => {
  isTouched.value = false;
  touchend(event);
};
</script>

<template>
  <section
    v-if="active"
    ref="root"
    class="HomeHero"
    :class="{ 'is-paused': isHovered || isTouched }"
    aria-roledescription="Karussell"
    aria-label="Aktuelles"
    @pointerenter="isHovered = $event.pointerType === 'mouse'"
    @pointerleave="isHovered = false"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
    @touchcancel.passive="isTouched = false"
  >
    <template v-for="{ key } in slides" :key="key">
      <img
        v-if="loaded.has(key) && photos[key]"
        :src="getPhotoUrl(photos[key], 1600)"
        alt=""
        class="photo"
        :class="{ 'is-active': key === active.key }"
        referrerpolicy="no-referrer"
        draggable="false"
        @error="replacePhoto(key)"
      />
    </template>
    <div class="shade" />

    <div v-if="slides.length > 1" class="segments">
      <button
        v-for="({ key, kicker }, index) in slides"
        :key="key"
        type="button"
        :aria-label="kicker"
        :aria-current="key === active.key"
        @click="activeKey = key"
      >
        <span class="track"
          ><span
            class="fill"
            :class="{
              'is-done': index < activeIndex,
              'is-active': index === activeIndex,
            }"
            :style="{ animationDuration: `${DURATION_MS}ms` }"
            @animationend="go(1)"
        /></span>
      </button>
    </div>
    <Transition name="content" mode="out-in"
      ><HomeHeroSlide :key="active.key" :slide="active" class="content"
    /></Transition>
  </section>
</template>

<style scoped>
.HomeHero {
  position: relative;
  isolation: isolate;
  height: 460px;
  overflow: hidden;
  border-radius: 20px;
  background: linear-gradient(135deg, #4a2a31 0%, #1f3a44 100%);
  user-select: none;
  touch-action: pan-y;
}
.photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(3px);
  opacity: 0;
  transform: scale(1.05); /* die weichen Raender liegen ausserhalb */
  transition: opacity 0.8s ease;
}
.photo.is-active {
  opacity: 1;
}
.shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.45) 0%,
    rgba(0, 0, 0, 0.1) 25%,
    rgba(0, 0, 0, 0.35) 55%,
    rgba(0, 0, 0, 0.85) 100%
  );
}
.segments {
  position: absolute;
  z-index: 2;
  top: 6px;
  right: 16px;
  left: 16px;
  display: flex;
  gap: 6px;
}
.segments button {
  flex: 1;
  padding: 10px 0;
  border: 0;
  background: none;
}
.track {
  display: block;
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.35);
}
.fill {
  display: block;
  height: 100%;
  background: white;
  transform: scaleX(0);
  transform-origin: left;
}
.fill.is-done {
  transform: none;
}
.fill.is-active {
  animation: fill linear forwards;
}
.is-paused .fill {
  animation-play-state: paused;
}
@keyframes fill {
  to {
    transform: none;
  }
}
.content {
  position: absolute;
  z-index: 1;
  right: 0;
  bottom: 0;
  left: 0;
  max-width: 680px;
  padding: 32px 36px;
}
.content-enter-active,
.content-leave-active {
  transition:
    opacity 0.35s ease,
    transform 0.35s ease;
}
.content-enter-from {
  opacity: 0;
  transform: translateY(10px);
}
.content-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
/* Wer keine Bewegung moechte, blaettert selbst */
@media (prefers-reduced-motion: reduce) {
  .photo,
  .content-enter-active,
  .content-leave-active {
    transition: none;
  }
  .fill.is-active {
    animation: none;
    transform: none;
  }
}
@media (width <= 900px) {
  .HomeHero {
    height: 400px;
    border-radius: 18px;
  }
  .content {
    padding: 20px 16px;
  }
}
</style>
