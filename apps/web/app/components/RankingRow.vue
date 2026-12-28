<script setup lang="ts">
import type { Ranking } from "@bipo/shared";
import { NuxtLink } from "#components";

const props = defineProps<{
  entry: Ranking["active"][number];
  isTeam: boolean;
}>();
const isExpanded = defineModel<boolean>("expanded", { required: true });
const api = useApi();

const name = computed(() =>
  props.entry.players.map((player) => player.name).join(" & "),
);
const profile = computed(() => getPlayerPath(props.entry.players[0]!));

// Die letzten Spiele kommen erst beim Aufklappen
const {
  data: games,
  status,
  execute,
} = useAsyncData(
  `ranking-games-${props.entry.players.map(({ id }) => id).join("-")}`,
  () =>
    Promise.all(
      props.entry.recent.map(({ gameId }) =>
        unwrap(api.games({ id: gameId }).get()),
      ),
    ),
  { immediate: false, server: false },
);
watch(isExpanded, (value) => value && execute(), { immediate: true });

// Jahr nur, wenn es nicht das aktuelle ist
const formatDate = (time: number) => {
  const date = new Date(time);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year:
      date.getFullYear() === new Date().getFullYear() ? undefined : "2-digit",
  });
};
const formatRating = (rating: number) => rating.toLocaleString("de-DE");
const getClass = (value: number) =>
  value > 0 ? "elo-up" : value < 0 ? "elo-down" : "elo-same";
const formatTrend = (trend: number) =>
  trend > 0 ? `▲${trend}` : trend < 0 ? `▼${-trend}` : "–";
</script>

<template>
  <div
    class="elo-entry"
    :class="{ 'elo-entry-top': entry.rank !== null && entry.rank <= 3 }"
  >
    <!-- Spieler: Die Zeile fuehrt zum Profil, der Pfeil klappt auf. Teams haben kein Profil, dort klappt auch die Zeile auf -->
    <div class="elo-row-wrap">
      <component
        :is="isTeam ? 'button' : NuxtLink"
        class="elo-row"
        v-bind="
          isTeam
            ? { type: 'button', 'aria-expanded': isExpanded }
            : { to: profile }
        "
        @click="isTeam && (isExpanded = !isExpanded)"
      >
        <span class="elo-col-rank">
          <span class="elo-rank">{{ entry.rank ?? "–" }}</span>
          <span
            v-if="entry.rank !== null"
            class="elo-trend"
            :class="
              entry.trend === null ? 'elo-trend-new' : getClass(entry.trend)
            "
            >{{ entry.trend === null ? "neu" : formatTrend(entry.trend) }}</span
          >
        </span>
        <span
          class="elo-avatars"
          :class="{ 'elo-avatars-team': entry.players.length > 1 }"
        >
          <PlayerAvatar
            v-for="player in entry.players"
            :key="player.id"
            :name="player.name"
            :image-id="player.imageId"
            class="elo-avatar"
          />
        </span>
        <span class="elo-main">
          <span
            v-fit-text
            class="elo-name"
            :class="{ 'elo-name-team': isTeam }"
            >{{ name }}</span
          >
          <span class="elo-meta"
            >{{ entry.games }} Spiele · zuletzt
            {{ formatDate(entry.lastPlayedAt) }}</span
          >
        </span>
        <span class="elo-col-rating">
          <EloChip :rating="entry.rating" />
          <span class="elo-delta" :class="getClass(entry.ratingChange)">{{
            formatDelta(entry.ratingChange)
          }}</span>
        </span>
      </component>
      <button
        type="button"
        class="elo-expand"
        :class="{ 'is-open': isExpanded }"
        :aria-expanded="isExpanded"
        :aria-label="`Details zu ${name}`"
        @click="isExpanded = !isExpanded"
      >
        <i class="pi pi-chevron-down" />
      </button>
    </div>

    <div v-if="isExpanded" class="elo-details">
      <div class="elo-stats">
        <div>
          <div class="elo-stat-label">Höchstwert</div>
          <div class="elo-stat-value">{{ formatRating(entry.peak) }}</div>
        </div>
        <div>
          <div class="elo-stat-label">Siegquote</div>
          <div class="elo-stat-value">
            {{ Math.round((entry.wins / entry.games) * 100) }} %
          </div>
        </div>
        <div v-if="isTeam">
          <div class="elo-stat-label">Siege</div>
          <div class="elo-stat-value">{{ entry.wins }} / {{ entry.games }}</div>
        </div>
        <div v-else>
          <div class="elo-stat-label">Häufigster Partner</div>
          <div v-fit-text class="elo-stat-value elo-stat-text">
            {{ entry.favoritePartner?.name ?? "–" }}
          </div>
        </div>
      </div>

      <!-- Letzte Spiele, rechts oben die Elo-Aenderung fuer diesen Eintrag -->
      <div class="elo-games">
        <template v-if="games">
          <MatchElement
            v-for="(game, index) in games"
            :key="game.id"
            :match="{ ...game, location: null }"
            show-chip
            timestamp="date"
            compact
          >
            <template #meta
              ><span
                class="elo-game-delta"
                :class="getClass(entry.recent[index]!.delta)"
                >{{ formatDelta(entry.recent[index]!.delta) }}</span
              ></template
            >
          </MatchElement>
        </template>
        <p v-else-if="status === 'error'" class="bp-empty">
          Die Spiele konnten nicht geladen werden.
        </p>
        <template v-else
          ><div
            v-for="{ gameId } in entry.recent"
            :key="gameId"
            class="bp-skeleton bp-skeleton-match"
        /></template>
      </div>
      <NuxtLink v-if="!isTeam" :to="profile" class="elo-profile-link"
        >Zum Spielerprofil <i class="pi pi-angle-right"
      /></NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.elo-entry {
  border-bottom: 1px solid var(--bp-border);
}
.elo-entry:last-child {
  border-bottom: none;
}
.elo-entry-top {
  background: var(--bp-gold-faint);
}

