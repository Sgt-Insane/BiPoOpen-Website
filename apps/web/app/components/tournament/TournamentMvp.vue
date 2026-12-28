<script setup lang="ts">
import type { Game } from "@bipo/shared";

const props = defineProps<{ games: Game[] }>();
type Column = "average" | "hits" | "games";
const COLUMNS: { key: Column; label: string }[] = [
  { key: "average", label: "Ø Treffer" },
  { key: "hits", label: "Treffer" },
  { key: "games", label: "Spiele" },
];

// Antippen sortiert, nochmal antippen dreht um. Der Platz bleibt der nach Durchschnitt
const sort = ref<{ key: Column; isAscending: boolean }>({
  key: "average",
  isAscending: false,
});
const setSort = (key: Column) => {
  sort.value = {
    key,
    isAscending: sort.value.key === key && !sort.value.isAscending,
  };
};
const list = computed(() => getMvpList(props.games));
const sorted = computed(() => {
  const { key, isAscending } = sort.value;
  return [...list.value].sort(
    (a, b) => (b[key] - a[key]) * (isAscending ? -1 : 1) || a.place - b.place,
  );
});
const openProfile = (entry: MvpEntry) =>
  navigateTo(getPlayerPath(entry.player));
</script>

<template>
  <p v-if="!list.length" class="bp-empty">
    Sobald gespielt wird, steht hier, wer am besten trifft.
  </p>
  <table v-else class="TournamentMvp bp-card">
    <thead>
      <tr>
        <th scope="col">#</th>
        <th scope="col" class="name">Name</th>
        <th
          v-for="{ key, label } in COLUMNS"
          :key="key"
          scope="col"
          :aria-sort="
            sort.key === key
              ? sort.isAscending
                ? 'ascending'
                : 'descending'
              : undefined
          "
        >
          <button type="button" @click="setSort(key)">
            {{ label
            }}<span v-if="sort.key === key">{{
              sort.isAscending ? " ▴" : " ▾"
            }}</span>
          </button>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="entry in sorted"
        :key="entry.player.id"
        @click="openProfile(entry)"
      >
        <td :class="`place-${entry.place}`" class="place">{{ entry.place }}</td>
        <td class="name">
          <NuxtLink :to="getPlayerPath(entry.player)" class="player" @click.stop
            ><PlayerAvatar
              :name="entry.player.name"
              :image-id="entry.player.imageId"
            />{{ entry.player.name }}</NuxtLink
          >
        </td>
        <td class="average">{{ formatAverage(entry.average) }}</td>
        <td>{{ formatScore(entry.hits) }}</td>
        <td>{{ entry.games }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.TournamentMvp {
  width: 100%;
  margin-top: 16px;
  border-spacing: 0;
}
th {
  padding: 0 6px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text-subtle);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
th button {
  height: 34px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
}
th[aria-sort] {
  color: var(--bp-text-strong);
}
td {
  padding: 6px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
tr:last-child td {
  border-bottom: 0;
}
tbody tr {
  cursor: pointer;
}
tbody tr:hover {
  background: var(--bp-fill-soft);
}
.name {
  width: 100%;
  border-right: 1px solid var(--bp-border);
  text-align: left;
}
.player {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--bp-text-strong);
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
  overflow-wrap: anywhere;
  --avatar-size: 36px;
}
.place,
.average {
  color: var(--bp-text-strong);
  font-weight: 700;
}
.place-1 {
  color: #c9a227;
}
.place-2 {
  color: #8e949c;
}
.place-3 {
  color: #b0703c;
}
@media (width <= 900px) {
  th,
  td {
    padding-right: 5px;
    padding-left: 5px;
  }
  .player {
    font-size: 13px;
    --avatar-size: 30px;
  }
}
@media (width <= 350px) {
  th {
    font-size: 10px;
    letter-spacing: 0;
  }
  th,
  td {
    padding-right: 3px;
    padding-left: 3px;
  }
  .player {
    gap: 6px;
    --avatar-size: 24px;
  }
}
</style>
