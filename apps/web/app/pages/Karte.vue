<script setup lang="ts">
// Karte aller Spielorte im Vollbild. Die Liste unten (breit: links) zeigt alle Orte oder den gewaehlten
definePageMeta({ isGray: true });

const { data: places, error, refresh } = await usePlaces();
const played = computed(() => places.value.filter(({ games }) => games));
const gameCount = computed(() =>
  played.value.reduce((sum, { games }) => sum + games, 0),
);

// /Karte?ort=Stammhaus oder die Kennung des Ortes
const route = useRoute();
const selected = computed(() =>
  places.value.find(
    ({ id, name }) => id === route.query.ort || name === route.query.ort,
  ),
);
const content = useTemplateRef("content");
const isCollapsed = ref(false);
const select = (id: string | null) => {
  if (id === (selected.value?.id ?? null)) return;
  const place = places.value.find((place) => place.id === id);
  if (place) isCollapsed.value = false;
  content.value?.scrollTo(0, 0);
  void navigateTo(
    { query: place ? { ort: getPlaceKey(place, places.value) } : {} },
    { replace: true },
  );
};
usePageMeta(
  () =>
    selected.value
      ? `${getPlaceLabel(selected.value)}, BiPo Karte`
      : "BiPo Karte",
  () =>
    selected.value
      ? `${formatCount(selected.value.games, "Spiel", "Spiele")} an diesem Ort: beste Spieler und letzte Ergebnisse`
      : `${formatCount(gameCount.value, "Spiel", "Spiele")} an ${formatCount(played.value.length, "Ort", "Orten")}: Hier wird BiPo gespielt`,
  () => ({
    icon: "map",
    ...(selected.value && {
      kicker: "BiPo Karte",
      title: getPlaceLabel(selected.value),
    }),
  }),
);

// ─── Liste ein- und ausklappen ───
const SWIPE_PX = 30;
let swipeStart: number | null = null;
const onSwipeEnd = ({ clientY }: PointerEvent) => {
  const distance = swipeStart === null ? 0 : clientY - swipeStart;
  swipeStart = null;
  if (Math.abs(distance) > SWIPE_PX) isCollapsed.value = distance > 0;
};

// ─── Verdeckter Rand der Karte ───
const head = useTemplateRef("head");
const panel = useTemplateRef("panel");
const padding = ref({ top: 0, bottom: 0, left: 0, right: 0 });
const updatePadding = () => {
  const isWide = window.matchMedia("(width > 900px)").matches;
  padding.value = {
    top: head.value?.offsetHeight ?? 0,
    bottom: isWide ? 0 : (panel.value?.offsetHeight ?? 0),
    left: isWide ? (panel.value?.offsetWidth ?? 0) + 20 : 0,
    right: 0,
  };
};
let observer: ResizeObserver | undefined;
const isReady = ref(false);
onMounted(() => {
  updatePadding();
  isReady.value = true;
  observer = new ResizeObserver(updatePadding);
  observer.observe(panel.value!);
});
onBeforeUnmount(() => observer?.disconnect());

const map = useTemplateRef("map");
const { isBusy: isLocating, run } = useAction();
const locate = () =>
  run(async () => map.value?.showPosition(await getCurrentPosition()));
</script>

