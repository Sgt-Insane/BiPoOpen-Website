<script setup lang="ts">
import type { PlayerProfile } from "@bipo/shared";

const props = defineProps<{ stats: PlayerProfile["stats"] }>();
type Category = PlayerProfile["stats"]["categories"][number]["category"];

const RING_LENGTH = 2 * Math.PI * 27;
const CATEGORIES: Record<Category, { label: string; color: string }> = {
  "open-1v1": { label: "Offene Spiele 1v1", color: "var(--bp-text)" },
  "open-2v2": { label: "Offene Spiele 2v2", color: "var(--bp-text)" },
  "open-other": {
    label: "Offene Spiele (ungleiche Teams)",
    color: "var(--bp-text)",
  },
  league: { label: "BiPo League", color: "var(--main-color)" },
  tournament: { label: "BiPo Open", color: "#e3a92b" },
  cup: { label: "League Cup", color: "var(--secondary-color)" },
};
const ORDER = Object.keys(CATEGORIES);
const RESULTS = {
  W: { letter: "S", label: "Sieg" },
  L: { letter: "N", label: "Niederlage" },
  D: { letter: "U", label: "Unentschieden" },
};

const rate = computed(() => getRate(props.stats));
const formatHits = ({
  hits,
  gamesWithHits,
}: {
  hits: number;
  gamesWithHits: number;
}) => (gamesWithHits ? formatAverage(hits / gamesWithHits) : "–");
// Aeltestes links
const form = computed(() => props.stats.recentForm.slice(0, 5).reverse());
const categories = computed(() =>
  [...props.stats.categories].sort(
    (a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category),
  ),
);
// Erst ab 5 Spielen in der Zeit
const bestTime = computed(
  () =>
    props.stats.timeOfDay
      .filter(({ games }) => games > 4)
      .sort((a, b) => getRate(b) - getRate(a))[0],
);
const streaks = computed(() => [
  {
    count: props.stats.currentWinStreak,
    unit: "Siege",
    label: "aktuelle Serie",
  },
  {
    count: props.stats.bestWinStreak,
    unit: "Siege",
    label: "längste Serie",
    class: "bp-value-up",
  },
  {
    count: props.stats.longestLosingStreak,
    unit: "Niederl.",
    label: "längste Pleite",
    class: "bp-value-down",
  },
]);
</script>

