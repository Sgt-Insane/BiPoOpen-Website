<template>
  <div class="KnechtScoreboard">
    <div
      v-for="teamIndex in [0, 1] as const"
      :key="teamIndex"
      class="kn-score-team"
      :class="{ 'kn-score-team--winner': state.winnerTeamIndex === teamIndex }"
      :style="{ '--kn-team-color': getTeamColor(match, teamIndex) }"
    >
      <div class="kn-score-header">
        <PlayerAvatar
          :name="getTeamName(match, teamIndex)"
          v-bind="getTeamImage(match, teamIndex)"
          class="kn-score-logo"
        />
        <span v-fit-text class="kn-score-name">{{
          getTeamName(match, teamIndex)
        }}</span>
        <span v-if="state.winnerTeamIndex === teamIndex" class="kn-win-badge"
          >Sieg</span
        >
        <span class="kn-score-total">{{
          formatPoints(teamPoints[teamIndex])
        }}</span>
      </div>

      <div
        v-for="stats in statsOf(teamIndex)"
        :key="stats.position"
        class="kn-score-player"
      >
        <div class="kn-score-player-head">
          <span class="kn-score-player-name">{{ stats.name }}</span>
          <span class="kn-score-player-points"
            >{{ formatPoints(stats.points) }} <small>Becher</small></span
          >
        </div>
        <div class="kn-score-line">
          {{ stats.hits }} Treffer bei {{ stats.throws }} Würfen ·
          {{ getAccuracy(stats) }} % · beste Serie {{ stats.bestStreak }}
        </div>
        <div v-if="getSpecials(stats).length" class="kn-score-specials">
          <span
            v-for="special in getSpecials(stats)"
            :key="special.text"
            class="kn-score-special"
            ><KnechtIcon :name="special.icon" /> {{ special.text }}</span
          >
        </div>
      </div>

      <div class="kn-score-footer">
        Re-Racks übrig: {{ state.reRacksLeft[teamIndex] }}
        <template v-if="state.nachwurfTeamIndex === teamIndex">
          · Nachwurf läuft</template
        >
      </div>
    </div>

    <div v-if="state.overtimeCount" class="kn-score-note">
      <KnechtIcon name="overtime" /> {{ state.overtimeCount }}. Verlängerung
      (2×3 Becher)
    </div>
    <div v-if="state.victoryBonus" class="kn-score-note">
      <KnechtIcon name="win" /> Siegpunkt: Gleichstand aufgelöst (+{{
        formatPoints(state.victoryBonus)
      }})
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  getAccuracy,
  getTeamPoints,
  type KnechtState,
  type TeamIndex,
} from "@bipo/shared";

const props = defineProps<{ match: KnechtMatch; state: KnechtState }>();

const teamPoints = computed(() => getTeamPoints(props.state));
const allStats = computed(() => getKnechtStats(props.match, props.state));
const statsOf = (teamIndex: TeamIndex) =>
  allStats.value.filter((entry) => entry.side === teamIndex);

const getSpecials = (stats: KnechtPlayerStats) =>
  (
    [
      stats.bombs && {
        icon: "bomb",
        text: `${stats.bombs} Bombe${stats.bombs > 1 ? "n" : ""}`,
      },
      stats.bouncers && { icon: "bouncer", text: `${stats.bouncers} Bouncer` },
      stats.ballsBacks && {
        icon: "ballsback",
        text: `${stats.ballsBacks} Balls Back`,
      },
      stats.onFires && { icon: "onfire", text: `${stats.onFires}× On Fire` },
      stats.trickshotHits && {
        icon: "trickshot",
        text: `${stats.trickshotHits} Trickshot`,
      },
      stats.airballs && {
        icon: "airball",
        text: `${stats.airballs} Airball${stats.airballs > 1 ? "s" : ""}`,
      },
      stats.offTables && {
        icon: "offTable",
        text: `${stats.offTables}× vom Tisch`,
      },
      stats.lastCups && { icon: "lastCup", text: "Letzter Becher" },
      stats.deathcups && { icon: "deathcup", text: "Deathcup" },
      stats.ownCups && {
        icon: "owncup",
        text: `${stats.ownCups} eigene${stats.ownCups > 1 ? "" : "r"} Becher`,
      },
    ] as const
  ).filter((entry): entry is { icon: KnechtIconName; text: string } => !!entry);
</script>

<style scoped>
.KnechtScoreboard {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.kn-score-team {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--bp-border);
  border-top: 4px solid var(--kn-team-color);
  border-radius: 16px;
  background: var(--bp-surface);
}
.kn-score-team--winner {
  background: var(--bp-primary-faint);
  box-shadow: 0 0 0 1px var(--main-color);
}
.kn-score-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.kn-score-logo {
  --avatar-size: 32px;
}
.kn-score-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.kn-win-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.kn-score-total {
  font-size: 24px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-score-player {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 10px;
  border-top: 1px dashed var(--bp-border);
}
.kn-score-player-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.kn-score-player-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.kn-score-player-points {
  font-size: 16px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-score-player-points small {
  font-size: 11px;
  font-weight: 600;
  color: var(--bp-text-muted);
}
.kn-score-line {
  font-size: 12px;
  color: var(--bp-text-muted);
}
.kn-score-specials {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.kn-score-special {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bp-fill-soft);
  color: var(--bp-text);
  font-size: 11px;
  font-weight: 600;
}
.kn-score-footer {
  font-size: 11px;
  color: var(--bp-text-subtle);
}
.kn-score-note {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--page-gray);
  color: var(--bp-text);
  font-size: 13px;
  font-weight: 600;
  text-align: center;
}
</style>
