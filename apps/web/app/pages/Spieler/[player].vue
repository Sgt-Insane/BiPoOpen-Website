<script setup lang="ts">
import type { StatsFormat, StatsPeriod } from "@bipo/shared";

definePageMeta({ isGray: true });

const api = useApi();
const segment = String(useRoute().params.player);
const load = (
  slug: string,
  query: { period?: StatsPeriod; format?: StatsFormat } = {},
) => unwrap(api.players({ slug: encodeURIComponent(slug) }).get({ query }));
// Unbekannt = null. Der Status eines Fehlers kommt aus useAsyncData auf dem Server nicht heraus
const {
  data: profile,
  error,
  refresh,
} = await useAsyncData(`player-${segment}`, () =>
  load(segment).catch((reason) => {
    if (reason instanceof ApiRequestError && reason.status === 404) return null;
    throw reason;
  }),
);
if (!profile.value)
  throw createError({ statusCode: error.value ? 500 : 404, fatal: true });
const player = computed(() => profile.value!.player);
// Alte Links mit dem Namen oder dem Teamnamen aus der Liga
if (segment !== player.value.slug)
  await navigateTo(getPlayerPath(player.value), {
    replace: true,
    redirectCode: 301,
  });

// ─── Statistik ───
const period = ref<StatsPeriod>("all");
// Doppel, ausser jemand hat nur Einzel gespielt
const hasDoubles = profile.value.stats.categories.some(
  ({ category }) => category === "open-2v2" || category === "tournament",
);
const format = ref<"1v1" | "2v2">(hasDoubles ? "2v2" : "1v1");
const statsRequest = useAsyncData(
  `player-stats-${segment}`,
  async () =>
    (await load(segment, { period: period.value, format: format.value })).stats,
  { watch: [period, format] },
);
const achievementsRequest = useAsyncData(`player-achievements-${segment}`, () =>
  unwrap(api.players({ slug: player.value.slug }).achievements.get()),
);
const placesRequest = useAsyncData(`player-places-${segment}`, () =>
  unwrap(api.players({ slug: player.value.slug }).places.get()),
);
const debtsRequest = useAsyncData(`player-debts-${segment}`, () =>
  unwrap(api.players({ slug: player.value.slug }).debts.get()),
);
const [
  { data: stats, status, refresh: refreshStats },
  { data: achievements, refresh: refreshAchievements },
  { data: places, refresh: refreshPlaces },
  { data: debts, refresh: refreshDebts },
] = await Promise.all([
  statsRequest,
  achievementsRequest,
  placesRequest,
  debtsRequest,
]);
// Die Antwort gehoert erst nach dem Laden zur neuen Auswahl
const isDouble = computed<boolean>((previous) =>
  status.value === "pending" && previous !== undefined
    ? previous
    : format.value === "2v2",
);

// Nur Airballs: nichts zu zeichnen
const hasThrowMap = computed(() =>
  profile.value!.throwMap.some(({ result }) => result !== "airball"),
);

const isImageOpen = ref(false);
const reload = () =>
  Promise.all([
    refresh(),
    refreshStats(),
    refreshAchievements(),
    refreshPlaces(),
    refreshDebts(),
  ]);
const onImageChanged = () =>
  Promise.all([refresh(), refreshNuxtData("players")]);

const router = useRouter();
// Direkt aufgerufener Link: ohne Vorgaenger zur Startseite
const goBack = () =>
  window.history.state?.back ? router.back() : navigateTo("/");

const summary = computed(() => {
  const { firstGameAt, gameCount } = profile.value!;
  return [
    ...(firstGameAt
      ? [`dabei seit ${new Date(firstGameAt).getFullYear()}`]
      : []),
    formatCount(gameCount, "Spiel", "Spiele"),
  ].join(" · ");
});
usePageMeta(
  () => player.value.name,
  () => {
    const { elo, gameCount, stats: total } = profile.value!;
    if (!gameCount) return `${player.value.name} im Weck BiPo Open`;
    return [
      ...(elo?.rank ? [`Platz ${elo.rank} der Weltrangliste`] : []),
      ...(elo ? [`${elo.rating.toLocaleString("de-DE")} Elo`] : []),
      formatCount(gameCount, "Spiel", "Spiele"),
      `${getRate(total)} % gewonnen`,
    ].join(" · ");
  },
  () => {
    const { elo, gameCount, stats: total } = profile.value!;
    return {
      face: { name: player.value.name, imageId: player.value.imageId },
      kicker: elo?.rank ? `Platz ${elo.rank} der Weltrangliste` : undefined,
      stats: gameCount
        ? [
            { value: formatScore(gameCount), label: "Spiele" },
            { value: `${getRate(total)} %`, label: "Siege" },
            ...(elo ? [{ value: formatScore(elo.rating), label: "Elo" }] : []),
          ]
        : [],
    };
  },
);
</script>

