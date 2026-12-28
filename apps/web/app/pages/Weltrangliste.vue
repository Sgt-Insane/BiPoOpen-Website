<script setup lang="ts">
import {
  ELO_ACTIVE_MONTHS,
  ELO_MIN_GAMES,
  ELO_TREND_DAYS,
  type EloMode,
} from "@bipo/shared";

definePageMeta({ isGray: true });

const MODES: { value: EloMode; label: string }[] = [
  { value: "players", label: "Spieler" },
  { value: "teams", label: "Teams" },
];
const mode = ref<EloMode>("players");
const isTeam = computed(() => mode.value === "teams");
const noun = computed(() => (isTeam.value ? "Teams" : "Spieler"));

const api = useApi();
const { data: ranking, status } = await useAsyncData(
  "ranking",
  () => unwrap(api.ranking.get({ query: { mode: mode.value } })),
  { watch: [mode] },
);
usePageMeta(
  "Weltrangliste",
  "Elo-Rating aller BiPo-Spieler und Teams, berechnet aus allen offiziellen Spielen seit 2020",
  () => ({
    icon: "ranking",
    kicker: "BiPo",
    text: "Wer ist gerade der Beste am Tisch?",
    ranking: isTeam.value
      ? []
      : ranking.value?.active
          .slice(0, 3)
          .map(({ players: [player], rating }) => ({
            name: player!.name,
            imageId: player!.imageId,
            note: `${formatScore(rating)} Elo`,
          })),
  }),
);

const isInactiveOpen = ref(false);
const isExplanationOpen = ref(false);
const expandedKey = ref<string>();
watch(mode, () => {
  expandedKey.value = undefined;
  isInactiveOpen.value = false;
});
const lists = computed(() => [
  ranking.value?.active ?? [],
  ...(isInactiveOpen.value ? [ranking.value?.inactive ?? []] : []),
]);
const getKey = (players: { id: string }[]) =>
  players.map(({ id }) => id).join("-");
</script>

<template>
  <div class="ranking">
    <div class="elo-header">
      <div>
        <h1 class="bp-title">Weltrangliste</h1>
        <p class="bp-subtitle">
          Elo-Rating · alle offiziellen Spiele seit 2020
        </p>
      </div>
      <button
        type="button"
        class="elo-info-button"
        @click="isExplanationOpen = true"
      >
        <i class="pi pi-info-circle" />Elo erklärt
      </button>
    </div>
    <SegmentTabs
      v-model="mode"
      :options="MODES"
      label="Rangliste"
      class="mode"
    />

    <p v-if="!ranking" class="bp-empty">
      Die Rangliste konnte nicht geladen werden.
    </p>
    <div v-else :class="{ 'is-loading': status === 'pending' }">
      <template v-for="(entries, index) in lists" :key="index">
        <button
          v-if="index"
          type="button"
          class="elo-inactive-toggle"
          aria-expanded="true"
          @click="isInactiveOpen = false"
        >
          <span
            ><b>{{ entries.length }} inaktive {{ noun }}</b> · Rating bleibt
            erhalten</span
          ><i class="pi pi-angle-down" />
        </button>
        <div class="elo-card">
          <div v-if="!index" class="elo-card-head">
            <span class="elo-col-rank">#</span>
            <span class="elo-col-player">{{
              isTeam ? "Team" : "Spieler"
            }}</span>
            <span class="elo-col-rating"
              >Rating · {{ ELO_TREND_DAYS }} Tage</span
            >
          </div>
          <p v-if="!entries.length" class="bp-empty">
            Noch keine aktiven {{ noun }}.
          </p>
          <RankingRow
            v-for="entry in entries"
            :key="getKey(entry.players)"
            :entry="entry"
            :is-team="isTeam"
            :expanded="expandedKey === getKey(entry.players)"
            @update:expanded="
              expandedKey = $event ? getKey(entry.players) : undefined
            "
          />
        </div>
      </template>
      <button
        v-if="!isInactiveOpen && ranking.inactive.length"
        type="button"
        class="elo-inactive-toggle"
        aria-expanded="false"
        @click="isInactiveOpen = true"
      >
        <span
          ><b>{{ ranking.inactive.length }} inaktive {{ noun }}</b> · Rating
          bleibt erhalten</span
        ><i class="pi pi-angle-right" />
      </button>
    </div>

    <p class="elo-footnote">
      In der Liste erscheint, wer mindestens {{ ELO_MIN_GAMES }} Spiele hat und
      in den letzten {{ ELO_ACTIVE_MONTHS }} Monaten gespielt hat. Pfeile und
      Veränderung beziehen sich auf den Stand vor {{ ELO_TREND_DAYS }} Tagen.
    </p>
    <EloExplainedSheet v-model:visible="isExplanationOpen" />
  </div>
</template>

<style scoped>
.ranking {
  max-width: 720px;
  margin: 0 auto;
}
.is-loading {
  opacity: 0.5;
}

/* ── Header ── */
.elo-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0 14px;
}
.elo-info-button {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid var(--bp-border-strong);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.elo-info-button:hover {
  background: var(--bp-fill-soft);
}

/* ── Spieler/Teams-Auswahl ── */
.mode {
  margin-bottom: 14px;
}

/* ── Liste ── */
.elo-card {
  background: var(--bp-surface);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}
.elo-card + .elo-inactive-toggle,
.elo-inactive-toggle + .elo-card {
  margin-top: 10px;
}
.elo-card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--bp-border);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--bp-text-muted);
}
.elo-col-rank {
  flex-shrink: 0;
  width: 28px;
  text-align: center;
}
.elo-col-player {
  flex: 1;
  padding-left: 52px; /* unter dem Namen, neben dem Avatar */
}
.elo-col-rating {
  flex-shrink: 0;
  text-align: right;
}

.elo-inactive-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 16px;
  background: var(--bp-surface);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  color: var(--bp-text);
  font-size: 13px;
  text-align: left;
  cursor: pointer;

  b {
    color: var(--bp-text-strong);
  }
}

.elo-footnote {
  margin: 12px 2px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--bp-text-subtle);
}

@media (width <= 360px) {
  .elo-info-button {
    padding: 7px 10px;
  }
}
</style>
