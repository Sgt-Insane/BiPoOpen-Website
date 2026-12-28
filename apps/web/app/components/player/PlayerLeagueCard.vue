<script setup lang="ts">
import type { PlayerProfile } from "@bipo/shared";

// Teams des Spielers in der Liga, neueste Saison zuerst
const props = defineProps<{ competitions: PlayerProfile["competitions"] }>();
const seasons = computed(() =>
  props.competitions
    .filter(({ competition }) => competition.type === "league")
    .map((entry) => ({
      ...entry,
      path: `/League/${entry.competition.season}/${entry.competition.division}`,
      isChampion: entry.isFinished && entry.place === 1,
      isRunning: !entry.isFinished && !entry.withdrawn,
    })),
);
const latest = computed(() => seasons.value[0]);
</script>

<template>
  <div v-if="latest" class="PlayerLeagueCard bp-card">
    <NuxtLink :to="latest.path" class="team">
      <PlayerAvatar
        is-team
        :name="latest.team.name"
        :image-id="latest.team.logoId"
      />
      <span class="main"
        ><small>Spielt in der BiPo League für</small
        ><b v-fit-text>{{ latest.team.name }}</b></span
      >
      <i class="pi pi-chevron-right" />
    </NuxtLink>
    <NuxtLink
      v-for="entry in seasons"
      :key="entry.competition.id"
      :to="entry.path"
      class="season"
    >
      <span class="year">{{ formatSeason(entry.competition.season!) }}</span>
      <span class="main"
        >{{ entry.competition.division }}. Liga ·
        <b v-if="entry.place">Platz {{ entry.place }}</b
        ><template v-else>noch kein Spiel</template
        >{{ entry.withdrawn ? " · zurückgezogen" : "" }}</span
      >
      <span v-if="entry.isChampion" class="tag tag--champion">Meister</span>
      <span v-else-if="entry.isRunning" class="tag">läuft</span>
      <i class="pi pi-chevron-right" />
    </NuxtLink>
  </div>
</template>

<style scoped>
.PlayerLeagueCard {
  margin-top: 12px;
  overflow: hidden;
}
a {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  color: var(--bp-text-strong);
  font-size: 14px;
  text-decoration: none;
}
a:hover {
  background: var(--bp-surface-soft);
}
.season {
  border-top: 1px solid var(--bp-border);
}
.team {
  --avatar-size: 40px;
}
.main {
  flex: 1;
  min-width: 0;
}
.team .main {
  display: flex;
  flex-direction: column;
}
.team small {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.team b {
  overflow: hidden;
  font-size: 16px;
  white-space: nowrap;
}
.year {
  flex-shrink: 0;
  width: 56px;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 700;
}
.tag {
  flex-shrink: 0;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--bp-fill);
  color: var(--bp-text-muted);
  font-size: 11px;
  font-weight: 700;
}
.tag--champion {
  background: var(--bp-gold-weak);
  color: var(--bp-gold);
}
.pi {
  flex-shrink: 0;
  color: var(--bp-text-faint);
  font-size: 12px;
}
</style>
