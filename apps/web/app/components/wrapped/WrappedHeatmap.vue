<script setup lang="ts">
// Spieltage im Jahr: Wochen als Spalten, Montag bis Sonntag als Zeilen.
// palette: Farbe je Stufe, die erste ist kein Spiel
const props = withDefaults(
  defineProps<{
    cells: number[];
    palette: string[];
    cellHeight?: number;
    gap?: number;
    radius?: number;
    monthSize?: number;
  }>(),
  { cellHeight: 4.6, gap: 1.2, radius: 1.5, monthSize: 9.5 },
);
const playedDays = computed(
  () => props.cells.filter((games) => games > 0).length,
);
</script>

<template>
  <div class="WrappedHeatmap">
    <div class="wh-months" :style="{ fontSize: `${monthSize}px` }">
      <span v-for="month in WRAPPED_MONTHS" :key="month">{{ month }}</span>
    </div>
    <div
      class="wh-grid"
      :style="{
        gridTemplateRows: `repeat(7, ${cellHeight}px)`,
        gridTemplateColumns: `repeat(${cells.length / 7}, 1fr)`,
        gap: `${gap}px`,
      }"
      role="img"
      :aria-label="`Spieltage: ${playedDays} Tage mit Spielen`"
    >
      <span
        v-for="(games, cellIndex) in cells"
        :key="cellIndex"
        :style="{
          background: getHeatColor(games, palette),
          borderRadius: `${radius}px`,
        }"
      ></span>
    </div>
  </div>
</template>

<style scoped>
.WrappedHeatmap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.wh-months {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  padding-left: 2px;
  opacity: 0.6;
}
.wh-grid {
  display: grid;
  grid-auto-flow: column;
}
</style>
