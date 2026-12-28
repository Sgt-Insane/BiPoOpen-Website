<script setup lang="ts">
import type { TableRow } from "@bipo/shared";

// Tabelle einer Liga oder Gruppe. Eine Legende zu den Zonen steht im slot darunter
const props = withDefaults(
  defineProps<{
    rows: TableRow[];
    teams: Team[];
    zones?: Zone[]; // je Zeile
    forms?: Map<string, ("W" | "L" | null)[]>; // letzte Spiele je Team
    showPlayers?: boolean;
    showDifference?: boolean;
  }>(),
  { showDifference: true },
);
const emit = defineEmits<{ select: [teamId: string] }>();
defineSlots<{ default?: () => unknown }>();
const { toggle } = useInfoBubble();

const entries = computed(() =>
  props.rows.map((row, index) => ({
    ...row,
    team: props.teams.find(({ id }) => id === row.teamId)!,
    difference: row.hits - row.hitsAgainst,
    form: props.forms?.get(row.teamId),
    zone: props.zones?.[index],
    isZoneEnd:
      index < props.rows.length - 1 &&
      props.zones?.[index] !== props.zones?.[index + 1],
  })),
);
const columns = computed(() => [
  { long: "Spiele", short: "SP" },
  { long: "Siege", short: "S", isStrong: true },
  { long: "Niederlagen", short: "N" },
  ...(props.showDifference ? [{ long: "Differenz", short: "Diff" }] : []),
]);
</script>

<template>
  <div class="StandingsTable">
    <table>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col" class="team">Team</th>
          <th
            v-for="{ long, short, isStrong } in columns"
            :key="short"
            scope="col"
            :class="{ strong: isStrong }"
          >
            <InfoWord term="tableColumns"
              ><span class="long">{{ long }}</span
              ><span class="short">{{ short }}</span></InfoWord
            >
          </th>
          <th v-if="forms" scope="col">
            <InfoWord term="tableColumns">Trend</InfoWord>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="({ team, zone, form, difference, ...row }, index) in entries"
          :key="team.id"
          :class="{
            'is-zone-end': row.isZoneEnd,
            'is-withdrawn': row.withdrawn,
          }"
          @click="row.withdrawn || emit('select', team.id)"
        >
          <td>
            <span class="rank" :class="zone && `bp-zone-${zone}`">{{
              index + 1
            }}</span>
          </td>
          <td class="team">
            <component
              :is="row.withdrawn ? 'div' : 'button'"
              :type="row.withdrawn ? undefined : 'button'"
              class="team-cell"
            >
              <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
              <span class="name"
                >{{ team.shortName ?? team.name
                }}<small v-if="row.withdrawn">zurückgezogen</small
                ><small v-else-if="showPlayers">{{
                  team.players.map(({ name }) => name).join(" & ")
                }}</small></span
              >
            </component>
          </td>
          <template v-if="row.withdrawn"
            ><td>–</td>
            <td class="strong">–</td>
            <td>–</td>
            <td v-if="showDifference">–</td>
            <td v-if="forms"
          /></template>
          <template v-else>
            <td>{{ row.games }}</td>
            <td class="strong">{{ row.wins }}</td>
            <td>{{ row.losses }}</td>
            <td v-if="showDifference">
              <button
                type="button"
                class="difference"
                :class="
                  difference > 0
                    ? 'bp-value-up'
                    : difference < 0
                      ? 'bp-value-down'
                      : ''
                "
                @click.stop="
                  toggle(
                    $event,
                    `${formatScore(row.hits)} : ${formatScore(row.hitsAgainst)} Treffer`,
                  )
                "
              >
                {{ difference > 0 ? "+" : "" }}{{ formatScore(difference) }}
              </button>
            </td>
            <td v-if="form">
              <span class="form">
                <span
                  v-for="(result, slot) in form"
                  :key="slot"
                  :class="result && `is-${result}`"
                  :title="
                    result
                      ? result === 'W'
                        ? 'Sieg'
                        : 'Niederlage'
                      : undefined
                  "
                  >{{ result ? (result === "W" ? "S" : "N") : "" }}</span
                >
              </span>
            </td>
          </template>
        </tr>
      </tbody>
    </table>
    <div v-if="$slots.default" class="bp-legend"><slot /></div>
  </div>
</template>

<style scoped>
.StandingsTable {
  overflow: hidden;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  background: var(--bp-surface);
}
table {
  width: 100%;
  border-spacing: 0;
}
th {
  padding: 8px 6px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text-subtle);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.short {
  display: none;
}
td {
  padding: 6px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  text-align: center;
  white-space: nowrap;
}
tr:last-child td {
  border-bottom: 0;
}
.is-zone-end td {
  border-bottom: 1px dashed var(--bp-border-strong);
}
tbody tr:not(.is-withdrawn) {
  cursor: pointer;
}
tbody tr:not(.is-withdrawn):hover {
  background: var(--bp-fill-soft);
}
th:first-child,
td:first-child {
  padding-left: 8px;
}
th:last-child,
td:last-child {
  padding-right: 12px;
}
.team {
  width: 100%;
  border-right: 1px solid var(--bp-border);
  text-align: left;
  white-space: normal;
}
.strong {
  color: var(--bp-text-strong);
  font-weight: 700;
}
.rank {
  color: var(--zone-color, var(--bp-text-strong));
  font-weight: 700;
}
.rank::after {
  content: var(--zone-marker, "");
  margin-left: 2px;
  font-size: 9px;
  vertical-align: 0.1em;
}
.team-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  --avatar-size: 44px;
}
.name {
  min-width: 0;
  color: var(--bp-text-strong);
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.name small {
  display: block;
  color: var(--bp-text-muted);
  font-size: 11px;
  font-weight: 400;
}
.difference {
  padding: 4px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.difference.bp-value-up {
  color: var(--bp-success);
}
.difference.bp-value-down {
  color: var(--bp-danger);
}

.form {
  display: flex;
  gap: 2px;
}
.form span {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  background: var(--bp-fill);
  color: white;
  font-size: 9px;
  font-weight: 700;
}
.form .is-W {
  background: #1f9d55;
}
.form .is-L {
  background: #d64545;
}

/* Handy: alle Spalten passen ohne Wischen, lange Namen brechen um */
@media (width <= 900px) {
  .long {
    display: none;
  }
  .short {
    display: inline;
  }
  th,
  td {
    padding-right: 4px;
    padding-left: 4px;
  }
  th:first-child,
  td:first-child {
    padding-left: 6px;
  }
  th:last-child,
  td:last-child {
    padding-right: 8px;
  }
  .team-cell {
    gap: 6px;
    /* 32px bei 360px Fensterbreite, hoechstens 44px ab 500px */
    --avatar-size: clamp(28px, calc(32px + (100vw - 360px) * 0.0857), 44px);
  }
  .name {
    font-size: 12px;
  }
  .form span {
    width: 14px;
    height: 14px;
    font-size: 8px;
  }
}
/* Ganz schmal: nur die letzten 3 Spiele */
@media (width <= 350px) {
  .team-cell {
    --avatar-size: 24px;
  }
  .name {
    font-size: 10px;
  }
  .form span:nth-child(-n + 2) {
    display: none;
  }
}
</style>
