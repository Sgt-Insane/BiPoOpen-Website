<script setup lang="ts">
import { getWrappedYear, type WrappedPlayer } from "@bipo/shared";
import type { Component } from "vue";
import {
  WrappedFriends,
  WrappedIntro,
  WrappedLeague,
  WrappedName,
  WrappedNumbers,
  WrappedRanking,
  WrappedRecords,
  WrappedShare,
  WrappedTournament,
  WrappedType,
  WrappedYou,
} from "#components";

// Jahresrueckblick als Folien ueber den ganzen Bildschirm. Gestaltet auf 390 x 844, die Buehne wird passend skaliert
definePageMeta({ layout: false });
const api = useApi();
const wrappedYear = useState("wrapped-year", () => getWrappedYear(Date.now()));
const { data: slidesData, error } = await useAsyncData("wrapped", () =>
  unwrap(api.wrapped({ year: wrappedYear.value }).get()),
);
if (!slidesData.value)
  throw createError({
    status: 500,
    message: error.value?.message ?? "Wrapped konnte nicht geladen werden",
    fatal: true,
  });
const slides = computed(() => slidesData.value!);
const year = computed(() => slides.value.year);
usePageMeta(
  () => `BiPo Wrapped ${year.value}`,
  "Ein Jahr Becher, Bomben und nackte Meilen: dein Jahresrückblick",
  { icon: "wrapped" },
);

const player = shallowRef<WrappedPlayer>();
const choose = async (slug: string) => {
  player.value = await unwrap(
    api.wrapped({ year: year.value })({ slug }).get(),
  );
};

// ─── Folien ───
// Ohne tap blaettern nur die Knoepfe und Wischen
type Slide = {
  key: string;
  component: Component;
  background: string;
  isLight?: boolean;
  tap?: boolean;
};
const NAVY = "#0C1E47";
const list = computed<Slide[]>(() => [
  {
    key: "intro",
    component: WrappedIntro,
    background: `linear-gradient(165deg, #F25C6B 0%, #C93848 45%, ${NAVY} 100%)`,
    tap: false,
  },
  {
    key: "numbers",
    component: WrappedNumbers,
    background: `linear-gradient(180deg, ${NAVY} 0%, #1A2F63 100%)`,
  },
  ...(slides.value.tournament
    ? [
        {
          key: "tournament",
          component: WrappedTournament,
          background: `linear-gradient(180deg, #2E2A5C 0%, ${NAVY} 100%)`,
        },
      ]
    : []),
  ...(slides.value.league
    ? [
        {
          key: "league",
          component: WrappedLeague,
          background: `linear-gradient(180deg, #14405A 0%, ${NAVY} 100%)`,
        },
      ]
    : []),
  ...(slides.value.ranking
    ? [
        {
          key: "ranking",
          component: WrappedRanking,
          background: `linear-gradient(180deg, #3D2152 0%, ${NAVY} 100%)`,
        },
      ]
    : []),
  {
    key: "records",
    component: WrappedRecords,
    background: `linear-gradient(180deg, #23366E 0%, ${NAVY} 100%)`,
  },
  {
    key: "name",
    component: WrappedName,
    background: "#F6F7F9",
    isLight: true,
    tap: false,
  },
  ...(player.value
    ? [
        {
          key: "you",
          component: WrappedYou,
          background: `linear-gradient(180deg, #13265A 0%, ${NAVY} 100%)`,
        },
        {
          key: "friends",
          component: WrappedFriends,
          background: `linear-gradient(180deg, ${NAVY} 0%, #1A2F63 100%)`,
        },
        ...(player.value.type
          ? [
              {
                key: "type",
                component: WrappedType,
                background: `radial-gradient(120% 80% at 50% 30%, #1E5A44 0%, ${NAVY} 72%)`,
              },
            ]
          : []),
        {
          key: "share",
          component: WrappedShare,
          background: "#101318",
          tap: false,
        },
      ]
    : []),
]);
const index = ref(0);
const direction = ref(1);
const activeSlide = computed(() => list.value[index.value]!);
const go = (step: number) => {
  const target = index.value + step;
  if (!list.value[target]) return;
  direction.value = step;
  index.value = target;
};
const restart = () => {
  direction.value = -1;
  index.value = 0;
};
provide(WRAPPED_CONTEXT, {
  year,
  slides,
  player,
  choose,
  next: () => go(1),
  restart,
});

const router = useRouter();
// Direkt aufgerufener Link: ohne Vorgaenger zur Startseite
const close = () =>
  window.history.state?.back ? router.back() : navigateTo("/");