<template>
  <div class="map-page">
    <MapCanvas
      v-if="isReady"
      ref="map"
      class="map"
      :places="places"
      :selected-id="selected?.id ?? null"
      :padding="padding"
      @select="select"
    />
    <div ref="head" class="head"><PageHeader title="BiPo Karte" /></div>

    <div ref="panel" class="panel" :class="{ 'is-list': !selected }">
      <div class="tools">
        <a
          class="credit"
          href="https://www.esri.com"
          target="_blank"
          rel="noopener"
          >{{ MAP_CREDIT }}</a
        >
        <button
          type="button"
          class="locate"
          aria-label="Mein Standort"
          :disabled="isLocating"
          @click="locate"
        >
          <i
            class="pi"
            :class="isLocating ? 'pi-spin pi-spinner' : 'pi-compass'"
          />
        </button>
      </div>
      <div
        class="panel-head"
        @pointerdown="swipeStart = $event.clientY"
        @pointerup="onSwipeEnd"
      >
        <button
          type="button"
          class="handle"
          :aria-label="isCollapsed ? 'Ausklappen' : 'Einklappen'"
          :aria-expanded="!isCollapsed"
          @click="isCollapsed = !isCollapsed"
        >
          <span />
        </button>
        <div v-if="selected" class="title-row">
          <span class="pin"><i class="pi pi-map-marker" /></span>
          <div class="title">
            <h2>{{ getPlaceLabel(selected) }}</h2>
            <p v-if="selected.address" class="muted">{{ selected.address }}</p>
          </div>
          <button
            type="button"
            class="close"
            aria-label="Schließen"
            @click="select(null)"
          >
            <i class="pi pi-times" />
          </button>
        </div>
        <div v-else class="list-head">
          <h2>Top-Orte</h2>
          <span v-if="played.length" class="muted"
            >{{ formatCount(gameCount, "Spiel", "Spiele") }} ·
            {{ formatCount(played.length, "Ort", "Orte") }}</span
          >
        </div>
      </div>

      <div v-show="!isCollapsed" ref="content" class="content">
        <MapPlaceDetails
          v-if="selected"
          :key="selected.id"
          :place="selected"
          @changed="refresh()"
        />
        <p v-else-if="error" class="bp-empty">
          Die Orte konnten nicht geladen werden.
        </p>
        <template v-else>
          <button
            v-for="(place, index) in places"
            :key="place.id"
            type="button"
            class="row"
            @click="select(place.id)"
          >
            <span class="rank">{{ place.games ? index + 1 : "" }}</span>
            <b class="name">{{ getPlaceLabel(place) }}</b>
            <span class="bar"
              ><span
                :style="{
                  width: `${(place.games / Math.max(1, places[0]!.games)) * 100}%`,
                }"
            /></span>
            <b class="count">{{ place.games.toLocaleString("de-DE") }}</b>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-page {
  position: fixed;
  z-index: 5;
  inset: var(--app-header-height) 0 0;
  overflow: hidden;
  color: var(--bp-text-strong);
}
.map {
  position: absolute;
  inset: 0;
}
.head {
  position: absolute;
  z-index: 1;
  top: 0;
  right: 0;
  left: 0;
  padding: 16px 16px 10px;
  background: var(--page-gray);
}
.head .PageHeader {
  margin: 0;
}
.panel {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  max-height: 58%;
  border-radius: 20px 20px 0 0;
  background: var(--bp-surface);
  box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.25);
}
.tools {
  position: absolute;
  right: 0;
  bottom: 100%;
  left: 0;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  padding: 10px;
  pointer-events: none;
}
.tools > * {
  pointer-events: auto;
}
.credit {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.45);
  color: white;
  font-size: 10px;
  text-decoration: none;
}
.locate {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: var(--bp-surface);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
  color: var(--bp-text-strong);
}
.panel-head {
  flex-shrink: 0;
  padding: 0 14px 10px;
  touch-action: none;
}
.handle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 22px;
  padding: 0;
  border: 0;
  background: none;
}
.handle span {
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: var(--bp-border-strong);
}
h2 {
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.muted {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.list-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.title {
  flex: 1;
  min-width: 0;
}
.pin {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--bp-primary-weak);
  color: var(--main-color);
  font-size: 18px;
}
.close {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--bp-fill);
  color: var(--bp-text-strong);
}
.content {
  padding: 0 14px 14px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-size: 14px;
  text-align: left;
}
.rank {
  width: 16px;
  color: var(--bp-text-muted);
}
.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.bar {
  width: 30%;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--bp-fill);
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--main-color);
}
.count {
  min-width: 34px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
@media (width <= 900px) {
  .map-page {
    bottom: calc(var(--app-bottom-nav-height) + env(safe-area-inset-bottom));
  }
  /* Uebersicht: mehr Platz fuer die Karte, die Liste scrollt */
  .is-list {
    max-height: 36%;
  }
}
@media (width > 900px) {
  .panel {
    top: 80px;
    right: auto;
    bottom: auto;
    left: 16px;
    width: 388px;
    max-height: calc(100% - 140px);
    border-radius: 20px;
  }
  .content {
    border-radius: 0 0 20px 20px;
  }
  .tools {
    position: fixed;
    bottom: 0;
    left: auto;
  }
  .handle {
    height: 14px;
    visibility: hidden;
  }
}
</style>
