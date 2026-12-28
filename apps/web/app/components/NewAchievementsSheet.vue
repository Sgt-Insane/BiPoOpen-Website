<script setup lang="ts">
// Was durch das eingetragene Spiel neu erreicht wurde, eins nach dem anderen
const { shown } = useNewAchievements();

const CONFETTI_COLORS = ["#EA5160", "#61C3D9", "#E3A92B", "#4CAF7A", "#3B4A6B"];
const CONFETTI_COUNT = 22;

const isOpen = ref(false);
const index = ref(0);
watch(shown, () => {
  index.value = 0;
  isOpen.value = shown.value.length > 0;
});
const current = computed(() =>
  shown.value[index.value]
    ? getNewAchievementView(shown.value[index.value]!)
    : null,
);
const next = () => {
  if (index.value < shown.value.length - 1) index.value++;
  else isOpen.value = false;
};

// Fuer jeden Erfolg neu verteilt
const createConfetti = () =>
  Array.from({ length: CONFETTI_COUNT }, (_, piece) => ({
    left: `${Math.random() * 100}%`,
    background: CONFETTI_COLORS[piece % CONFETTI_COLORS.length],
    animationDelay: `${Math.random() * 0.5}s`,
    animationDuration: `${2 + Math.random() * 1.2}s`,
    "--fall": `${70 + Math.random() * 90}px`,
    "--drift": `${(Math.random() - 0.5) * 50}px`,
    "--rotate-start": `${Math.random() * 360}deg`,
    "--rotate": `${(Math.random() - 0.5) * 720}deg`,
  }));
const confetti = shallowRef<ReturnType<typeof createConfetti>>([]);
watch([isOpen, index], () => {
  confetti.value = createConfetti();
});
</script>

<template>
  <BottomSheet v-model:visible="isOpen" fit :closable="false">
    <template #header>
      <div class="head">
        <div :key="index" class="confetti" aria-hidden="true">
          <span v-for="(piece, key) in confetti" :key="key" :style="piece" />
        </div>
        <span class="saved"><i class="pi pi-check" /> Spiel eingetragen</span>
      </div>
    </template>
    <div
      v-if="current"
      :key="index"
      class="NewAchievements"
      :class="`is-${current.group}`"
    >
      <span class="icon" aria-hidden="true">{{ current.emoji }}</span>
      <span class="kicker"
        >Neuer Erfolg{{
          shown.length > 1 ? ` · ${index + 1} / ${shown.length}` : ""
        }}</span
      >
      <h2>{{ current.title }}</h2>
      <p>
        {{ current.text[0] }}<b>{{ current.text[1] }}</b
        >{{ current.text[2] }}<br />Ab jetzt im Profil zu sehen.
      </p>
      <button
        type="button"
        class="bp-btn bp-btn--primary bp-btn--wide"
        @click="next"
      >
        Weiter
      </button>
    </div>
  </BottomSheet>
</template>

<style scoped>
.head {
  position: relative;
  display: flex;
  justify-content: center;
  width: 100%;
}
.saved {
  position: relative;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--bp-success-weak);
  color: var(--bp-success-strong);
  font-size: 13px;
  font-weight: 700;
}
.saved .pi {
  font-size: 11px;
}
/* Faellt vom Griff des Fensters ueber die ganze Breite */
.confetti {
  position: absolute;
  inset: -24px -1.25rem auto;
  height: 180px;
  overflow: hidden;
  pointer-events: none;
}
.confetti span {
  position: absolute;
  top: 0;
  width: 10px;
  height: 5px;
  border-radius: 2px;
  opacity: 0;
  animation: confetti-fall ease-out both;
}
@keyframes confetti-fall {
  0% {
    transform: translate(0, -12px) rotate(var(--rotate-start));
    opacity: 0;
  }
  10%,
  75% {
    opacity: 1;
  }
  100% {
    transform: translate(var(--drift), var(--fall)) rotate(var(--rotate));
    opacity: 0;
  }
}
.NewAchievements {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 12px;
  text-align: center;
}
.is-title {
  --tone: var(--bp-gold);
  --ring: var(--bp-gold-weak);
  --fill: linear-gradient(160deg, #f6cf6b, #e3a92b);
}
.is-record {
  --tone: var(--bp-violet);
  --ring: var(--bp-violet-weak);
  --fill: linear-gradient(160deg, #a48df0, #6d4fd0);
}
.is-milestone {
  --tone: var(--bp-secondary-text);
  --ring: var(--secondary-color-weak);
  --fill: linear-gradient(160deg, #7fd6ea, #36afc8);
}
.is-performance {
  --tone: var(--bp-primary-text);
  --ring: var(--bp-primary-weak);
  --fill: linear-gradient(160deg, #f58a95, #ea5160);
}
.icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 104px;
  height: 104px;
  margin-bottom: 22px;
  border-radius: 50%;
  background: var(--fill);
  box-shadow: 0 0 0 10px var(--ring);
  font-size: 48px;
  animation: pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}
@keyframes pop {
  from {
    transform: scale(0.5);
    opacity: 0;
  }
}
.kicker {
  color: var(--tone);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
h2 {
  margin: 10px 0 0;
  color: var(--bp-text-strong);
  font-size: 26px;
  font-weight: 800;
  line-height: 1.2;
}
p {
  margin: 12px 0 32px;
  color: var(--bp-text-secondary);
  font-size: 15px;
  line-height: 1.5;
}
b {
  color: var(--bp-text-strong);
}
@media (prefers-reduced-motion: reduce) {
  .icon {
    animation: none;
  }
  .confetti span {
    opacity: 1;
    animation: none;
    transform: translate(var(--drift), calc(var(--fall) * 0.5))
      rotate(var(--rotate));
  }
}
</style>
