<script setup lang="ts">
import { getGameType } from "@bipo/shared";

// So sehen Spiele ueberall aus. Seiten stellen nur ein, WAS angezeigt wird.
const props = defineProps<{
  match: Match;
  placeholders?: [string, string]; // solange ein Team noch nicht feststeht
  showChip?: boolean; // Kopfzeile: Spielart
  timestamp?: "date" | "clock"; // 'clock', wenn das Datum schon drumherum steht
  showElo?: boolean; // Elo nach dem Spiel. Die Veraenderung steht in den Details
  isLive?: boolean; // laeuft noch: kein Sieger, keine Details
  compact?: boolean; // kleinere Logos und Schrift fuer lange Listen
}>();
const slots = defineSlots<{ meta?: () => unknown; bottom?: () => unknown }>();

const isDetailsOpen = ref(false);
// Erst beim ersten Oeffnen anlegen: In langen Listen haette sonst jedes Spiel sein eigenes Sheet
const wasDetailsOpened = ref(false);
const openDetails = () => {
  isDetailsOpen.value = wasDetailsOpened.value = true;
};
// Beide Teamnamen werden gemeinsam verkleinert, damit sie immer gleich gross sind
const nameGroup = createFitTextGroup();

const gameType = computed(() => getGameType(props.match));
const timeLabel = computed(() => {
  const { playedAt, competition } = props.match;
  if (!props.timestamp) return "";
  if (playedAt)
    return props.timestamp === "clock"
      ? formatClock(playedAt)
      : formatGameTime(playedAt);
  // Turnierspiele ohne Uhrzeit
  return props.timestamp === "date" && competition?.startsAt
    ? competition.startsAt.toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Europe/Berlin",
      })
    : "";
});
const hasMeta = computed(
  () => props.isLive || props.showChip || !!timeLabel.value || !!slots.meta,
);
const place = computed(() =>
  hasMeta.value || !props.compact ? props.match.location : null,
);
const { placePath } = useAppConfig();

const isFinished = computed(
  () => !props.isLive && props.match.sides.every(({ score }) => score !== null),
);
const hasTimeline = computed(() => hasMatchTimeline(props.match));
const hasDetails = computed(
  () => isFinished.value && (isTeamMatch(props.match) || hasTimeline.value),
);
const isWinner = (side: 0 | 1) =>
  isFinished.value && isWinningSide(props.match, side);
</script>

<template>
  <div class="Match" :class="{ 'Match--compact': compact }">
    <div v-if="hasMeta || place" class="mt-header">
      <span v-if="isLive" class="mt-chip mt-chip--live">Live</span>
      <span
        v-if="showChip"
        class="mt-chip"
        :class="`mt-chip--${gameType.type}`"
        >{{ gameType.label }}</span
      >
      <span v-if="timeLabel" class="mt-date">{{ timeLabel }}</span>
      <NuxtLink
        v-if="place && placePath"
        :to="{ path: placePath, query: { ort: place.id } }"
        class="mt-place"
        ><i class="pi pi-map-marker" />{{ place.name }}</NuxtLink
      >
      <span v-else-if="place" class="mt-place"
        ><i class="pi pi-map-marker" />{{ place.name }}</span
      >
      <slot name="meta" />
    </div>

    <MatchElementSide
      v-for="side in [0, 1] as const"
      :key="side"
      :side="match.sides[side]"
      :elo="match.elo?.[side]"
      :placeholder="placeholders?.[side]"
      :is-winner="isWinner(side)"
      :is-loser="isWinner(side ? 0 : 1)"
      :win-color="
        match.hasEvents ? getSideColor(match.cupColors, side) : undefined
      "
      :show-elo="showElo && !compact"
      :compact="compact"
      :name-group="nameGroup"
    />

    <div v-if="hasDetails" class="mt-footer">
      <span v-if="match.hasVideo" class="mt-video"
        ><i class="pi pi-video" />Highlights</span
      >
      <button
        type="button"
        class="mt-details"
        aria-haspopup="dialog"
        @click="openDetails"
      >
        {{ hasTimeline ? "Spielverlauf" : "Würfe" }} anzeigen
        <i class="pi pi-chevron-right" />
      </button>
    </div>
    <LazyMatchDetailsSheet
      v-if="wasDetailsOpened"
      v-model:visible="isDetailsOpen"
      :match="match"
    />

    <!-- Zusatzinhalt unter dem Spiel, z.B. Aktionen in der Verwaltung -->
    <slot name="bottom" />
  </div>
</template>

<style scoped>
.Match {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  /* Namen brechen nicht um: ohne min-width 0 waere die Mindestbreite der ganze Name und das Element ragt in Grid/Flex heraus */
  min-width: 0;
  max-width: 100%;
  padding: 10px 12px;
  margin-bottom: 8px;
  background: var(--bp-surface);
  border: 1px solid var(--bp-border);
  border-radius: 12px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}

/* Kopfzeile */
.mt-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 22px;
}
.mt-chip {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: clamp(12px, 3.1vw, 13px);
  font-weight: 700;
  line-height: 18px;
}
.mt-chip--live {
  background: #d93a40;
  color: white;
}
.mt-chip--cup {
  background: var(--bp-primary-weak);
  color: var(--bp-primary-text);
}
.mt-chip--league {
  background: var(--secondary-color-weak);
  color: var(--bp-secondary-text);
}
.mt-chip--open {
  background: var(--bp-fill);
  color: var(--bp-text);
}
.mt-chip--tournament {
  background: var(--bp-navy-weak);
  color: var(--bp-navy);
}
.mt-date {
  font-size: clamp(12px, 3.1vw, 13px);
  color: var(--bp-text-muted);
}

.mt-place {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: clamp(12px, 3.1vw, 13px);
  color: var(--bp-text-muted);
  overflow-wrap: anywhere;
  text-decoration: none;
}
.mt-place .pi {
  font-size: 12px;
}

/* Fusszeile */
.mt-footer {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mt-video {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--bp-text-muted);
  font-size: clamp(12px, 3.1vw, 13px);
}
.mt-video .pi {
  font-size: 13px;
}
.mt-details {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 2px 0;
  background: none;
  border: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--bp-text);
  cursor: pointer;
}
.mt-details .pi {
  font-size: 11px;
}

/* Kompakte Variante */
.Match--compact {
  gap: 2px;
  padding: 6px 10px;
  margin-bottom: 6px;
  border-radius: 10px;
  box-shadow: none;
}
.Match--compact .mt-header {
  min-height: 18px;
}
.Match--compact .mt-chip {
  padding: 1px 6px;
  font-size: 11px;
  line-height: 16px;
}
.Match--compact .mt-place,
.Match--compact .mt-date {
  font-size: 11px;
}
.Match--compact .mt-details {
  font-size: 12px;
}

/*MOBILE*/
@media (width <= 900px) {
  .Match:not(.Match--compact) {
    padding: 10px;
  }
}
</style>
