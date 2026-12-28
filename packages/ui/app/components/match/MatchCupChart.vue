<script setup lang="ts">
import type { Pair } from "@bipo/shared";

// Wie viele Becher wann gefallen sind, mit Fahnen fuer besondere Momente
// fixedWidth: Breite vorgeben statt messen, z.B. fuer das Story-Bild
const props = defineProps<{
  game: ThrowGame;
  colors: Pair<string>;
  fixedWidth?: number;
}>();
const emit = defineEmits<{ select: [index: number] }>();

const element = useTemplateRef("element");
const width = ref(props.fixedWidth ?? 0);
const fontFamily = ref("sans-serif");
let observer: ResizeObserver | undefined;
onMounted(() => {
  fontFamily.value = getComputedStyle(element.value!).fontFamily;
  if (props.fixedWidth) return;
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.floor(entry!.contentRect.width);
  });
  observer.observe(element.value!);
});
onBeforeUnmount(() => observer?.disconnect());

// Mit derselben Schrift messen, damit die Fahnen sich nicht ueberdecken
let context: CanvasRenderingContext2D | null = null;
const measure = (text: string, weight: number, size: number) => {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return text.length * size * 0.58;
  context.font = `${weight} ${size}px ${fontFamily.value}`;
  return context.measureText(text).width;
};
const chart = computed(() =>
  width.value ? buildCupChart(props.game, width.value, measure) : null,
);

// Logo nicht ladbar (z.B. offline): nur Farbstrich und Name
const failedLogos = ref<string[]>([]);
</script>

<template>
  <div ref="element" class="MatchCupChart">
    <svg
      v-if="chart"
      :width="width"
      :height="chart.height"
      :viewBox="`0 0 ${width} ${chart.height}`"
      role="img"
      aria-label="Becherverlauf"
    >
      <g
        v-for="{ side, name, size, x, y, logo, textX } in chart.legend"
        :key="`legend-${side}`"
      >
        <rect
          :x="x"
          :y="y - 5"
          width="14"
          height="3"
          rx="1.5"
          :fill="colors[side]"
        />
        <image
          v-if="logo && !failedLogos.includes(logo)"
          :href="logo"
          :x="x + 20"
          :y="y - 4 - CUP_CHART.legendLogo / 2"
          :width="CUP_CHART.legendLogo"
          :height="CUP_CHART.legendLogo"
          @error="failedLogos.push(logo)"
        />
        <text :x="textX" :y="y" :font-size="size" class="strong">
          {{ name }}
        </text>
      </g>

      <line
        v-for="{ key, side, lineX, top, lineBottom } in chart.notes"
        :key="`line-${key}`"
        :x1="lineX"
        :x2="lineX"
        :y1="top + CUP_CHART.noteHeight"
        :y2="lineBottom"
        :stroke="colors[side]"
        class="note-line"
      />

      <g :transform="`translate(0 ${chart.plotTop})`">
        <line
          v-for="part in [0, 0.5, 1]"
          :key="part"
          x1="0"
          :x2="chart.plotWidth"
          :y1="part * CUP_CHART.plotHeight"
          :y2="part * CUP_CHART.plotHeight"
          class="grid"
          :stroke-dasharray="part === 0.5 ? '3 4' : undefined"
        />
        <polyline
          v-for="{ side, points } in chart.lines"
          :key="side"
          :points="points"
          fill="none"
          :stroke="colors[side]"
          stroke-width="2.5"
          stroke-linejoin="round"
        />
        <circle
          v-for="{ key, side, x, y } in chart.dots"
          :key="key"
          :cx="x"
          :cy="y"
          r="3.5"
          class="dot"
          :stroke="colors[side]"
        />
        <g v-for="{ side, score, y } in chart.ends" :key="`end-${side}`">
          <text
            :x="chart.plotWidth + 8"
            :y="y + 7"
            font-size="20"
            font-weight="800"
            :fill="colors[side]"
          >
            {{ score }}
          </text>
          <text
            :x="chart.plotWidth + 8"
            :y="y + 19"
            font-size="10"
            class="muted"
          >
            Becher
          </text>
        </g>
        <g v-for="{ x, label, isEnd, align } in chart.axis" :key="`tick-${x}`">
          <line
            :x1="x"
            :x2="x"
            :y1="CUP_CHART.plotHeight"
            :y2="CUP_CHART.plotHeight + 6"
            class="tick"
          />
          <text
            :x="x"
            :y="CUP_CHART.plotHeight + 18"
            font-size="11"
            :text-anchor="align"
            :class="isEnd ? 'strong' : 'muted'"
          >
            {{ label }}
          </text>
        </g>
      </g>

      <g
        v-for="{
          key,
          index,
          side,
          icon,
          label,
          clock,
          left,
          top,
          width: noteWidth,
          iconX,
        } in chart.notes"
        :key="key"
        class="note"
        @click="emit('select', index)"
      >
        <rect
          :x="left"
          :y="top"
          :width="noteWidth"
          :height="CUP_CHART.noteHeight"
          :rx="CUP_CHART.noteHeight / 2"
          class="note-base"
        />
        <rect
          :x="left"
          :y="top"
          :width="noteWidth"
          :height="CUP_CHART.noteHeight"
          :rx="CUP_CHART.noteHeight / 2"
          :fill="colors[side]"
          :stroke="colors[side]"
          class="note-tint"
        />
        <KnechtIcon
          :name="icon"
          :x="iconX"
          :y="top + (CUP_CHART.noteHeight - CUP_CHART.noteIcon) / 2"
          :width="CUP_CHART.noteIcon"
          :height="CUP_CHART.noteIcon"
          :style="{
            width: `${CUP_CHART.noteIcon}px`,
            height: `${CUP_CHART.noteIcon}px`,
            color: colors[side],
          }"
        />
        <text
          v-if="label || clock"
          :x="iconX + CUP_CHART.noteIcon + CUP_CHART.noteTextGap"
          :y="top + CUP_CHART.noteHeight / 2 + CUP_CHART.noteFont * 0.36"
          :font-size="CUP_CHART.noteFont"
          class="strong"
        >
          {{ label }}
          <tspan
            v-if="clock"
            :dx="label ? CUP_CHART.noteTextGap : 0"
            class="muted"
            font-weight="500"
          >
            {{ clock }}
          </tspan>
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.MatchCupChart {
  min-height: 180px;
}
svg {
  display: block;
  overflow: visible;
}
.strong {
  fill: var(--bp-text-strong);
  font-weight: 700;
}
.muted {
  fill: var(--bp-text-muted);
}
.grid {
  stroke: var(--bp-border);
}
.tick {
  stroke: var(--bp-text-muted);
  stroke-width: 1.5;
}
.dot {
  fill: var(--bp-surface);
  stroke-width: 2;
}
.note {
  cursor: pointer;
}
.note-base {
  fill: var(--chart-note, var(--bp-surface));
}
.note-tint {
  fill-opacity: var(--chart-note-tint, 0.1);
}
.note-line {
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
  opacity: 0.75;
}
</style>