// ─── Groesse ───
const STAGE_WIDTH = 390,
  STAGE_HEIGHT = 844;
const frame = useTemplateRef("frame");
const scale = ref<number>(); // leer: Der Server kennt den Bildschirm nicht
let observer: ResizeObserver | undefined;
const updateScale = () => {
  const { paddingLeft, paddingRight, paddingTop, paddingBottom } =
    getComputedStyle(frame.value!);
  const width =
    frame.value!.clientWidth -
    parseFloat(paddingLeft) -
    parseFloat(paddingRight);
  const height =
    frame.value!.clientHeight -
    parseFloat(paddingTop) -
    parseFloat(paddingBottom);
  scale.value = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
};

// ─── Bedienung: Tippen, Wischen (nach unten schliesst), Pfeiltasten ───
const SWIPE_DISTANCE = 50;
let start: { x: number; y: number } | null = null;
let hasSwiped = false;
const onPointerDown = ({ clientX, clientY }: PointerEvent) => {
  start = { x: clientX, y: clientY };
  hasSwiped = false;
};
const onPointerUp = ({ clientX, clientY }: PointerEvent) => {
  if (!start) return;
  const x = clientX - start.x,
    y = clientY - start.y;
  start = null;
  if (Math.abs(x) > SWIPE_DISTANCE && Math.abs(x) > Math.abs(y)) {
    hasSwiped = true;
    go(x < 0 ? 1 : -1);
  } else if (y > SWIPE_DISTANCE * 2 && y > Math.abs(x)) {
    hasSwiped = true;
    void close();
  }
};
// Nach dem Wischen kommt noch ein Klick auf die Tippflaeche an
const onTap = (step: number) => {
  if (!hasSwiped) go(step);
  hasSwiped = false;
};
const onKeydown = ({ key, target }: KeyboardEvent) => {
  if (target instanceof HTMLInputElement) return;
  if (key === "ArrowRight") go(1);
  else if (key === "ArrowLeft") go(-1);
  else if (key === "Escape") void close();
};

onMounted(() => {
  markWrappedSeen();
  window.addEventListener("keydown", onKeydown);
  updateScale();
  observer = new ResizeObserver(updateScale);
  observer.observe(frame.value!);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  observer?.disconnect();
});
</script>

<template>
  <main class="Wrapped">
    <div
      ref="frame"
      class="wr-frame"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="start = null"
    >
      <TransitionGroup name="wr-bg"
        ><div
          :key="activeSlide.key"
          class="wr-bg"
          :style="{ background: activeSlide.background }"
      /></TransitionGroup>
      <div
        class="wr-stage"
        :class="{ 'wr-stage--light': activeSlide.isLight }"
        :style="
          scale
            ? { transform: `translate(-50%, -50%) scale(${scale})` }
            : { visibility: 'hidden' }
        "
      >
        <div class="wr-top">
          <div class="wr-progress" aria-hidden="true">
            <span
              v-for="(slide, position) in list"
              :key="slide.key"
              class="wr-progress-segment"
              :class="{ 'wr-progress-segment--done': position <= index }"
            />
          </div>
          <div class="wr-head">
            <span class="wr-brand"
              ><img src="/favicon.png" alt="" class="wr-logo" />BiPo Wrapped
              {{ year }}</span
            >
            <button
              type="button"
              class="wr-close"
              aria-label="Wrapped schließen"
              @click="close"
            >
              ✕
            </button>
          </div>
        </div>
        <template v-if="activeSlide.tap !== false">
          <button
            type="button"
            class="wr-tap wr-tap--prev"
            aria-label="Zurück"
            @click="onTap(-1)"
          />
          <button
            type="button"
            class="wr-tap wr-tap--next"
            aria-label="Weiter"
            @click="onTap(1)"
          />
        </template>
        <Transition :name="direction > 0 ? 'wr-next' : 'wr-prev'">
          <div :key="activeSlide.key" class="wr-slide" aria-live="polite">
            <component :is="activeSlide.component" />
          </div>
        </Transition>
      </div>
    </div>
  </main>
</template>

<style scoped>
.Wrapped {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #070f24;
}

/* Handy: ganzer Bildschirm. Groessere Bildschirme: Story-Format in der Mitte */
.wr-frame {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow: hidden;
  padding: env(safe-area-inset-top) env(safe-area-inset-right)
    env(safe-area-inset-bottom) env(safe-area-inset-left);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
@media (min-width: 600px) {
  .wr-frame {
    width: min(440px, calc((100dvh - 48px) * 390 / 844));
    height: min(952px, calc(100dvh - 48px));
    border-radius: 24px;
    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5);
  }
}