<template>
  <div v-if="profile" class="profile">
    <header>
      <button type="button" class="back" aria-label="Zurück" @click="goBack">
        <i class="pi pi-chevron-left" />
      </button>
      <button
        type="button"
        class="image"
        aria-label="Profilbild ändern"
        @click="isImageOpen = true"
      >
        <PlayerAvatar :name="player.name" :image-id="player.imageId" /><span
          ><i class="pi pi-pencil"
        /></span>
      </button>
      <div>
        <h1>{{ player.name }}</h1>
        <p class="bp-subtitle">{{ summary }}</p>
        <PlayerDebts v-if="debts" :debts="debts" />
      </div>
      <PlayerFollowButton :player="player" />
    </header>
    <PlayerEloCard v-if="profile.elo" :elo="profile.elo" />
    <PlayerLeagueCard :competitions="profile.competitions" />
    <p v-if="!profile.gameCount" class="bp-empty">
      Noch keine gewerteten Spiele.
    </p>
    <template v-else>
      <PlayerAchievements v-if="achievements" :achievements="achievements" />
      <PlayerActivity v-if="profile.days.length" :days="profile.days" />
      <section>
        <div class="bp-section-head">
          <h2>Statistik</h2>
          <PillSelect
            v-model="period"
            :options="PERIOD_OPTIONS"
            label="Zeitraum"
          />
        </div>
        <SegmentTabs
          v-model="format"
          :options="FORMAT_OPTIONS"
          label="Spielart"
          class="format"
        />
        <PlayerStats
          v-if="stats?.games"
          :stats="stats"
          :class="{ 'is-loading': status === 'pending' }"
        />
        <p v-else class="none bp-card">
          Keine Spiele {{ isDouble ? "2 vs 2" : "1 vs 1"
          }}{{ period === "all" ? "" : " in diesem Zeitraum" }}.
        </p>
      </section>
      <PlayerThrows v-if="profile.throws" :throws="profile.throws" />
      <PlayerThrowMap v-if="hasThrowMap" :throws="profile.throwMap" />
      <PlayerPeers v-if="stats" :stats="stats" :is-double="isDouble" />
      <PlayerPlaces v-if="places" :places="places" />
      <PlayerGames :player-id="player.id" @changed="reload" />
      <NuxtLink
        :to="{ path: '/Vergleich', query: { a: player.slug } }"
        class="compare"
        ><i class="pi pi-arrow-right-arrow-left" /> Mit anderem Spieler
        vergleichen</NuxtLink
      >
    </template>
    <PlayerImageSheet
      v-model:visible="isImageOpen"
      :player="player"
      @changed="onImageChanged"
    />
  </div>
</template>

<style scoped>
.profile {
  max-width: 720px;
  margin: 0 auto;
  padding-top: 8px;
}
header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}
h1 {
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 26px;
  font-weight: 800;
  line-height: 1.15;
  overflow-wrap: anywhere;
}
.back {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin: 0 -6px 0 -8px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--bp-text-strong);
}
.back:hover {
  background: var(--bp-fill-soft);
}
.image {
  position: relative;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  background: none;
  line-height: 0;
  --avatar-size: 64px;
}
.image > span:last-child {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--bp-border);
  border-radius: 50%;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
}
.image .pi {
  font-size: 11px;
}
.profile :deep(section:not(.PlayerEloCard)) {
  margin-top: 26px;
}
.format {
  margin-bottom: 10px;
}
.compare {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 26px;
  padding: 13px;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
}
.compare:hover {
  background: var(--bp-surface-soft);
}
.is-loading {
  opacity: 0.6;
}
.none {
  padding: 30px 14px;
  color: var(--bp-text-muted);
  font-size: 14px;
  text-align: center;
}
</style>