<template>
  <div class="PlayerStats">
    <div class="overview-card bp-card">
      <div class="overview">
        <div class="ring">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="27" />
            <circle
              cx="32"
              cy="32"
              r="27"
              class="value"
              :stroke-dasharray="`${(rate / 100) * RING_LENGTH} ${RING_LENGTH}`"
            />
          </svg>
          <div>
            <b>{{ rate }} %</b><span>Siege</span>
          </div>
        </div>
        <div class="split-column">
          <p class="games">
            <b>{{ stats.games.toLocaleString("de-DE") }}</b>
            {{ stats.games === 1 ? "Spiel" : "Spiele" }}
          </p>
          <div class="split">
            <span
              v-if="stats.wins"
              class="is-win"
              :style="{ flex: stats.wins }"
            /><span
              v-if="stats.losses"
              class="is-loss"
              :style="{ flex: stats.losses }"
            />
          </div>
          <div class="split-labels">
            <span class="bp-value-up">{{
              formatCount(stats.wins, "Sieg", "Siege")
            }}</span><span class="bp-value-down">{{
              formatCount(stats.losses, "Niederlage", "Niederlagen")
            }}</span>
          </div>
        </div>
      </div>
      <div class="tiles">
        <div>
          <b>{{ formatHits(stats) }}</b><span>Treffer pro Spiel</span>
        </div>
        <div>
          <b>{{ stats.gamesWithHits ? formatScore(stats.hits) : "–" }}</b><span
            >Treffer gesamt</span
          >
        </div>
      </div>
      <div v-if="form.length" class="form">
        <span>Letzte {{ form.length }} · neueste rechts</span>
        <span class="results"
          ><span
            v-for="(result, index) in form"
            :key="index"
            :class="`is-${result}`"
            :title="RESULTS[result].label"
            >{{ RESULTS[result].letter }}</span
          ></span
        >
      </div>
      <div class="tiles tiles--3">
        <div
          v-for="{ count, unit, label, class: color } in streaks"
          :key="label"
        >
          <b :class="color"
            >{{ count }}
            <small>{{
              count === 1 && unit === "Siege" ? "Sieg" : unit
            }}</small></b
          ><span>{{ label }}</span>
        </div>
      </div>
      <p v-if="bestTime" class="time">
        <i class="pi pi-clock" /><span
          >Stärkste Zeit
          <b>{{ bestTime.fromHour }}–{{ bestTime.fromHour + 2 }} Uhr</b> ·
          {{ getRate(bestTime) }} % in {{ bestTime.games }} Spielen</span
        >
      </p>
    </div>

    <div class="categories bp-card">
      <div
        v-for="entry in categories"
        :key="entry.category"
        class="category"
        :style="{ '--category-color': CATEGORIES[entry.category].color }"
      >
        <span class="dot" />
        <span v-fit-text class="name">{{
          CATEGORIES[entry.category].label
        }}</span>
        <span class="meta"
          >{{ entry.wins }} / {{ entry.games }} · Ø
          {{ formatHits(entry) }}</span
        >
        <b>{{ getRate(entry) }} %</b>
        <span class="bar"
          ><span :style="{ width: `${getRate(entry)}%` }"
        /></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overview-card {
  padding: 14px;
}
.overview {
  display: flex;
  align-items: center;
  gap: 16px;
}
.ring {
  position: relative;
  flex-shrink: 0;
  width: 72px;
  height: 72px;
}
.ring svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}
.ring circle {
  fill: none;
  stroke: var(--bp-primary-weak);
  stroke-width: 7;
}
.ring .value {
  stroke: var(--main-color);
  stroke-linecap: round;
}
.ring div {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.1;
}
.ring b {
  font-size: 15px;
  font-weight: 800;
}
.ring span {
  color: var(--bp-text-muted);
  font-size: 10px;
}
.split-column {
  flex: 1;
  min-width: 0;
}
.games {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.games b {
  color: var(--bp-text-strong);
  font-size: 26px;
  font-weight: 800;
}
.split {
  display: flex;
  gap: 3px;
  height: 6px;
  margin: 6px 0 5px;
}
.split span {
  border-radius: 3px;
}
.split-labels {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
}
.is-win,
.is-W {
  background: #1f9d55;
}
.is-loss,
.is-L {
  background: #d64545;
}
.is-D {
  background: var(--bp-text-muted);
}
.tiles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 14px;
}
.tiles--3 {
  grid-template-columns: repeat(3, 1fr);
}
.tiles div {
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-fill-soft);
}
.tiles b,
.tiles span {
  display: block;
}
.tiles b {
  font-size: 17px;
  font-weight: 800;
  line-height: 1.2;
}
.tiles small {
  font-size: 12px;
  font-weight: 700;
}
.tiles span {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.form {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.results {
  display: flex;
  gap: 5px;
}
.results span {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: white;
  font-size: 11px;
  font-weight: 800;
}
.time {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 9px 12px;
  border: 1px solid var(--bp-border);
  border-radius: 12px;
  color: var(--bp-text);
  font-size: 13px;
}
.time .pi {
  color: var(--bp-text-muted);
}
.categories {
  margin-top: 10px;
  padding: 4px 14px;
}
.category {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px 8px;
  padding: 11px 0;
  font-size: 14px;
}
.category + .category {
  border-top: 1px solid var(--bp-border);
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: var(--category-color);
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: 700;
  white-space: nowrap;
}
.meta {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.category b {
  min-width: 40px;
  text-align: right;
}
.bar {
  flex-basis: 100%;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--bp-fill);
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--category-color);
}
@media (width <= 350px) {
  .tiles div {
    padding: 9px 8px;
  }
}
</style>