.wr-bg {
  position: absolute;
  inset: 0;
}
.wr-bg-enter-active,
.wr-bg-leave-active {
  transition: opacity 0.45s ease;
}
.wr-bg-enter-from,
.wr-bg-leave-to {
  opacity: 0;
}

.wr-stage {
  position: absolute;
  top: calc(50% + (env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 2);
  left: 50%;
  width: 390px;
  height: 844px;
  color: #ffffff;
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    Roboto,
    sans-serif;
  transform-origin: center;
}

.wr-top {
  position: absolute;
  top: 12px;
  right: 12px;
  left: 12px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wr-progress {
  display: flex;
  gap: 4px;
}
.wr-progress-segment {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.28);
  transition: background-color 0.3s ease;
}
.wr-progress-segment--done {
  background: rgba(255, 255, 255, 0.95);
}
.wr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
}
.wr-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 800;
}
/* BiPo-Open-Logo (quadratisches Bild mit Rand oben und unten) */
.wr-logo {
  width: 32px;
  height: 32px;
  margin: -6px -2px -6px -4px;
  object-fit: contain;
}
.wr-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-right: -12px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 20px;
  opacity: 0.85;
  cursor: pointer;
}

/* Helle Folie (Name eingeben): dunkle Kopfzeile */
.wr-stage--light {
  color: #1f2328;

  .wr-progress-segment {
    background: rgba(31, 35, 40, 0.28);
  }
  .wr-progress-segment--done {
    background: rgba(31, 35, 40, 0.95);
  }
}

.wr-tap {
  position: absolute;
  top: 70px;
  bottom: 120px;
  z-index: 3;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.wr-tap--prev {
  left: 0;
  width: 30%;
}
.wr-tap--next {
  right: 0;
  width: 70%;
}

.wr-slide {
  position: absolute;
  inset: 0;
  z-index: 2;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 78px 22px 34px;
}

/* Folienwechsel: neue Folie kommt aus der Blaetterrichtung */
.wr-next-enter-active,
.wr-next-leave-active,
.wr-prev-enter-active,
.wr-prev-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s ease;
}
.wr-next-enter-from,
.wr-prev-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
.wr-next-leave-to,
.wr-prev-enter-from {
  opacity: 0;
  transform: translateX(-24px);
}

@media (prefers-reduced-motion: reduce) {
  .wr-next-enter-from,
  .wr-next-leave-to,
  .wr-prev-enter-from,
  .wr-prev-leave-to {
    transform: none;
  }
}
</style>

<style>
/* Bausteine aller Folien (wie im Design: .big, .kick, .tile, .btn und die Einblend-Animationen a1-a5).
   :where() = ohne Gewicht, die Stile der einzelnen Folien gehen immer vor */
:where(.Wrapped) {
  .wr-big {
    font-weight: 900;
    letter-spacing: -0.5px;
    line-height: 0.95;
  }
  .wr-kick {
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 1.4px;
  }
  .wr-tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 14px;
    border-radius: 18px;
  }
  .wr-btn {
    box-sizing: border-box;
    margin: 0;
    padding: 0 18px;
    border: none;
    background: transparent;
    color: inherit;
    font-family: inherit;
    text-decoration: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 52px;
    border-radius: 26px;
    font-size: 16px;
    font-weight: 800;
    cursor: pointer;
  }
  .wr-btn:focus-visible {
    outline: 3px solid #51c4eb;
    outline-offset: 2px;
  }
  .wr-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .wr-label {
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 1.2px;
    opacity: 0.65;
  }
  .wr-note {
    font-size: 11.5px;
    opacity: 0.55;
  }
  .wr-a1 {
    animation: wr-up 0.5s 0.1s both;
  }
  .wr-a2 {
    animation: wr-up 0.5s 0.3s both;
  }
  .wr-a3 {
    animation: wr-up 0.5s 0.5s both;
  }
  .wr-a4 {
    animation: wr-up 0.5s 0.7s both;
  }
  .wr-a5 {
    animation: wr-up 0.5s 0.9s both;
  }
}
@keyframes wr-up {
  from {
    transform: translateY(18px);
    opacity: 0;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  :where(.Wrapped) :is(.wr-a1, .wr-a2, .wr-a3, .wr-a4, .wr-a5) {
    animation: none;
  }
}
</style>
