<script setup lang="ts">
import type { PlayerProfile } from "@bipo/shared";

// Je die 3 haeufigsten Partner und Gegner mit mehr als 3 gemeinsamen Spielen
const props = defineProps<{
  stats: PlayerProfile["stats"];
  isDouble: boolean;
}>();
const MAX_COUNT = 3;
const MIN_GAMES = 4;
const rows = computed(() => {
  const pick = <T extends { games: number }>(entries: T[]) =>
    entries.filter(({ games }) => games >= MIN_GAMES).slice(0, MAX_COUNT);
  return [
    ...pick(props.stats.partners).map(({ player, ...entry }) => ({
      ...entry,
      role: "Partner",
      players: [player],
    })),
    ...pick(props.stats.opponents).map((entry) => ({
      ...entry,
      role: "Gegner",
    })),
  ];
});
</script>

<template>
  <section v-if="rows.length">
    <div class="bp-section-head">
      <h2>
        {{ isDouble ? "Partner & Gegner im Doppel" : "Gegner im Einzel" }}
      </h2>
    </div>
    <div class="bp-card">
      <div
        v-for="{ role, players, games, wins, losses } in rows"
        :key="role + players.map(({ id }) => id).join()"
        class="row"
      >
        <span class="avatars"
          ><PlayerAvatar
            v-for="player in players"
            :key="player.id"
            :name="player.name"
            :image-id="player.imageId"
        /></span>
        <div class="main">
          <div class="name">
            <template v-for="(player, index) in players" :key="player.id"
              >{{ index ? " & " : ""
              }}<NuxtLink
                :to="getPlayerPath(player)"
                class="link"
                :class="{ 'is-single': players.length === 1 }"
                >{{ player.name }}</NuxtLink
              ></template
            >
          </div>
          <div class="meta">
            <b :class="{ 'bp-value-down': role === 'Gegner' }">{{ role }}</b> ·
            {{ games }} Spiele
          </div>
        </div>
        <div class="score">
          <span class="bp-value-up">{{ wins }}</span> :
          <span class="bp-value-down">{{ losses }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
}
.row + .row {
  border-top: 1px solid var(--bp-border);
}
.row:has(.is-single:hover) {
  background: var(--bp-surface-soft);
}
.avatars {
  display: flex;
}
.avatars > * + * {
  margin-left: -14px;
  box-shadow: 0 0 0 2px var(--bp-surface);
}
.main {
  flex: 1;
  min-width: 0;
}
.name {
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.link {
  color: var(--bp-text-strong);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
/* Bei nur einem Spieler fuehrt die ganze Zeile zum Profil */
.is-single::after {
  content: "";
  position: absolute;
  inset: 0;
}
.meta {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.meta b:not(.bp-value-down) {
  color: var(--bp-text-strong);
}
.score {
  flex-shrink: 0;
  color: var(--bp-text-faint);
  font-size: 14px;
  font-weight: 800;
}
</style>