.elo-row-wrap {
  display: flex;
  align-items: stretch;
}
.elo-expand {
  flex-shrink: 0;
  width: 44px;
  border: none;
  background: none;
  color: var(--bp-text-muted);
  -webkit-tap-highlight-color: transparent;

  i {
    font-size: 12px;
    transition: transform 0.2s ease;
  }
}
.elo-expand.is-open i {
  transform: rotate(180deg);
}
.elo-row {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0 12px 14px;
  border: none;
  background: none;
  color: inherit;
  text-align: left;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}
.elo-col-rank {
  flex-shrink: 0;
  width: 28px;
  text-align: center;
}
.elo-rank,
.elo-trend,
.elo-name,
.elo-meta,
.elo-delta {
  display: block;
}
.elo-rank {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.1;
}
.elo-trend {
  font-size: 11px;
  font-weight: 700;
  line-height: 1.3;
}
.elo-up {
  color: var(--bp-success);
}
.elo-down {
  color: var(--bp-danger);
}
.elo-same {
  color: var(--bp-text-faint);
}
.elo-trend-new {
  color: var(--secondary-color);
  font-weight: 600;
}

.elo-avatars {
  flex-shrink: 0;
  display: flex;
  width: 40px;
}
.elo-avatar {
  flex-shrink: 0;
  --avatar-size: 40px;
}
/* Teams: zwei kleinere, ueberlappende Avatare */
.elo-avatars-team .elo-avatar {
  --avatar-size: 28px;
  box-shadow: 0 0 0 2px var(--bp-surface);
}
.elo-avatars-team .elo-avatar + .elo-avatar {
  margin-left: -16px;
  margin-top: 12px;
}

.elo-main {
  flex: 1;
  min-width: 0;
}
.elo-name {
  overflow: hidden;
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
}
/* Teams: zwei Namen, kleiner und notfalls zweizeilig statt abgeschnitten */
.elo-name-team {
  font-size: 13px;
  line-height: 1.25;
  white-space: normal;
}
.elo-meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--bp-text-muted);
}

.elo-col-rating {
  flex-shrink: 0;
  text-align: right;
}
.elo-delta {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 700;
}

/* ── Aufgeklappte Zeile ── */
.elo-details {
  margin: 0 14px 14px;
  padding: 12px 10px;
  background: var(--bp-fill-soft);
  border-radius: 12px;
}
.elo-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--bp-border);
}
.elo-stat-label {
  font-size: 11px;
  color: var(--bp-text-muted);
}
.elo-stat-value {
  font-size: 15px;
  font-weight: 700;
}
.elo-stat-text {
  overflow: hidden;
  font-size: 13px;
  white-space: nowrap;
}

.elo-games {
  padding-top: 10px;
}
.elo-game-delta {
  margin-left: auto;
  font-size: 13px;
  font-weight: 700;
}

.elo-profile-link {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding-top: 2px;
  text-decoration: none;
  color: var(--main-color);
  font-size: 12px;
  font-weight: 600;
}
</style>
