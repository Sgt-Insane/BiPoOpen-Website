<script setup lang="ts" generic="Entry extends TimelineEntry">
const props = withDefaults(
  defineProps<{
    entries: Entry[]; // neueste zuerst (buildGameTimeline)
    showChip?: boolean;
    // "2 Einzelspiele" in der Liga, "2 Spiele" bei gemischten Spielen
    formatSinglesCount?: (count: number) => string;
    emptyText?: string;
  }>(),
  {
    formatSinglesCount: formatGameCount,
    emptyText: "Noch keine Spiele gespielt.",
  },
);
const emit = defineEmits<{ changed: [] }>();

// Block mit dem Typ der Seite, z.B. Liga-Spieltag mit Nummer
type SessionEntry = Extract<Entry, { kind: "session" }>;
defineSlots<{
  session(props: {
    entry: SessionEntry;
    expanded: boolean;
    setExpanded: (value: boolean) => void;
  }): unknown;
}>();

const SHORT_MONTHS = [
  "JAN",
  "FEB",
  "MÄR",
  "APR",
  "MAI",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OKT",
  "NOV",
  "DEZ",
];
// Monatsueberschrift, sobald sich der Monat aendert. Jahr nur, wenn es nicht das aktuelle ist
const getMonthLabel = (date: Date) => {
  const month = date.toLocaleDateString("de-DE", { month: "long" });
  return date.getFullYear() === new Date().getFullYear()
    ? month
    : `${month} ${date.getFullYear()}`;
};
const rows = computed(() => {
  let previousLabel = "";
  return props.entries.map((entry) => {
    const label = entry.day ? getMonthLabel(entry.day) : "";
    const monthLabel = label !== previousLabel ? label : "";
    previousLabel = label;
    return { entry, monthLabel };
  });
});

// Anfangs alles zugeklappt
const expanded = ref<Record<string, boolean>>({});
const setExpanded = (key: string, value: boolean) => {
  expanded.value[key] = value;
};
</script>

<template>
  <div class="gt-timeline">
    <div v-if="!rows.length" class="bp-empty">{{ emptyText }}</div>

    <template v-for="({ entry, monthLabel }, index) in rows" :key="entry.key">
      <div v-if="monthLabel" class="gt-month">{{ monthLabel }}</div>

      <div
        class="gt-row"
        :class="{
          'gt-row--first': index === 0,
          'gt-row--last': index === rows.length - 1,
        }"
      >
        <!-- Kalenderblatt fuer Bloecke, Punkt fuer Einzelspiele -->
        <div class="gt-rail">
          <div v-if="entry.kind === 'session'" class="gt-date">
            <span class="gt-date-month">{{
              SHORT_MONTHS[entry.day.getMonth()]
            }}</span>
            <span class="gt-date-day">{{ entry.day.getDate() }}</span>
          </div>
          <span v-else class="gt-dot" />
        </div>

        <slot
          v-if="entry.kind === 'session'"
          name="session"
          :entry="entry as SessionEntry"
          :expanded="!!expanded[entry.key]"
          :set-expanded="(value: boolean) => setExpanded(entry.key, value)"
        />
        <div v-else>
          <button
            type="button"
            class="gt-singles-head"
            :aria-expanded="!!expanded[entry.key]"
            @click="setExpanded(entry.key, !expanded[entry.key])"
          >
            <span class="gt-singles-label"
              ><b>{{ formatSinglesCount(entry.games.length) }}</b
              ><template v-if="entry.day">
                · {{ formatDay(entry.day) }}</template
              ></span
            >
            <i
              class="pi gt-chevron"
              :class="expanded[entry.key] ? 'pi-chevron-up' : 'pi-chevron-down'"
            />
          </button>
          <div v-if="expanded[entry.key]" class="gt-singles-games">
            <GameCard
              v-for="game in entry.games"
              :key="game.id"
              :game="game"
              :show-chip="showChip"
              timestamp="clock"
              @changed="emit('changed')"
            />
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gt-timeline {
  padding-top: 4px;
}

.gt-month {
  padding: 6px 0 10px;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bp-text-subtle);
}

/* ─── Zeile mit Zeitstrahl ─── */
.gt-row {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  column-gap: 10px;
  padding-bottom: 12px;
}
.gt-rail {
  position: relative;
  display: flex;
  justify-content: center;
}
/* Linie laeuft ueber die ganze Zeile, an Anfang und Ende nur bis zur Mitte des ersten/letzten Punkts */
.gt-rail::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(50% - 1px);
  width: 2px;
  background: var(--bp-border-strong);
}
.gt-row--first .gt-rail::before {
  top: 20px;
}
.gt-row--last .gt-rail::before {
  bottom: auto;
  height: 20px;
}
.gt-row--first.gt-row--last .gt-rail::before {
  display: none;
}

/* Kalenderblatt */
.gt-date {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 40px;
  height: fit-content;
  border-radius: 8px;
  overflow: hidden;
  background: var(--bp-surface);
  border: 1px solid var(--bp-border);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.gt-date-month {
  width: 100%;
  padding: 2px 0 1px;
  background: var(--main-color);
  color: #fff;
  font-size: 0.5625rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: center;
}
.gt-date-day {
  padding: 2px 0 4px;
  font-size: 1.125rem;
  font-weight: 800;
  line-height: 1.1;
  color: var(--bp-text-strong);
}

/* Punkt fuer Einzelspiele, auf Hoehe der Einzelspiele-Leiste */
.gt-dot {
  position: relative;
  margin-top: 14px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--bp-border-strong);
  background: var(--page-gray);
}

/* ─── Einzelspiele ─── */
.gt-singles-head {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: 10px;
  background: var(--bp-fill);
  color: var(--bp-text-muted);
  font: inherit;
  font-size: 0.75rem;
  text-align: left;
  cursor: pointer;
}
.gt-singles-label {
  flex: 1;
  min-width: 0;
}
.gt-singles-label b {
  font-weight: 600;
  color: var(--bp-text);
}
.gt-chevron {
  flex-shrink: 0;
  font-size: 0.75rem;
  color: var(--bp-text-faint);
}
/* Abstand kommt vom margin-bottom des MatchElements */
.gt-singles-games {
  display: flex;
  flex-direction: column;
  margin-top: 8px;
}
.gt-singles-games > :last-child {
  margin-bottom: 0;
}
</style>
