<script setup lang="ts">
import type { PlayerProfile } from "@bipo/shared";

// An welchen Tagen gespielt wurde, ein Kaestchen je Tag. Zaehlt alle Spiele, unabhaengig von Zeitraum und Spielart
const props = defineProps<{ days: PlayerProfile["days"] }>();
const MONTHS = [
  "Jan",
  "Feb",
  "Mär",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dez",
];
const WEEKDAYS = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
];
const today = Date.parse(
  new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }),
);

const years = computed(() => [
  ...new Set(props.days.map(({ date }) => new Date(date).getUTCFullYear())),
]);
const year = ref(years.value.at(-1)!);
const activity = computed(() => getActivityYear(props.days, year.value, today));
const columns = computed(() => ({
  gridTemplateColumns: `repeat(${activity.value.weekCount}, minmax(0, 1fr))`,
}));

const selectedDate = ref<number>();
watch(year, () => {
  selectedDate.value = undefined;
});
const selected = computed(() =>
  activity.value.cells.find((day) => day?.date === selectedDate.value),
);
const getLabel = ({ date, games, wins }: ActivityDay) => {
  const text = new Date(date).toLocaleDateString("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return games
    ? `${text} · ${formatCount(games, "Spiel", "Spiele")} · ${formatCount(wins, "Sieg", "Siege")}`
    : `${text} · keine Spiele`;
};

// Antippen oder darueberwischen. Gerechnet wird mit der Position, damit auch die Luecken zwischen den kleinen Kaestchen zaehlen
const select = (event: PointerEvent) => {
  if (event.type === "pointermove" && !event.buttons) return;
  const { left, top, width, height } = (
    event.currentTarget as Element
  ).getBoundingClientRect();
  const column = Math.min(
    activity.value.weekCount - 1,
    Math.max(
      0,
      Math.floor(((event.clientX - left) / width) * activity.value.weekCount),
    ),
  );
  const row = Math.min(
    6,
    Math.max(0, Math.floor(((event.clientY - top) / height) * 7)),
  );
  selectedDate.value =
    activity.value.cells[column * 7 + row]?.date ?? selectedDate.value;
};

// Das neueste Jahr steht rechts
const yearList = useTemplateRef("yearList");
onMounted(() => {
  yearList.value!.scrollLeft = yearList.value!.scrollWidth;
});
</script>

<template>
  <section>
    <div class="bp-section-head">
      <h2>Aktivität</h2>
      <div ref="yearList" class="years">
        <button
          v-for="value in years"
          :key="value"
          type="button"
          :aria-pressed="value === year"
          @click="year = value"
        >
          {{ value }}
        </button>
      </div>
    </div>
    <div class="card bp-card">
      <p class="summary">
        <b>{{ activity.playDays }}</b>
        {{ activity.playDays === 1 ? "Spieltag" : "Spieltage" }} ·
        {{ formatCount(activity.games, "Spiel", "Spiele") }}
      </p>
      <div class="months" :style="columns" aria-hidden="true">
        <span
          v-for="(column, month) in activity.monthColumns"
          :key="month"
          :style="{ gridColumnStart: column + 1 }"
          >{{ MONTHS[month] }}</span
        >
      </div>
      <div
        class="grid"
        :style="columns"
        aria-hidden="true"
        @pointerdown="select"
        @pointermove="select"
      >
        <span
          v-for="(day, index) in activity.cells"
          :key="index"
          class="cell"
          :class="
            day
              ? [
                  `level-${day.level}`,
                  { 'is-selected': day.date === selectedDate },
                ]
              : 'is-empty'
          "
        />
      </div>
      <div class="footer">
        <span :class="{ 'is-selected': selected }" aria-live="polite">{{
          selected ? getLabel(selected) : "Tippe auf einen Tag"
        }}</span>
        <span class="legend" aria-hidden="true"
          >weniger<span
            v-for="level in ACTIVITY_LEVELS"
            :key="level"
            class="cell"
            :class="`level-${level - 1}`"
          />mehr</span
        >
      </div>
      <div class="stats">
        <div>
          <b>{{ formatCount(activity.longestStreak, "Tag", "Tage") }}</b><span
            >längste Serie</span
          >
        </div>
        <div>
          <b>{{ MONTHS[activity.topMonth] }} · {{ activity.topMonthGames }}</b
          ><span>aktivster Monat</span>
        </div>
        <div>
          <b>{{ WEEKDAYS[activity.topWeekday] }}</b><span>Lieblingstag</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.years {
  display: flex;
  gap: 6px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.years button {
  flex-shrink: 0;
  padding: 5px 12px;
  border: 1px solid var(--bp-border);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 700;
}
.years button[aria-pressed="true"] {
  border-color: var(--bp-inverse-bg);
  background: var(--bp-inverse-bg);
  color: var(--bp-inverse-text);
}
.card {
  padding: 14px;
}
.summary {
  margin-bottom: 14px;
  color: var(--bp-text-muted);
  font-size: 14px;
}
.summary b {
  color: var(--bp-text-strong);
  font-size: 22px;
  font-weight: 800;
}
.months,
.grid {
  display: grid;
  column-gap: 2px;
}
.months {
  margin-bottom: 4px;
  color: var(--bp-text-muted);
  font-size: 10px;
  line-height: 1;
}
.months span {
  grid-row: 1;
  white-space: nowrap;
}
.grid {
  grid-auto-flow: column;
  grid-template-rows: repeat(7, auto);
  row-gap: 2px;
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
}
.cell {
  display: block;
  aspect-ratio: 1;
  border-radius: 1px;
  background: var(--bp-fill);
}
.cell.is-empty {
  visibility: hidden;
}
.level-1 {
  background: color-mix(in srgb, var(--main-color) 25%, var(--bp-surface));
}
.level-2 {
  background: color-mix(in srgb, var(--main-color) 55%, var(--bp-surface));
}
.level-3 {
  background: var(--main-color);
}
.level-4 {
  background: color-mix(in srgb, var(--main-color) 70%, var(--bp-text-strong));
}
.cell.is-selected {
  outline: 1.5px solid var(--bp-text-strong);
  outline-offset: 0.5px;
}
.footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  margin-top: 12px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.footer .is-selected:not(.cell) {
  color: var(--bp-text-strong);
  font-weight: 700;
}
.legend {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  font-size: 11px;
}
.legend .cell {
  width: 10px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--bp-border);
}
.stats b,
.stats span {
  display: block;
}
.stats b {
  color: var(--bp-text-strong);
  font-size: 15px;
  font-weight: 800;
}
.stats span {
  color: var(--bp-text-muted);
  font-size: 12px;
}
@media (width >= 560px) {
  .months,
  .grid {
    column-gap: 3px;
  }
  .grid {
    row-gap: 3px;
  }
  .cell {
    border-radius: 2px;
  }
}
</style>
