<script setup lang="ts">
// Becher wie im Logo. sway: Das Bier folgt dem Handy. isSloshing: kippt kurz und schwappt ueber (direction 1 = nach rechts)
const props = withDefaults(
  defineProps<{
    side?: 0 | 1;
    isSloshing?: boolean;
    sway?: number;
    direction?: 1 | -1;
  }>(),
  { side: 0, sway: 0, direction: -1 },
);

const BODY = "M32,58 H168 L148,214 Q146,226 134,226 H66 Q54,226 52,214 Z";
const clipId = useId();
const fill = computed(() => getSideColor([], props.side));
// Welle ueber dem Rand: wandert zur Seite, auf die das Bier schwappt, und wird hoeher
const wave = computed(() => {
  const height = Math.min(34, Math.abs(props.sway) * 42);
  if (height < 3) return null;
  const peak = 100 + Math.max(-1, Math.min(1, props.sway)) * 58;
  const top = 50 - height;
  return `M24,52 C${peak - 34},52 ${peak - 26},${top} ${peak},${top} C${peak + 26},${top} ${peak + 34},52 176,52 Z`;
});
const lean = computed(() => Math.max(-1, Math.min(1, props.sway)) * 5);
</script>

<template>
  <svg
    class="LobbyCup"
    :class="{ 'is-sloshing': isSloshing }"
    viewBox="0 0 200 240"
    aria-hidden="true"
  >
    <defs>
      <clipPath :id="clipId"><path :d="BODY" /></clipPath>
    </defs>
    <g :transform="`rotate(${lean} 100 226)`">
      <path v-if="wave" class="beer" :d="wave" />
      <g
        :transform="
          direction === 1 ? 'translate(200 0) scale(-1 1)' : undefined
        "
      >
        <g class="tilt">
          <g class="splash">
            <path
              class="beer"
              d="M120,46 C112,22 88,14 70,22 C56,6 30,10 24,28 C10,30 4,46 10,60 C14,72 26,70 24,58 C22,50 30,46 40,46 Z"
            />
            <circle class="beer drop" cx="6" cy="24" r="8" />
            <circle class="beer drop" cx="-4" cy="58" r="6" />
            <circle class="beer drop" cx="34" cy="0" r="5.5" />
          </g>
          <path :d="BODY" :fill="fill" />
          <g :clip-path="`url(#${clipId})`">
            <rect y="58" width="200" height="30" fill="rgba(0, 0, 0, .13)" />
            <rect y="62" width="200" height="6" fill="#fff" />
            <rect y="82" width="200" height="8" fill="#fff" />
            <rect y="134" width="200" height="8" fill="#fff" />
          </g>
          <path
            :d="BODY"
            fill="none"
            stroke="#1E274A"
            stroke-width="8"
            stroke-linejoin="round"
          />
          <rect
            x="20"
            y="40"
            width="160"
            height="20"
            rx="10"
            fill="#fff"
            stroke="#1E274A"
            stroke-width="8"
          />
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.LobbyCup {
  display: block;
  overflow: visible;
}
.beer {
  fill: #ffce44;
  stroke: #1e274a;
  stroke-width: 4;
  stroke-linejoin: round;
}
.tilt {
  transform-box: view-box;
  transform-origin: 100px 226px;
}
.splash {
  opacity: 0;
}
.is-sloshing .tilt {
  animation: tilt 1s ease-in-out;
}
.is-sloshing .splash {
  animation: splash 1s ease-out;
}
.is-sloshing .drop {
  animation: drop 1s ease-out;
}
@keyframes tilt {
  25% {
    transform: rotate(-16deg);
  }
  50% {
    transform: rotate(6deg);
  }
  70% {
    transform: rotate(-3deg);
  }
}
@keyframes splash {
  0%,
  12% {
    opacity: 0;
    transform: translateY(12px) scale(0.6);
  }
  28% {
    opacity: 1;
    transform: translate(-4px, 0);
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(-14px, 10px);
  }
}
@keyframes drop {
  20% {
    transform: none;
  }
  100% {
    transform: translate(-22px, 26px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-sloshing .tilt,
  .is-sloshing .drop {
    animation: none;
  }
}
</style>
