<script setup lang="ts">
import { getWrappedYear, isWrappedSeason } from "@bipo/shared";

definePageMeta({ isGray: true });
usePageMeta(
  "Weck BiPo Open",
  "Ergebnisse, Liga, Turniere und Weltrangliste rund ums BiPo",
);

const HERO_PHOTO_COUNT = 12; // mehr als Kacheln, falls sich ein Foto nicht laden laesst
const GALLERY_PHOTO_COUNT = 60;

const api = useApi();
const { data: highlights } = await useAsyncData("home-highlights", () =>
  unwrap(api.highlights.get()),
);

// Einmal gewuerfelt: Server und Browser zeigen dasselbe, auch nach dem Eintragen eines Spiels
const now = useState("home-now", Date.now);
const orders = useState("home-orders", () =>
  Array.from({ length: 12 }, Math.random),
);
const photoIds = useState<string[]>("home-photos", () => []);
if (!photoIds.value.length)
  photoIds.value = await loadRandomPhotoIds(
    HERO_PHOTO_COUNT + GALLERY_PHOTO_COUNT,
  );

const startedAt = now.value;
const isApp = ref(false);
onMounted(() => {
  isApp.value = isInstalled();
});
const slides = computed(() =>
  (highlights.value ? getHomeSlides(highlights.value, startedAt) : [])
    .map((slide, index) => ({ slide, order: orders.value[index] ?? 1 }))
    .sort((a, b) => a.order - b.order)
    .map(({ slide }) => slide),
);
</script>

<template>
  <div class="home">
    <h1 class="visually-hidden">Weck BiPo Open</h1>
    <HomeHero
      v-if="slides.length"
      :slides="slides"
      :photo-ids="photoIds.slice(0, HERO_PHOTO_COUNT)"
    />
    <HomeLiveGames />
    <PushPrompt
      v-if="isApp"
      title="Benachrichtigungen einschalten"
      text="Erfahre sofort von neuen Spielen."
      storage-key="bp-push-prompt-home"
    />
    <HomeRegistrations
      v-if="highlights"
      :registrations="highlights.registrations"
    />
    <HomeRecentGames />
    <HomePlacesCard />
    <HomeWrapped
      v-if="isWrappedSeason(startedAt)"
      :year="getWrappedYear(startedAt)"
    />
    <HomePhotos :ids="photoIds.slice(HERO_PHOTO_COUNT)" />
  </div>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 36px;
  max-width: 1100px;
  margin: 0 auto;
  padding-top: 8px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@media (width <= 900px) {
  .home {
    gap: 28px;
    padding-top: 0;
  }
}
</style>
