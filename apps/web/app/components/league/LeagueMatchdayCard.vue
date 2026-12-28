<script setup lang="ts">
import type { Game } from "@bipo/shared";

const expanded = defineModel<boolean>("expanded", { required: true });
const props = defineProps<{
  matchday: Matchday;
  teams: Team[];
  seasonGames: Game[];
  slots: LeagueSlots;
}>();
const emit = defineEmits<{ changed: [] }>();

// Final-4-Spiele aendern die Tabelle nicht
const table = computed(() =>
  props.matchday.isFinalFour
    ? []
    : getMatchdayTable(props, props.seasonGames, props.matchday),
);
const highlights = computed(() =>
  getMatchdayHighlights(props.matchday, table.value, props.teams),
);
const hasChanges = computed(() =>
  table.value.some(({ change }) => change !== null),
);
const rows = computed(() =>
  table.value.map((row, index) => ({
    ...row,
    position: index + 1,
    team: props.teams.find(({ id }) => id === row.teamId)!,
    zone: getZone(index, table.value.length, props.slots),
  })),
);
</script>

<template>
  <GameSessionCard
    v-model:expanded="expanded"
    :session="matchday"
    :title="matchday.isFinalFour ? 'Final 4' : `Spieltag ${matchday.number}`"
    noun="Teams"
    :highlights="highlights"
    :extra-tabs="table.length ? [{ value: 'table', label: 'Tabelle' }] : []"
    @changed="emit('changed')"
  >
    <!-- Tabelle nach dem Spieltag mit gewonnenen und verlorenen Plaetzen -->
    <template #tab>
      <div class="row head">
        <span class="position">#</span><span class="name">Team</span
        ><span class="record">S–N</span
        ><span v-if="hasChanges" class="change">+/–</span>
      </div>
      <div
        v-for="{
          team,
          position,
          zone,
          wins,
          losses,
          withdrawn,
          change,
        } in rows"
        :key="team.id"
        class="row"
        :class="{ 'is-withdrawn': withdrawn }"
      >
        <span class="position" :class="zone && `bp-zone-${zone}`">{{
          position
        }}</span>
        <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
        <span v-fit-text class="name"
          >{{ team.name }}<small v-if="withdrawn"> zurückgezogen</small></span
        >
        <span class="record">{{ withdrawn ? "–" : `${wins}–${losses}` }}</span>
        <span
          v-if="hasChanges"
          class="change"
          :class="change ? (change > 0 ? 'bp-value-up' : 'bp-value-down') : ''"
          >{{
            change ? `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}` : "–"
          }}</span
        >
      </div>
      <p v-if="!hasChanges" class="hint">
        Erster Spieltag, daher noch keine Veränderung.
      </p>
    </template>
  </GameSessionCard>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid var(--bp-border);
  font-size: 13px;
  --avatar-size: 24px;
}
.row:last-child {
  border-bottom: 0;
}
.head {
  padding-top: 0;
  font-size: 11px;
}
.row.head > span {
  color: var(--bp-text-subtle);
  font-size: 11px;
  font-weight: 600;
}
.head .name {
  padding-left: 34px; /* neben dem Logo */
}
.position {
  flex-shrink: 0;
  width: 18px;
  color: var(--zone-color, var(--bp-text-strong));
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--bp-text-strong);
  font-weight: 600;
  white-space: nowrap;
}
.name small {
  font-size: 11px;
  font-weight: 400;
}
.record {
  flex-shrink: 0;
  min-width: 28px;
  color: var(--bp-text-strong);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.is-withdrawn .name,
.is-withdrawn .record {
  color: var(--bp-text-subtle);
}
.change {
  flex-shrink: 0;
  width: 36px;
  color: var(--bp-text-faint);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.change.bp-value-up {
  color: var(--bp-success);
}
.change.bp-value-down {
  color: var(--bp-danger);
}
.hint {
  margin-top: 8px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
</style>
