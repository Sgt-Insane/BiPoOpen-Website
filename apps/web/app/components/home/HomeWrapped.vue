<script setup lang="ts">
// Einstieg in den Jahresrueckblick
defineProps<{ year: number }>();
const hasSeen = ref(false);
onMounted(() => {
  hasSeen.value = hasSeenWrapped();
});
</script>

<template>
  <NuxtLink to="/Wrapped" class="HomeWrapped">
    <span class="hwb-shine" aria-hidden="true"></span>

    <!-- Becher-Pyramide aus dem Wrapped-Intro, die Becher ploppen nacheinander auf -->
    <span class="hwb-cups" aria-hidden="true">
      <span
        v-for="(row, rowIndex) in WRAPPED_CUPS"
        :key="rowIndex"
        class="hwb-cup-row"
      >
        <span
          v-for="(color, cupIndex) in row"
          :key="cupIndex"
          class="hwb-cup"
          :style="{
            background: color,
            animationDelay: `${(rowIndex * 3 + cupIndex) * 90}ms`,
          }"
        ></span>
      </span>
    </span>

    <span class="hwb-text">
      <span class="hwb-kicker">{{
        hasSeen ? "Dein Jahresrückblick" : "Neu · Dein Jahresrückblick"
      }}</span>
      <span class="hwb-title"
        >BiPo Wrapped <span class="hwb-year">{{ year }}</span></span
      >
      <span class="hwb-sub"
        >Becher, Bomben und nackte Meilen: dein Jahr am Tisch.</span
      >
    </span>

    <span class="hwb-cta">
      {{ hasSeen ? "Nochmal ansehen" : "Ansehen" }}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </span>
  </NuxtLink>
</template>

<style scoped>
.HomeWrapped {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
  overflow: hidden;
  padding: 18px 20px;
  border-radius: 20px;
  background: linear-gradient(
    120deg,
    #f25c6b 0%,
    #c93848 35%,
    #0c1e47 70%,
    #c93848 100%
  );
  background-size: 220% 220%;
  box-shadow: 0 10px 28px rgba(201, 56, 72, 0.28);
  color: #ffffff;
  text-decoration: none;
  isolation: isolate;
  animation: hwb-flow 9s ease-in-out infinite alternate;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}
.HomeWrapped:hover {
  color: #ffffff;
  transform: translateY(-2px);
  box-shadow: 0 14px 34px rgba(201, 56, 72, 0.36);
}
.HomeWrapped:active {
  transform: scale(0.985);
}
.HomeWrapped:focus-visible {
  outline: 3px solid #51c4eb;
  outline-offset: 3px;
}

/* Lichtstreifen, der regelmaessig ueber die Karte laeuft */
.hwb-shine {
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(
    105deg,
    transparent 35%,
    rgba(255, 255, 255, 0.22) 50%,
    transparent 65%
  );
  transform: translateX(-100%);
  animation: hwb-shine 4.5s ease-in-out 1s infinite;
}

.hwb-cups {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  gap: 3px;
}
.hwb-cup-row {
  display: flex;
  gap: 3px;
}
.hwb-cup {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.15);
  animation: hwb-pop 3.2s ease-in-out infinite;
}

.hwb-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.hwb-kicker {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  opacity: 0.9;
}
.hwb-title {
  font-size: 26px;
  font-weight: 900;
  line-height: 1.02;
  letter-spacing: -0.4px;
}
.hwb-year {
  color: #7fd8f2;
}
.hwb-sub {
  font-size: 14px;
  line-height: 1.35;
  opacity: 0.9;
}

.hwb-cta {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  background: #ffffff;
  color: #c93848;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
}
.HomeWrapped:hover .hwb-cta svg {
  transform: translateX(2px);
}
.hwb-cta svg {
  transition: transform 0.2s ease;
}

@keyframes hwb-flow {
  from {
    background-position: 0% 50%;
  }
  to {
    background-position: 100% 50%;
  }
}
@keyframes hwb-shine {
  0% {
    transform: translateX(-100%);
  }
  35%,
  100% {
    transform: translateX(100%);
  }
}
@keyframes hwb-pop {
  0%,
  70%,
  100% {
    transform: none;
  }
  78% {
    transform: translateY(-3px) scale(1.12);
  }
  86% {
    transform: none;
  }
}

/* MOBILE: Knopf unter den Text */
@media (width <= 560px) {
  .HomeWrapped {
    flex-wrap: wrap;
    gap: 14px 16px;
    padding: 16px;
  }
  .hwb-title {
    font-size: 24px;
  }
  .hwb-cta {
    width: 100%;
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .HomeWrapped,
  .hwb-shine,
  .hwb-cup {
    animation: none;
  }
  .hwb-shine {
    display: none;
  }
}
</style>
